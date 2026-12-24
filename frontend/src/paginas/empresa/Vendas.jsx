import { useRef, useState } from 'react';
import { lerCsv, normalizarVenda, PAGAMENTOS } from '@compartilhado/empresa.js';
import { useEstado } from '../../hooks/useEstado.js';
import { useRota } from '../../hooks/useRota.js';
import { useConsulta } from '../../hooks/useConsulta.js';
import { gravar, listarClientes, listarVendas, mesTexto, nomeLoja } from '../../lib/empresa.js';
import { api, PREFIXO } from '../../lib/api.js';
import { recarregar } from '../../lib/carga.js';
import { navegar } from '../../lib/acoes.js';
import { traduzirErro } from '../../lib/erros.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { fmt, plural } from '../../lib/formato.js';
import { dataCurta, diasNoMes, rotuloMes } from '../../lib/datas.js';
import { btn, campo, campoRotulo, card, cx, kpis, tabela, tabelaWrap } from '../../estilos/classes.js';
import { Abas } from '../../componentes/Abas.jsx';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { EstadoVazio } from '../../componentes/EstadoVazio.jsx';
import { Icone } from '../../componentes/Icone.jsx';
import { Kpi } from '../../componentes/Kpi.jsx';
import { SeletorLoja } from '../../componentes/SeletorLoja.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { abrirIntegracao, abrirVenda } from './formularios.js';
import { Aviso, BarraMes, Falha } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Vendas (#/vendas): à mão, por planilha ou direto do PDV. Com "vendas
 *  no caixa" ligado (Ajustes → Empresa), o total do dia de cada loja
 *  entra sozinho nas Transações.
 * ------------------------------------------------------------------ */

const ABAS = [['lista', 'Vendas'], ['importar', 'Importar planilha'], ['pdv', 'Conectar PDV']];

export function Vendas() {
  const { mesSel } = useEstado();
  const pedida = useRota().split('/')[1];
  const aba = ABAS.some(([id]) => id === pedida) ? pedida : 'lista';
  const { dados: clientes } = useConsulta('clientes', listarClientes);
  return (
    <>
      <CabecalhoPagina eyebrow="Empresa" titulo="Vendas." sub="Do seu PDV, da planilha ou à mão: tudo no mesmo lugar."
                       acoes={<button type="button" className={btn('primario')} onClick={() => abrirVenda(null, clientes ?? [])}><Icone nome="mais" />Nova venda</button>} />
      <Abas base="vendas" abas={ABAS} ativa={aba} rotulo="Vendas" />
      {aba === 'importar' ? <Importar /> : aba === 'pdv' ? <Pdv /> : <Lista chave={mesSel} clientes={clientes ?? []} />}
    </>
  );
}

function Lista({ chave, clientes }) {
  const mes = mesTexto(chave);
  const { dados, erro } = useConsulta(`vendas-${mes}`, () => listarVendas(`${mes}-01`, `${mes}-${diasNoMes(chave)}`));
  return <>
    <BarraMes />
    <Falha texto={erro} />
    {!dados ? (!erro && <p className="py-6 text-md text-texto-2">Carregando…</p>) : !dados.vendas.length ? (
      <section className={card()}><EstadoVazio titulo="Nenhuma venda neste mês" botao="Conectar meu PDV" aoClicar={() => navegar('vendas/pdv')} texto="Conecte o PDV uma vez e as vendas chegam sozinhas. Ou importe a planilha dele." /></section>
    ) : <>
      <div className={kpis(3)}>
        <Kpi rotulo="Vendido" icone="sacola" destaque valor={fmt(dados.total)} nota={rotuloMes(chave)} />
        <Kpi rotulo="Vendas" icone="fatura" tom="verde" valor={dados.quantidade.toLocaleString('pt-BR')} nota="concluídas" corPonto="var(--color-verde-600)" />
        <Kpi rotulo="Ticket médio" icone="etiqueta" valor={fmt(dados.quantidade ? dados.total / dados.quantidade : 0)} nota="por venda" corPonto="var(--color-texto-3)" />
      </div>
      <section className={card()}>
        <TopoCard titulo="Vendas do mês" sub={dados.vendas.length >= 500 ? 'As 500 mais recentes; os totais contam todas' : plural(dados.vendas.length, 'venda', 'vendas')} />
        <div className={tabelaWrap}>
          <table className={cx(tabela, 'min-w-170')}>
            <thead><tr><th>Data</th><th>Loja</th><th>Vendedor</th><th>Cliente</th><th>Pagamento</th><th>Origem</th><th>Valor</th><th><span className="sr-only">Editar</span></th></tr></thead>
            <tbody>
              {dados.vendas.map(v => <LinhaVenda key={v.id} v={v} clientes={clientes} />)}
            </tbody>
          </table>
        </div>
      </section>
    </>}
  </>;
}

function LinhaVenda({ v, clientes }) {
  const { empresa: { equipe } } = useEstado();
  const cancelada = v.situacao === 'cancelada';
  return (
    <tr className={cx(cancelada && 'text-texto-3')}>
      <td>{dataCurta(v.data)}{v.codigo && <small className="block font-mono">{v.codigo}</small>}</td>
      <td>{nomeLoja(v.loja_id, '—')}</td>
      <td>{equipe.find(p => p.id === v.vendedor_id)?.nome ?? '—'}</td>
      <td>{v.cliente ?? '—'}</td>
      <td>{PAGAMENTOS[v.pagamento]}</td>
      <td>{v.integracao ?? (v.codigo ? 'Planilha' : 'À mão')}</td>
      <td className="font-bold">{cancelada ? <><s>{fmt(v.valor)}</s><small className="block font-normal">Cancelada</small></> : fmt(v.valor)}</td>
      <td><button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirVenda(v, clientes)} aria-label={`Editar venda de ${fmt(v.valor)}`}><Icone nome="editar" /></button></td>
    </tr>
  );
}

/* ---------- Planilha ---------- */

const LOTE = 500;

/** Planilha do Excel antigo vem em Windows-1252: se o UTF-8 não fechar, lê nele. */
async function lerTexto(arquivo) {
  const bytes = await arquivo.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

function Importar() {
  const { demo, empresa } = useEstado();
  const entrada = useRef(null);
  const [arquivo, setArquivo] = useState(null);   // { nome, vendas, erros, semCodigo }
  const [loja, setLoja] = useState('');
  const [erro, setErro] = useState('');
  const [feito, setFeito] = useState(null);
  const [andamento, setAndamento] = useState(null);

  async function escolher(f) {
    if (entrada.current) entrada.current.value = '';
    if (!f) return;
    setErro(''); setFeito(null); setArquivo(null);
    const linhas = lerCsv(await lerTexto(f));
    const vendas = [], erros = [];
    linhas.forEach((linha, i) => {
      const r = normalizarVenda(linha);
      if (r.venda) vendas.push(r.venda); else erros.push(`Linha ${i + 2}: ${r.erro}`);
    });
    if (!vendas.length) return setErro(linhas.length ? `Não achei vendas válidas. ${erros[0]} O arquivo precisa ter colunas de data e valor.` : 'O arquivo está vazio.');
    return setArquivo({ nome: f.name, vendas, erros, semCodigo: vendas.filter(v => !v.codigo).length });
  }

  async function importar() {
    if (demo) return setErro('Na demonstração nada é gravado. Entre na sua conta para importar.');
    const total = { novas: 0, repetidas: 0, avisos: new Set() };
    let enviadas = 0;
    setErro('');
    try {
      for (let i = 0; i < arquivo.vendas.length; i += LOTE) {
        setAndamento(Math.round((i / arquivo.vendas.length) * 100));
        const lote = arquivo.vendas.slice(i, i + LOTE);
        const r = await api('/vendas/importacao', { metodo: 'POST', corpo: { loja_id: loja || null, vendas: lote } });
        enviadas += lote.length;
        total.novas += r.novas; total.repetidas += r.repetidas; r.avisos.forEach(a => total.avisos.add(a));
      }
      setFeito({ ...total, avisos: [...total.avisos] });
      setArquivo(null);
    } catch (falha) {
      // O que já entrou não vai de novo: sobra só o resto para tentar outra vez.
      setArquivo(a => ({ ...a, vendas: a.vendas.slice(enviadas) }));
      setErro(`${traduzirErro(falha)}${enviadas ? ` ${enviadas} linhas já entraram; tente de novo para mandar o resto.` : ''}`);
    } finally {
      setAndamento(null);
      if (enviadas) await recarregar().catch(() => {});
    }
    return undefined;
  }

  return (
    <section className={card()}>
      <TopoCard titulo="Importar planilha" sub="O CSV que qualquer sistema exporta. As colunas são reconhecidas sozinhas." />
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-borda-forte px-6 py-9 text-center transition-colors duration-150 hover:border-marca-600"
             onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); escolher(e.dataTransfer.files[0]); }}>
        <span className="grid size-11 place-items-center rounded-full bg-marca-100 text-marca-900"><Icone nome="upload" /></span>
        <b className="text-md">Escolha ou arraste o CSV</b>
        <span className="text-xs text-texto-2">Obrigatórias: data e valor. Se tiver: número da venda, loja, vendedor, cliente, CPF, pagamento e situação.</span>
        <input ref={entrada} type="file" className="sr-only" accept=".csv,.txt,text/csv" onChange={e => escolher(e.target.files[0])} />
      </label>
      <Falha texto={erro} />
      {arquivo && <>
        <p className="text-md"><b>{plural(arquivo.vendas.length, 'venda', 'vendas')}</b> em {arquivo.nome}, somando <b>{fmt(arquivo.vendas.filter(v => v.situacao === 'concluida').reduce((a, v) => a + v.valor, 0))}</b>.</p>
        {arquivo.semCodigo > 0 && <Aviso tom="alerta">{plural(arquivo.semCodigo, 'venda está', 'vendas estão')} sem número. Importar este arquivo de novo vai repetir {arquivo.semCodigo === 1 ? 'essa venda' : 'essas vendas'}.</Aviso>}
        {arquivo.erros.length > 0 && <Aviso tom="alerta">{plural(arquivo.erros.length, 'linha fica', 'linhas ficam')} de fora. {arquivo.erros.slice(0, 3).join(' ')}</Aviso>}
        <div className={tabelaWrap}>
          <table className={cx(tabela, 'min-w-140')}>
            <thead><tr><th>Data</th><th>Número</th><th>Loja</th><th>Vendedor</th><th>Cliente</th><th>Valor</th></tr></thead>
            <tbody>{arquivo.vendas.slice(0, 5).map((v, i) => <tr key={i}><td>{v.data.split('-').reverse().join('/')}</td><td>{v.codigo ?? '—'}</td><td>{v.loja ?? '—'}</td><td>{v.vendedor ?? '—'}</td><td>{v.cliente ?? '—'}</td><td>{fmt(v.valor)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          {empresa.lojas.length > 0 && <label className={cx(campo, 'min-w-56')}><span className={campoRotulo}>Loja, quando a linha não disser</span><SeletorLoja tamanho="campo" valor={loja} aoMudar={setLoja} vazio="Sem loja" /></label>}
          <button type="button" className={cx(btn('primario'), 'ml-auto')} onClick={importar} disabled={andamento != null}>{andamento != null ? `Importando… ${andamento}%` : `Importar ${plural(arquivo.vendas.length, 'venda', 'vendas')}`}</button>
        </div>
      </>}
      {feito && <Aviso icone="check"><b>{plural(feito.novas, 'venda importada', 'vendas importadas')}.</b>{feito.repetidas > 0 && ` ${plural(feito.repetidas, 'já estava aqui', 'já estavam aqui')}.`} {feito.avisos.join(' ')}</Aviso>}
    </section>
  );
}

/* ---------- PDV ---------- */

function Pdv() {
  const { empresa: { integracoes } } = useEstado();
  const url = `${location.origin}${PREFIXO}/pdv/vendas`;
  const exemplo = `curl -X POST ${url} \\
  -H "Authorization: Bearer SEU_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"numero":"1001","data":"2026-12-24","total":"159,90","loja":"Centro","vendedor":"Ana Souza","pagamento":"pix"}'`;

  async function trocar(i) {
    if (!await confirmar({ titulo: 'Gerar outro token?', mensagem: `O token atual de ${i.nome} para de valer na hora. As vendas não chegam até você colar o novo no PDV.`, botao: 'Gerar outro' })) return;
    try { const r = await gravar('POST', `/integracoes-pdv/${i.id}/token`); abrirModal('token-pdv', { nome: r.nome, token: r.token }); } catch (falha) { toast(traduzirErro(falha), 'erro'); }
  }
  async function apagar(i) {
    if (!await confirmar({ titulo: `Desconectar ${i.nome}?`, mensagem: 'As vendas que já chegaram continuam aqui. As novas param de entrar.', botao: 'Desconectar' })) return;
    try { await gravar('DELETE', `/integracoes-pdv/${i.id}`); toast('PDV desconectado.'); } catch (falha) { toast(traduzirErro(falha), 'erro'); }
  }

  return <>
    <section className={card()}>
      <TopoCard titulo="PDVs conectados" sub="Cada caixa ou sistema com o próprio token">
        <button type="button" className={btn('primario', { tamanho: 'sm' })} onClick={abrirIntegracao}><Icone nome="mais" />Conectar PDV</button>
      </TopoCard>
      {!integracoes.length ? <p className="py-4 text-md text-texto-2">Nenhum PDV conectado ainda.</p> : (
        <ul className="flex flex-col divide-y divide-borda">
          {integracoes.map(i => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0"><b className="block text-md">{i.nome}</b><span className="text-xs text-texto-2">{nomeLoja(i.loja_id, 'A loja vem na venda')} · token …{i.token_final} · {i.ultimo_uso ? `última venda ${new Date(i.ultimo_uso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : 'ainda não mandou vendas'}</span></span>
              <span className="flex gap-1"><button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => trocar(i)}>Trocar token</button><button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => apagar(i)}>Desconectar</button></span>
            </li>
          ))}
        </ul>
      )}
    </section>
    <section className={card()}>
      <TopoCard titulo="Funciona com qualquer PDV" sub="Dois caminhos, conforme o que o seu sistema faz" />
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-md text-texto-2 [&_b]:text-texto">
        <li><b>Ele chama uma API?</b> Passe o endereço, o token e o exemplo abaixo para o suporte do PDV. A venda chega na hora.</li>
        <li><b>Só exporta relatório?</b> Baixe o CSV e use <a className="font-semibold text-texto" href="#/vendas/importar">Importar planilha</a>.</li>
      </ol>
      <pre className="overflow-x-auto rounded-xl border border-borda bg-fundo-2 p-4 font-mono text-xs leading-relaxed text-texto-2">{exemplo}</pre>
      <p className="text-xs text-texto-2">Só número, data e valor são obrigatórios. Mande a venda de novo para corrigir, ou com <code className="font-mono">"situacao":"cancelada"</code> para cancelar: o número evita duplicar.</p>
    </section>
  </>;
}

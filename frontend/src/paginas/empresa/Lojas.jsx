import { useState } from 'react';
import { diagnosticarLojas } from '@compartilhado/empresa.js';
import { useEstado } from '../../hooks/useEstado.js';
import { useRota } from '../../hooks/useRota.js';
import { calcularLojas, contasDaEmpresa, dreDoMes, porCidade } from '../../lib/empresa.js';
import { carregarConversa, enviarMensagem } from '../../lib/assistente.js';
import { infoCategoria, COR_DESPESA, COR_RECEITA } from '../../lib/categorias.js';
import { navegar } from '../../lib/acoes.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { fmt, plural } from '../../lib/formato.js';
import { anoDe, mesCurto, nomeMes, rotuloMes } from '../../lib/datas.js';
import { btn, card, cx, grade, kpis, linkSeta, tabela, tabelaWrap } from '../../estilos/classes.js';
import { Abas } from '../../componentes/Abas.jsx';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { EstadoVazio } from '../../componentes/EstadoVazio.jsx';
import { Icone } from '../../componentes/Icone.jsx';
import { Kpi } from '../../componentes/Kpi.jsx';
import { Seletor } from '../../componentes/Seletor.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { GraficoLinhas } from '../../graficos/GraficoLinhas.jsx';
import { Legenda } from '../../graficos/Legenda.jsx';
import { LinhaDica } from '../../graficos/Dica.jsx';
import { abrirLoja } from './formularios.js';
import { Aviso, BarraMes, BarraResultado, BotaoImprimir, textoPct, TopoImpresso, Valor } from './pecas.jsx';
import { TabelaDre } from './Dre.jsx';

/* ------------------------------------------------------------------ *
 *  Lojas (#/lojas): lucro ou prejuízo de cada uma, por loja, cidade e
 *  mês, com o que fazer nas que estão no vermelho. Imprimir gera o
 *  fechamento do mês (com o DRE junto).
 * ------------------------------------------------------------------ */

const ABAS = [['resultado', 'Resultado'], ['cadastro', 'Cadastro']];

export function Lojas() {
  const estado = useEstado();
  const { lojas } = estado.empresa;
  const pedida = useRota().split('/')[1];
  const aba = ABAS.some(([id]) => id === pedida) ? pedida : 'resultado';

  return (
    <>
      <div className="print:hidden">
        <CabecalhoPagina eyebrow="Empresa" titulo="Loja por loja." sub="Quem dá lucro, quem dá prejuízo e por quê."
                         acoes={<>
                           <button type="button" className={btn('secundario')} onClick={() => abrirLoja()}><Icone nome="mais" />Nova loja</button>
                           {lojas.length > 0 && aba === 'resultado' && <BotaoImprimir rotulo="Fechamento do mês" />}
                         </>} />
      </div>
      {!lojas.length ? (
        <section className={card()}>
          <EstadoVazio titulo="Cadastre a primeira loja" botao="Nova loja" aoClicar={() => abrirLoja()}
                       texto="Depois escolha a loja em cada venda e despesa. O que ficar sem loja é dividido entre todas." />
        </section>
      ) : <>
        <div className="print:hidden"><Abas base="lojas" abas={ABAS} ativa={aba} rotulo="Lojas" /></div>
        {aba === 'cadastro' ? <Cadastro lojas={lojas} /> : <Resultado chave={estado.mesSel} />}
      </>}
    </>
  );
}

function Resultado({ chave }) {
  const [periodo, setPeriodo] = useState('mes');
  const noAno = periodo === 'ano';
  const inicio = noAno ? anoDe(chave) * 12 : chave;
  const { lojas, semLoja } = calcularLojas(contasDaEmpresa(inicio, chave));
  const comMovimento = lojas.filter(l => l.loja.ativa || l.dre.receita || l.dre.despesas).sort((a, b) => b.dre.resultado - a.dre.resultado);
  const soma = campo => comMovimento.reduce((a, l) => a + l.dre[campo], 0);
  const receita = soma('receita'), despesas = soma('despesas'), resultado = soma('resultado');
  const noVermelho = comMovimento.filter(l => l.dre.resultado < -0.005).length;
  const maximo = Math.max(...comMovimento.map(l => Math.abs(l.dre.resultado)), 0);
  const titulo = noAno ? `${anoDe(chave)}, até ${nomeMes(chave).toLowerCase()}` : rotuloMes(chave);

  return (
    <>
      <TopoImpresso titulo="Fechamento do mês" />
      <BarraMes>
        <Seletor value={periodo} onChange={e => setPeriodo(e.target.value)} aria-label="Período">
          <option value="mes">Só o mês</option>
          <option value="ano">Ano até o mês</option>
        </Seletor>
      </BarraMes>

      {semLoja > 0.005 && (
        <Aviso tom="alerta"><b>{fmt(semLoja)}</b> em receitas estão sem loja e ficaram fora desta conta. <a href="#/transacoes">Abra os lançamentos</a> e escolha a loja.</Aviso>
      )}

      <div className={cx(kpis(), 'print:grid-cols-4')}>
        <Kpi rotulo="Entrou" icone="seta-entrada" tom="verde" valor={fmt(receita)} nota={titulo} corPonto="var(--color-serie-1)" />
        <Kpi rotulo="Saiu" icone="seta-saida" tom="laranja" valor={fmt(despesas)} nota="próprias e divididas" corPonto="var(--color-serie-2)" />
        <Kpi rotulo={resultado < 0 ? 'Prejuízo' : 'Lucro'} icone="carteira" destaque negativo={resultado < 0} valor={fmt(resultado)} nota={`margem ${textoPct(receita > 0 ? (resultado / receita) * 100 : null)}`} />
        <Kpi rotulo="No vermelho" icone="alerta" tom={noVermelho ? 'amarelo' : 'verde'} valor={plural(noVermelho, 'loja', 'lojas')} nota={`de ${comMovimento.length}`} corPonto={noVermelho ? 'var(--color-vermelho-600)' : 'var(--color-verde-600)'} />
      </div>

      <section className={card()}>
        <TopoCard titulo="Resultado por loja" sub={titulo} />
        <div className={tabelaWrap}>
          <table className={cx(tabela, 'min-w-180 print:min-w-0')}>
            <thead><tr><th>Loja</th><th>Entrou</th><th>Despesas próprias</th><th>Divididas</th><th>Resultado</th><th>Margem</th><th>Precisa vender</th><th className="w-36 print:hidden"><span className="sr-only">Gráfico</span></th></tr></thead>
            <tbody>
              {comMovimento.map(({ loja, dre, rateado, equilibrio }) => (
                <tr key={loja.id}>
                  <td><b>{loja.nome}</b>{loja.cidade && <small> · {loja.cidade}</small>}</td>
                  <td>{fmt(dre.receita)}</td>
                  <td>{fmt(dre.despesas - rateado)}</td>
                  <td>{fmt(rateado)}</td>
                  <td><Valor v={dre.resultado} forte /></td>
                  <td>{textoPct(dre.margem)}</td>
                  <td>{equilibrio.ponto == null ? '—' : fmt(equilibrio.ponto)}</td>
                  <td className="print:hidden"><BarraResultado valor={dre.resultado} maximo={maximo} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Diagnostico chave={chave} />

      <div className={cx(grade.metade, 'print:grid-cols-1')}>
        <MesAMes chave={chave} lojas={comMovimento.map(l => l.loja)} />
        <Cidades linhas={porCidade(comMovimento)} titulo={titulo} />
      </div>

      <section className={cx(card(), 'hidden print:flex print:break-before-page')}>
        <TopoCard titulo="DRE da empresa" sub={rotuloMes(chave)} />
        <TabelaDre dre={dreDoMes(chave)} anterior={dreDoMes(chave - 1)} chave={chave} />
      </section>
    </>
  );
}

/** Lojas no vermelho no mês aberto: há quanto tempo, o que pesa e o que fazer. */
function Diagnostico({ chave }) {
  const [perguntando, setPerguntando] = useState(false);
  const { lojas } = calcularLojas(contasDaEmpresa(chave - 24, chave));
  const doentes = diagnosticarLojas(lojas, chave);
  if (!doentes.length) return null;

  async function perguntar() {
    const nomes = doentes.map(d => d.loja.nome).join(', ');
    setPerguntando(true);
    try {
      await carregarConversa();
      const envio = enviarMensagem({ texto: `Analise as lojas no vermelho em ${rotuloMes(chave).toLowerCase()} (${nomes}): há quantos meses estão assim, quais despesas pesam mais que nas outras e o que devo fazer primeiro em cada uma?` });
      navegar('assistente');
      await envio;
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    } finally { setPerguntando(false); }
  }

  return (
    <section className={card()}>
      <TopoCard titulo="Lojas no vermelho" sub={`${rotuloMes(chave)} · o que pesa e por onde começar`}>
        <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'print:hidden')} onClick={perguntar} disabled={perguntando}><Icone nome="brilho" />Perguntar à IA</button>
      </TopoCard>
      <ul className="flex flex-col divide-y divide-borda">
        {doentes.map(d => (
          <li key={d.loja.id} className="grid gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.4fr)]">
            <div>
              <b className="text-md">{d.loja.nome}</b>
              <p className="mt-0.5 text-lg"><Valor v={d.resultado} forte /></p>
              <p className="mt-1 text-xs text-texto-2">{d.meses > 1 ? `${d.meses} meses seguidos no prejuízo` : 'Primeiro mês no prejuízo'}</p>
              {d.falta > 0 && <p className="mt-0.5 text-xs text-texto-2">Faltou vender {fmt(d.falta)}</p>}
            </div>
            <ul className="flex flex-col gap-1.5 text-sm">
              {d.pesam.map(p => (
                <li key={p.categoria}>
                  <span className="flex justify-between gap-3"><span>{infoCategoria(p.categoria, 'empresa', 'saida').rotulo}</span><b className="tabular-nums">{fmt(p.valor)}</b></span>
                  {p.pct != null && <small className="text-xs text-texto-2">{textoPct(p.pct)} da venda{p.pctOutras != null && ` · ${textoPct(p.pctOutras)} nas outras`}</small>}
                </li>
              ))}
            </ul>
            <ul className="flex flex-col gap-1.5 text-sm text-texto-2">
              {d.sugestoes.map(s => <li key={s} className="flex gap-2 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:text-marca-600"><Icone nome="seta-dir" />{s}</li>)}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MesAMes({ chave, lojas }) {
  const [escolhida, setEscolhida] = useState('');
  const loja = lojas.find(l => l.id === escolhida) ?? lojas[0];
  const meses = Array.from({ length: 6 }, (_, i) => chave - 5 + i);
  const porMes = calcularLojas(contasDaEmpresa(chave - 5, chave)).lojas.find(l => l.loja.id === loja?.id)?.porMes ?? new Map();
  const linhas = meses.map(m => ({ chave: m, receita: 0, despesas: 0, resultado: 0, margem: null, ...porMes.get(m) }));
  return (
    <section className={card()}>
      <TopoCard titulo="Mês a mês" sub="Últimos 6 meses">
        <Seletor value={loja?.id ?? ''} onChange={e => setEscolhida(e.target.value)} aria-label="Loja">
          {lojas.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </Seletor>
      </TopoCard>
      <Legenda itens={[{ rotulo: 'Entrou', cor: COR_RECEITA }, { rotulo: 'Saiu', cor: COR_DESPESA }]} />
      <GraficoLinhas
        altura={220} rotulosX={meses.map(mesCurto)} marcasX={meses.map((_, i) => i)} rotuloAria={`Entradas e saídas de ${loja?.nome ?? ''} por mês`}
        series={[{ nome: 'Entrou', cor: COR_RECEITA, valores: linhas.map(l => l.receita) }, { nome: 'Saiu', cor: COR_DESPESA, valores: linhas.map(l => l.despesas) }]}
        dica={i => <><strong>{rotuloMes(meses[i])}</strong><LinhaDica cor={COR_RECEITA} rotulo="Entrou" valor={fmt(linhas[i].receita)} /><LinhaDica cor={COR_DESPESA} rotulo="Saiu" valor={fmt(linhas[i].despesas)} /><LinhaDica rotulo="Resultado" valor={fmt(linhas[i].resultado)} total /></>}
      />
      <table className={tabela}>
        <thead><tr><th>Mês</th><th>Resultado</th><th>Margem</th></tr></thead>
        <tbody>{linhas.map(l => <tr key={l.chave}><td>{nomeMes(l.chave)}</td><td><Valor v={l.resultado} /></td><td>{textoPct(l.margem)}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

function Cidades({ linhas, titulo }) {
  const maximo = Math.max(...linhas.map(c => Math.abs(c.resultado)), 0);
  return (
    <section className={cx(card(), 'self-start')}>
      <TopoCard titulo="Por cidade" sub={titulo} />
      <ul className="flex flex-col gap-4">
        {linhas.map(c => (
          <li key={c.cidade} className="flex flex-col gap-2">
            <span className="flex items-baseline justify-between gap-3 text-md">
              <span><b>{c.cidade}</b> <small className="text-xs text-texto-2">{plural(c.lojas, 'loja', 'lojas')} · margem {textoPct(c.margem)}</small></span>
              <Valor v={c.resultado} forte />
            </span>
            <BarraResultado valor={c.resultado} maximo={maximo} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Cadastro({ lojas }) {
  return (
    <section className={card()}>
      <TopoCard titulo="Suas lojas" sub={plural(lojas.length, 'loja cadastrada', 'lojas cadastradas')}>
        <a className={linkSeta} href="#/ajustes/empresa">Como dividir as despesas<Icone nome="seta-dir" /></a>
      </TopoCard>
      <ul className="flex flex-col divide-y divide-borda">
        {lojas.map(l => (
          <li key={l.id} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0"><b className="block truncate text-md">{l.nome}</b><span className="text-xs text-texto-2">{[l.cidade, !l.ativa && 'Fechada'].filter(Boolean).join(' · ') || 'Sem cidade'}</span></span>
            <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirLoja(l)}><Icone nome="editar" />Editar</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

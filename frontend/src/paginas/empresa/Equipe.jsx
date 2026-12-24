import { CARGOS, decimoTerceiro, pagamentoDoMes } from '@compartilhado/empresa.js';
import { useEstado } from '../../hooks/useEstado.js';
import { useRota } from '../../hooks/useRota.js';
import { useConsulta } from '../../hooks/useConsulta.js';
import { mesTexto, nomeLoja, resumirVendas } from '../../lib/empresa.js';
import { fmt, plural } from '../../lib/formato.js';
import { anoDe, mesDe, nomeMes, rotuloMes } from '../../lib/datas.js';
import { btn, card, cx, kpis, tabela, tabelaWrap } from '../../estilos/classes.js';
import { Abas } from '../../componentes/Abas.jsx';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { EstadoVazio } from '../../componentes/EstadoVazio.jsx';
import { Icone } from '../../componentes/Icone.jsx';
import { Kpi } from '../../componentes/Kpi.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { abrirPessoa } from './formularios.js';
import { BarraMes, BotaoImprimir, Falha, textoPct, TopoImpresso } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Equipe (#/equipe): comissões, metas, bônus e ranking do mês, a folha
 *  para imprimir e o 13º pelo histórico do ano. As vendas com o nome da
 *  pessoa são a base de tudo.
 * ------------------------------------------------------------------ */

const ABAS = [['pagamento', 'Pagamento'], ['decimo', '13º salário'], ['cadastro', 'Cadastro']];

export function Equipe() {
  const { empresa: { equipe }, mesSel } = useEstado();
  const pedida = useRota().split('/')[1];
  const aba = ABAS.some(([id]) => id === pedida) ? pedida : 'pagamento';
  const ano = anoDe(mesSel);
  const { dados: resumo, erro } = useConsulta(`equipe-${ano}`, () => resumirVendas(`${ano}-01-01`, `${ano}-12-31`));

  return (
    <>
      <div className="print:hidden">
        <CabecalhoPagina eyebrow="Empresa" titulo="Equipe." sub="Comissões, metas e bônus calculados pelas vendas."
                         acoes={<><button type="button" className={btn('secundario')} onClick={() => abrirPessoa()}><Icone nome="mais" />Nova pessoa</button>{equipe.length > 0 && aba !== 'cadastro' && <BotaoImprimir rotulo="Imprimir folha" />}</>} />
      </div>
      {!equipe.length ? (
        <section className={card()}><EstadoVazio titulo="Cadastre a sua equipe" botao="Nova pessoa" aoClicar={() => abrirPessoa()} texto="Vendedores, gerentes e caixas, com salário, comissão e meta. O resto é conta do app." /></section>
      ) : <>
        <div className="print:hidden"><Abas base="equipe" abas={ABAS} ativa={aba} rotulo="Equipe" /></div>
        <Falha texto={erro} />
        {aba === 'cadastro' ? <Cadastro equipe={equipe} /> : !resumo ? (!erro && <p className="py-6 text-md text-texto-2">Carregando…</p>)
          : aba === 'decimo' ? <Decimo equipe={equipe} resumo={resumo} chave={mesSel} /> : <Pagamento equipe={equipe} resumo={resumo} chave={mesSel} />}
      </>}
    </>
  );
}

function Pagamento({ equipe, resumo, chave }) {
  const mes = mesTexto(chave);
  // Quem já saiu só aparece no mês em que ainda vendeu.
  const linhas = equipe.map(pessoa => ({ pessoa, ...pagamentoDoMes(pessoa, resumo, mes) }))
    .filter(l => l.pessoa.ativo ? !l.pessoa.admissao || l.pessoa.admissao.slice(0, 7) <= mes : l.vendido > 0 && l.pessoa.comissao_de === 'proprias');
  const soma = campo => linhas.reduce((a, l) => a + l[campo], 0);
  const ranking = linhas.filter(l => l.pessoa.comissao_de === 'proprias' && (l.pessoa.cargo === 'vendedor' || l.vendido > 0)).sort((a, b) => b.vendido - a.vendido);
  const comMeta = linhas.filter(l => l.meta > 0);
  const maior = ranking[0]?.vendido || 1;

  return <div className="folha-deitada flex flex-col gap-5 sm:gap-6">
    <TopoImpresso titulo="Folha de pagamento" />
    <BarraMes />
    <div className={cx(kpis(), 'print:hidden')}>
      <Kpi rotulo="Total a pagar" icone="carteira" destaque valor={fmt(soma('total'))} nota={plural(linhas.length, 'pessoa', 'pessoas')} />
      <Kpi rotulo="Comissões" icone="percentual" tom="verde" valor={fmt(soma('comissao'))} nota={rotuloMes(chave)} corPonto="var(--color-verde-600)" />
      <Kpi rotulo="Bônus" icone="trofeu" tom="amarelo" valor={fmt(soma('bonus'))} nota="de quem bateu a meta" corPonto="var(--color-amarelo-600)" />
      <Kpi rotulo="Metas batidas" icone="alvo" tom="verde" valor={`${comMeta.filter(l => l.bateu).length} de ${comMeta.length}`} nota="com meta definida" corPonto="var(--color-verde-600)" />
    </div>

    <section className={cx(card(), 'print:border-0 print:p-0')}>
      <TopoCard titulo="Folha do mês" sub={`${rotuloMes(chave)} · valores brutos, sem encargos nem descontos`} />
      <div className={tabelaWrap}>
        <table className={cx(tabela, 'min-w-190 print:min-w-0')}>
          <thead><tr><th>Nome</th><th>Vendeu</th><th>Meta</th><th>Salário</th><th>Comissão</th><th>Bônus</th><th>Total</th><th className="hidden w-44 print:table-cell">Assinatura</th></tr></thead>
          <tbody>
            {linhas.map(({ pessoa: p, ...l }) => (
              <tr key={p.id}>
                <td><b>{p.nome}</b><small className="block">{CARGOS[p.cargo]} · {nomeLoja(p.loja_id, 'Todas as lojas')}</small></td>
                <td>{fmt(l.vendido)}{p.comissao_de === 'loja' && <small className="block">loja toda</small>}</td>
                <td>{l.pctMeta == null ? '—' : <>{textoPct(l.pctMeta)}{l.bateu && <small className="block text-verde-700!">✓ Bateu</small>}</>}</td>
                <td>{fmt(l.salario)}</td>
                <td>{fmt(l.comissao)}<small className="block">{textoPct(Number(p.comissao_pct))}</small></td>
                <td>{fmt(l.bonus)}</td>
                <td className="font-bold">{fmt(l.total)}</td>
                <td className="hidden print:table-cell" />
              </tr>
            ))}
            <tr className="font-bold"><td>Total</td><td /><td /><td>{fmt(soma('salario'))}</td><td>{fmt(soma('comissao'))}</td><td>{fmt(soma('bonus'))}</td><td>{fmt(soma('total'))}</td><td className="hidden print:table-cell" /></tr>
          </tbody>
        </table>
      </div>
    </section>

    {ranking.length > 0 && (
      <section className={cx(card(), 'print:hidden')}>
        <TopoCard titulo="Ranking de vendas" sub={rotuloMes(chave)} />
        <ol className="flex flex-col gap-3.5">
          {ranking.map((l, i) => (
            <li key={l.pessoa.id} className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
              <span className={cx('row-span-2 grid size-7 place-items-center rounded-full font-mono text-xs', i === 0 && l.vendido > 0 ? 'bg-amarelo-100 text-amarelo-700' : 'bg-superficie-2 text-texto-2')}>{i + 1}</span>
              <span className="flex justify-between gap-3 text-sm"><span className="truncate"><b>{l.pessoa.nome}</b> <span className="text-texto-2">{nomeLoja(l.pessoa.loja_id, '')}</span></span><b className="tabular-nums">{fmt(l.vendido)}</b></span>
              <span className="block h-2 overflow-hidden rounded-full bg-medidor" aria-hidden="true"><i className="block h-full rounded-full bg-serie-1" style={{ width: `${(l.vendido / maior) * 100}%` }} /></span>
            </li>
          ))}
        </ol>
      </section>
    )}
  </div>;
}

function Decimo({ equipe, resumo, chave }) {
  const ano = anoDe(chave), ate = mesDe(chave) + 1;
  const linhas = equipe.filter(p => p.ativo).map(p => ({ p, ...decimoTerceiro(p, resumo, ano, ate) })).filter(l => l.meses > 0);
  const total = linhas.reduce((a, l) => a + l.valor, 0);
  return <>
    <TopoImpresso titulo={`13º salário de ${ano}`} />
    <BarraMes />
    <section className={card()}>
      <TopoCard titulo={`13º de ${ano}, até ${nomeMes(chave).toLowerCase()}`} sub="Salário + média das comissões e bônus do ano, pelos meses trabalhados" />
      <div className={tabelaWrap}>
        <table className={cx(tabela, 'min-w-140 print:min-w-0')}>
          <thead><tr><th>Nome</th><th>Meses</th><th>Salário</th><th>Média variável</th><th>13º até aqui</th></tr></thead>
          <tbody>
            {linhas.map(({ p, meses, media, valor }) => <tr key={p.id}><td><b>{p.nome}</b><small className="block">{CARGOS[p.cargo]}</small></td><td>{meses}/12</td><td>{fmt(p.salario)}</td><td>{fmt(media)}</td><td className="font-bold">{fmt(valor)}</td></tr>)}
            <tr className="font-bold"><td>Total</td><td /><td /><td /><td>{fmt(total)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-texto-3">Estimativa bruta, sem INSS, FGTS e IR. Quem está sem data de admissão conta o ano inteiro. Confirme com o contador antes de pagar.</p>
    </section>
  </>;
}

function Cadastro({ equipe }) {
  return (
    <section className={card()}>
      <TopoCard titulo="Pessoas" sub={plural(equipe.length, 'cadastro', 'cadastros')} />
      <ul className="flex flex-col divide-y divide-borda">
        {equipe.map(p => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0"><b className="block truncate text-md">{p.nome}</b><span className="text-xs text-texto-2">{[CARGOS[p.cargo], nomeLoja(p.loja_id, 'Todas as lojas'), `${textoPct(Number(p.comissao_pct))} ${p.comissao_de === 'loja' ? 'da loja' : 'das próprias vendas'}`, !p.ativo && 'Saiu'].filter(Boolean).join(' · ')}</span></span>
            <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirPessoa(p)}><Icone nome="editar" />Editar</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

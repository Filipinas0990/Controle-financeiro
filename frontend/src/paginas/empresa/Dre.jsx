import { useState } from 'react';
import { pontoDeEquilibrio } from '@compartilhado/empresa.js';
import { useEstado } from '../../hooks/useEstado.js';
import { calcularLojas, contasDaEmpresa, dreDoMes, nomeLoja } from '../../lib/empresa.js';
import { infoCategoria } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { mesCurto, rotuloMes } from '../../lib/datas.js';
import { card, cx, grade, tabela, tabelaWrap } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { EstadoVazio } from '../../componentes/EstadoVazio.jsx';
import { SeletorLoja } from '../../componentes/SeletorLoja.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { Aviso, BarraMes, BotaoImprimir, textoPct, TopoImpresso, Valor } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  DRE gerencial (#/dre): sai das categorias já usadas nos lançamentos,
 *  no mês da data de cada um (pago ou pendente). E o ponto de equilíbrio
 *  da empresa e de cada loja.
 * ------------------------------------------------------------------ */

export function Dre() {
  const { mesSel, empresa } = useEstado();
  const [loja, setLoja] = useState('');
  const dre = dreDoMes(mesSel, loja);
  const vazio = !dre.receita && !dre.despesas;
  const nome = loja ? nomeLoja(loja) : 'Empresa toda';

  return (
    <>
      <div className="print:hidden">
        <CabecalhoPagina eyebrow="Empresa" titulo="Resultado do mês." sub="O DRE sai sozinho das categorias que você já usa." acoes={!vazio && <BotaoImprimir />} />
      </div>
      <TopoImpresso titulo={`DRE · ${nome}`} />
      <BarraMes>{empresa.lojas.length > 0 && <SeletorLoja valor={loja} aoMudar={setLoja} vazio="Empresa toda" />}</BarraMes>

      {vazio ? (
        <section className={card()}><EstadoVazio titulo="Nada lançado neste mês" texto="Registre as receitas e as despesas, ou importe o extrato: o DRE se monta sozinho." /></section>
      ) : (
        <div className={cx(grade.fluxo, 'print:grid-cols-1')}>
          <section className={card()}>
            <TopoCard titulo="Demonstração do resultado" sub={`${nome} · ${rotuloMes(mesSel)}`} />
            <TabelaDre dre={dre} anterior={dreDoMes(mesSel - 1, loja)} chave={mesSel} />
            {dre.aportes > 0 && <p className="text-xs text-texto-2">{fmt(dre.aportes)} em aportes e empréstimos entraram no caixa, mas não são resultado.</p>}
          </section>
          <Equilibrio dre={dre} chave={mesSel} loja={loja} />
        </div>
      )}
    </>
  );
}

const LINHAS = [
  { rotulo: 'Receita bruta', campo: 'receita', grupo: 'receitas', tipo: 'entrada' },
  { rotulo: 'Impostos', campo: 'impostos', grupo: 'impostos', menos: true },
  { rotulo: 'Receita líquida', campo: 'receitaLiquida', total: true },
  { rotulo: 'Custo das mercadorias', campo: 'custos', grupo: 'custos', menos: true },
  { rotulo: 'Lucro bruto', campo: 'lucroBruto', total: true },
  { rotulo: 'Despesas operacionais', campo: 'operacionais', grupo: 'operacionais', menos: true },
  { rotulo: 'Resultado operacional', campo: 'resultadoOperacional', total: true },
  { rotulo: 'Taxas bancárias', campo: 'financeiras', grupo: 'financeiras', menos: true },
  { rotulo: 'Resultado do mês', campo: 'resultado', total: true, final: true },
];

/** Valor, % da receita e o mês anterior. As categorias abrem as linhas que têm mais de uma. */
export function TabelaDre({ dre, anterior, chave }) {
  const pct = v => textoPct(dre.receita > 0 ? (v / dre.receita) * 100 : null);
  const sinal = (l, v) => (l.menos && v ? -v : v);
  return (
    <div className={tabelaWrap}>
      <table className={cx(tabela, 'min-w-110 print:min-w-0')}>
        <thead><tr><th>Conta</th><th>Valor</th><th>% da receita</th><th>{mesCurto(chave - 1)}</th></tr></thead>
        <tbody>
          {LINHAS.flatMap((l) => {
            const detalhes = l.grupo ? dre.detalhes[l.grupo] : [];
            return [
              <tr key={l.campo} className={cx(l.total && 'font-bold', l.final && 'text-md [&>td]:border-t-2 [&>td]:border-t-borda-forte')}>
                <td>{l.menos && <span className="text-texto-3">(−) </span>}{l.rotulo}</td>
                <td><Valor v={sinal(l, dre[l.campo])} forte={l.total} neutro={l.menos} /></td>
                <td>{pct(dre[l.campo])}</td>
                <td className="font-normal text-texto-2"><Valor v={sinal(l, anterior[l.campo])} neutro /></td>
              </tr>,
              ...(detalhes.length > 1 ? detalhes.map(d => (
                <tr key={`${l.campo}-${d.categoria}`} className="text-xs text-texto-2">
                  <td><span className="pl-4">{infoCategoria(d.categoria, 'empresa', l.tipo ?? 'saida').rotulo}</span></td>
                  <td>{fmt(d.valor)}</td><td>{pct(d.valor)}</td><td />
                </tr>
              )) : []),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}

function Equilibrio({ dre, chave, loja }) {
  const e = pontoDeEquilibrio(dre);
  const porLoja = loja ? [] : calcularLojas(contasDaEmpresa(chave, chave)).lojas.filter(l => l.dre.receita || l.dre.despesas);
  return (
    <section className={cx(card(), 'self-start print:w-full')}>
      <TopoCard titulo="Ponto de equilíbrio" sub="Quanto precisa vender no mês para se pagar" />
      {e.ponto == null ? (
        <Aviso tom="alerta">{dre.receita > 0 ? 'Cada venda já sai no prejuízo: impostos, mercadoria e taxas passam da receita. Acerte preço e custo primeiro.' : 'Sem venda no mês, não dá para calcular.'}</Aviso>
      ) : <>
        <strong className="text-kpi font-extrabold tracking-tighter tabular-nums">{fmt(e.ponto)}</strong>
        <Progresso vendido={dre.receita} ponto={e.ponto} />
        <p className="text-sm text-texto-2">{e.falta > 0 ? <>Vendeu {fmt(dre.receita)}. Faltam <b className="text-texto">{fmt(e.falta)}</b>.</> : <>Vendeu {fmt(dre.receita)}: passou <b className="text-texto">{fmt(dre.receita - e.ponto)}</b> do ponto.</>}</p>
      </>}
      {porLoja.length > 0 && (
        <ul className="flex flex-col gap-4 border-t border-borda pt-4">
          {porLoja.map(({ loja: l, equilibrio, dre: d }) => (
            <li key={l.id} className="flex flex-col gap-1.5">
              <span className="flex justify-between gap-3 text-sm"><b>{l.nome}</b><span className="tabular-nums text-texto-2">{equilibrio.ponto == null ? 'sem ponto de equilíbrio' : `${fmt(d.receita)} de ${fmt(equilibrio.ponto)}`}</span></span>
              {equilibrio.ponto != null && <Progresso vendido={d.receita} ponto={equilibrio.ponto} />}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-texto-3">Fixas: despesas operacionais. Variáveis (crescem com a venda): impostos, mercadoria e taxas.</p>
    </section>
  );
}

function Progresso({ vendido, ponto }) {
  const p = ponto > 0 ? Math.min(100, (vendido / ponto) * 100) : 100;
  return <span className="block h-2 overflow-hidden rounded-full bg-medidor" aria-hidden="true"><i className={cx('block h-full rounded-full', p >= 100 ? 'bg-verde-600' : 'bg-amarelo-600')} style={{ width: `${p}%` }} /></span>;
}

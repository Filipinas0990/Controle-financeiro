import { doMes, resumir } from '../../lib/calculos.js';
import { COR_RECEITA, COR_DESPESA } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { rotuloMes, mesCurto, anoDe } from '../../lib/datas.js';
import { card, neg, tabela, tabelaWrap } from '../../estilos/classes.js';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { ticksBonitos, f } from '../../graficos/escalas.js';
import { colunaCima } from '../../graficos/formas.js';
import { GradeY, RotuloX, AlvosColunas } from '../../graficos/Eixos.jsx';
import { Grafico } from '../../graficos/Grafico.jsx';
import { Legenda } from '../../graficos/Legenda.jsx';
import { LinhaDica, NotaDica } from '../../graficos/Dica.jsx';
import { G, graficoVazio } from '../../graficos/classes.js';

/* ------------------------------------------------------------------ *
 *  Próximos 6 meses
 *  Usa o que já está lançado (pago ou pendente). Sem lançamentos,
 *  usa a média recente; despesas nunca ficam abaixo da média.
 * ------------------------------------------------------------------ */

const COR_ESTIMADA = 'var(--color-serie-3)';

function preverMeses(c, media) {
  let acumulado = 0;
  return Array.from({ length: 6 }, (_, i) => {
    const k = c + 1 + i;
    const r = resumir(doMes(k));
    const receitas = r.receitasTotal > 0 ? r.receitasTotal : (media?.receitas || 0);
    const despesas = Math.max(r.despesasTotal, media?.despesas || 0);
    const saldo = receitas - despesas;
    acumulado += saldo;
    return {
      chave: k, receitas, despesas, saldo, acumulado,
      desLancada:  r.despesasTotal,
      recEstimada: r.receitasTotal === 0 && receitas > 0,
      desEstimada: despesas > r.despesasTotal,
    };
  });
}

const Estimado = ({ sim }) => (sim
  ? <> <small className="ml-1 text-3xs font-bold uppercase tracking-wider text-texto-3">estimado</small></>
  : null);

export function CardProximos({ c, media }) {
  const linhas = preverMeses(c, media);
  const vazio = linhas.every(l => !l.receitas && !l.despesas);

  return (
    <section className={card()}>
      <TopoCard titulo="Próximos 6 meses" sub={`O que já está lançado${media ? '; sem lançamentos, a média dos últimos meses' : ''}`} />
      {vazio ? <p className={graficoVazio}>Ainda não há lançamentos futuros nem histórico para estimar.</p> : (
        <>
          <Legenda itens={[
            { cor: COR_RECEITA, rotulo: 'Receitas' },
            { cor: COR_DESPESA, rotulo: 'Despesas' },
            { cor: COR_ESTIMADA, rotulo: 'Parte clara: estimada pela média', clara: true },
          ]} />
          <Grafico desenhar={(W, dica) => <ColunasProximos W={W} dica={dica} linhas={linhas} />} />
          <div className={tabelaWrap}>
            <table className={tabela}>
              <thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Sobra</th><th>Sobra acumulada</th></tr></thead>
              <tbody>
                {linhas.map(l => (
                  <tr key={l.chave}>
                    <td>{rotuloMes(l.chave)}</td>
                    <td>{fmt(l.receitas)}<Estimado sim={l.recEstimada} /></td>
                    <td>{fmt(l.despesas)}<Estimado sim={l.desEstimada} /></td>
                    <td className={l.saldo < 0 ? neg : undefined}>{fmt(l.saldo)}</td>
                    <td className={l.acumulado < 0 ? neg : undefined}>{fmt(l.acumulado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function ColunasProximos({ W, dica, linhas }) {
  const H = 240, mE = 54, mD = 16, mT = 14, mB = 32;
  const larg = W - mE - mD, alt = H - mT - mB;
  const ticks = ticksBonitos(Math.max(1, ...linhas.flatMap(l => [l.receitas, l.despesas])), 4);
  const topo = ticks[ticks.length - 1];
  const y = v => mT + alt * (1 - v / topo);
  const base = mT + alt;
  const banda = larg / linhas.length;
  const bw = Math.max(6, Math.min(24, (banda - 18) / 2));
  const centro = i => mE + banda * i + banda / 2;

  /** Coluna com a parte lançada embaixo e a estimada (clara) em cima, separadas por 2px. */
  const coluna = (x, total, lancado, cor) => {
    if (total <= 0) return null;
    const parteLancada = Math.min(lancado, total);
    if (parteLancada >= total) return <path d={colunaCima(x, y(total), bw, base - y(total))} fill={cor} />;
    const yL = y(parteLancada);
    const topoEst = y(total), fimEst = parteLancada > 0 ? yL - 2 : base;
    return (
      <>
        {parteLancada > 0 && <rect x={x} y={f(yL)} width={bw} height={f(base - yL)} fill={cor} />}
        {fimEst - topoEst > 0.5 && <path d={colunaCima(x, topoEst, bw, fimEst - topoEst)} fill={cor} opacity="0.35" />}
      </>
    );
  };

  return (
    <svg className={G.svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Receitas e despesas previstas para os próximos 6 meses">
      <GradeY marcas={ticks} y={y} W={W} mE={mE} mD={mD} />
      <line className={G.eixo} x1={mE} x2={W - mD} y1={base} y2={base} />
      {linhas.map((l, i) => (
        <g key={l.chave}>
          {coluna(centro(i) - bw - 1, l.receitas, l.recEstimada ? 0 : l.receitas, COR_RECEITA)}
          {coluna(centro(i) + 1, l.despesas, l.desLancada, COR_DESPESA)}
        </g>
      ))}
      {linhas.map((l, i) => {
        const virada = i > 0 && anoDe(l.chave) !== anoDe(linhas[i - 1].chave);
        return <RotuloX key={l.chave} x={centro(i)} H={H}>{mesCurto(l.chave)}{virada ? `/${String(anoDe(l.chave)).slice(2)}` : ''}</RotuloX>;
      })}
      <AlvosColunas
        quantidade={linhas.length} banda={banda} mE={mE} mT={mT} alt={alt} dica={dica}
        rotulo={i => `${rotuloMes(linhas[i].chave)}: receitas ${fmt(linhas[i].receitas)}, despesas ${fmt(linhas[i].despesas)}`}
        conteudo={i => {
          const l = linhas[i];
          return (
            <>
              <strong>{rotuloMes(l.chave)}</strong>
              <LinhaDica cor={COR_RECEITA} rotulo="Receitas" valor={fmt(l.receitas)} />
              {l.recEstimada && <NotaDica>estimadas pela média</NotaDica>}
              <LinhaDica cor={COR_DESPESA} rotulo="Despesas" valor={fmt(l.despesas)} />
              {l.desEstimada && <NotaDica>{fmt(l.desLancada)} lançadas + {fmt(l.despesas - l.desLancada)} pela média</NotaDica>}
              <LinhaDica total rotulo="Sobra" valor={fmt(l.saldo)} />
            </>
          );
        }}
      />
    </svg>
  );
}

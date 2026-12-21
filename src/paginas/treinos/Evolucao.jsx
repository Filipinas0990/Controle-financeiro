import { useCallback, useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { treinos, exerciciosComHistorico, historicoDoExercicio, recordes } from '../../lib/treinos.js';
import { dataCurta, dataLonga } from '../../lib/datas.js';
import { card, cardSub, cardTitulo, cx, seletor } from '../../estilos/classes.js';
import { fmtCarga } from './pecas.jsx';

/* Aba Evolução: a carga de cada exercício ao longo do tempo e os recordes. */

export function Evolucao() {
  const { sessoes } = useLoja(treinos);
  const lista = exerciciosComHistorico(sessoes);
  const [escolhido, setEscolhido] = useState(null);
  const id = lista.some(e => e.id === escolhido) ? escolhido : lista[0]?.id;
  const todos = recordes(sessoes);

  if (!lista.length) {
    return <p className="rounded-2xl bg-superficie-2 px-4 py-8 text-center text-sm text-texto-2">A evolução aparece depois do primeiro treino de musculação com séries marcadas.</p>;
  }

  const historico = historicoDoExercicio(sessoes, id);
  const nome = lista.find(e => e.id === id)?.nome;

  return <>
    <section className={card()}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={cardTitulo}>Carga por treino</h2>
          <p className={cardSub}>Maior carga de cada treino (séries feitas)</p>
        </div>
        <select className={seletor()} value={id} onChange={e => setEscolhido(e.target.value)} aria-label="Exercício">
          {lista.map(e => <option key={e.id} value={e.id}>{e.nome} ({e.vezes}×)</option>)}
        </select>
      </div>
      <Grafico pontos={historico} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-2xs uppercase tracking-wider text-texto-3">
              <th className="py-2 font-bold">Data</th><th className="py-2 font-bold">Maior carga</th><th className="py-2 font-bold">Séries</th><th className="py-2 text-right font-bold">Volume</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {[...historico].reverse().slice(0, 12).map(h => (
              <tr key={h.data}>
                <td className="py-2">{dataLonga(h.data)}</td>
                <td className="py-2 font-mono tabular-nums">{fmtCarga(h.carga)} × {h.reps}</td>
                <td className="py-2 font-mono tabular-nums">{h.series}</td>
                <td className="py-2 text-right font-mono tabular-nums">{h.volume.toLocaleString('pt-BR')} kg</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sr-only">Exercício: {nome}</p>
    </section>

    {todos.length > 0 && (
      <section className={card()}>
        <div>
          <h2 className={cardTitulo}>Recordes</h2>
          <p className={cardSub}>Maior carga de cada exercício; em verde, os batidos nesta semana</p>
        </div>
        <ul className="grid gap-x-6 sm:grid-cols-2">
          {todos.map(r => (
            <li key={r.id} className="flex items-center justify-between gap-3 border-b border-borda py-2.5 text-sm">
              <span className="min-w-0 truncate">{r.nome}</span>
              <span className={cx('shrink-0 font-mono tabular-nums', r.novo && 'font-semibold text-verde-700')}>
                {fmtCarga(r.carga)} × {r.reps} <span className="text-xs text-texto-3">{dataCurta(r.data)}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    )}
  </>;
}

/** Linha simples da maior carga por treino (SVG, sem biblioteca de gráficos). */
/* Desenha em pixels reais (sem esticar o viewBox), para o texto dos eixos
   ficar do mesmo tamanho em qualquer largura de tela. */
function useLargura() {
  const [largura, setLargura] = useState(0);
  const ref = useCallback(el => {
    if (!el) return undefined;
    const obs = new ResizeObserver(([e]) => setLargura(Math.round(e.contentRect.width)));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, largura];
}

function Grafico({ pontos }) {
  const [ref, largura] = useLargura();
  if (pontos.length < 2) {
    return <p className="rounded-xl bg-superficie-2 px-4 py-6 text-center text-sm text-texto-2">Faça esse exercício mais uma vez para ver a linha da evolução.</p>;
  }
  const L = Math.max(largura, 240); const A = 200; const M = { cima: 14, baixo: 24, esq: 40, dir: 12 };
  const cargas = pontos.map(p => p.carga);
  let min = Math.min(...cargas); let max = Math.max(...cargas);
  if (min === max) { min = Math.max(0, min - 5); max += 5; }
  const x = i => M.esq + (i / (pontos.length - 1)) * (L - M.esq - M.dir);
  const y = v => M.cima + (1 - (v - min) / (max - min)) * (A - M.cima - M.baixo);
  const linha = pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.carga).toFixed(1)}`).join(' ');
  const marcas = [min, (min + max) / 2, max];
  return (
    <div ref={ref} className="w-full">
    {largura > 0 && <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} className="block" role="img" aria-label={`Carga de ${fmtCarga(cargas[0])} para ${fmtCarga(cargas.at(-1))}`}>
      {marcas.map(v => (
        <g key={v}>
          <line x1={M.esq} x2={L - M.dir} y1={y(v)} y2={y(v)} className="stroke-borda" strokeDasharray="3 4" />
          <text x={M.esq - 6} y={y(v) + 4} textAnchor="end" className="fill-texto-3 font-mono text-[11px]">{Math.round(v)}</text>
        </g>
      ))}
      <path d={`${linha} L${x(pontos.length - 1)},${A - M.baixo} L${x(0)},${A - M.baixo} Z`} className="fill-laranja-600/10" />
      <path d={linha} fill="none" className="stroke-laranja-600" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pontos.map((p, i) => <circle key={p.data} cx={x(i)} cy={y(p.carga)} r="3.5" className="fill-superficie stroke-laranja-600" strokeWidth="2"><title>{`${dataCurta(p.data)}: ${fmtCarga(p.carga)} × ${p.reps}`}</title></circle>)}
      <text x={x(0)} y={A - 6} className="fill-texto-3 text-[11px]">{dataCurta(pontos[0].data)}</text>
      <text x={x(pontos.length - 1)} y={A - 6} textAnchor="end" className="fill-texto-3 text-[11px]">{dataCurta(pontos.at(-1).data)}</text>
    </svg>}
    </div>
  );
}

import { useRef, useState } from 'react';
import { useLargura } from '../../hooks/useLargura.js';
import { colunaCima } from '../../graficos/formas.js';
import { DicaBranca, caminhoSuave, indiceNaPosicao } from './pecas.jsx';
import { reais, num } from './dados.js';
import { dmy } from './periodo.js';

/* ------------------------------------------------------------------ *
 *  Entradas x Saídas: colunas verdes e azuis por intervalo e o
 *  saldo como uma área cinza (abaixo de zero quando fica negativo)
 * ------------------------------------------------------------------ */

export const COR_ENTRADA = 'var(--color-serie-1)';
export const COR_SAIDA   = 'var(--color-serie-2)';
const SALDO_AREA  = 'var(--color-g-trilho)';
const SALDO_LINHA = 'var(--color-serie-3)';

const H = 300, mT = 24, mB = 16, mE = 16, mD = 16;

export function Legenda() {
  const item = 'inline-flex items-center gap-1.5 text-xs font-medium text-texto';
  return (
    <div className="flex flex-wrap justify-end gap-5">
      <span className={item}><i className="size-3 rounded-[3px]" style={{ background: COR_ENTRADA }} />Entradas</span>
      <span className={item}><i className="size-3 rounded-[3px]" style={{ background: COR_SAIDA }} />Saídas</span>
      <span className={item}><i className="h-0.75 w-4 rounded-full" style={{ background: SALDO_LINHA }} />Saldo</span>
    </div>
  );
}

export function BarrasFluxo({ linhas }) {
  const ref = useRef(null);
  const svgRef = useRef(null);
  const W = useLargura(ref);
  const [foco, setFoco] = useState(null);

  const n = linhas.length;
  const larg = Math.max(1, W - mE - mD), alt = H - mT - mB;
  const valores = linhas.flatMap(l => [l.entradas, l.saidas, l.saldo]);
  const max = Math.max(0, ...valores), min = Math.min(0, ...valores);
  const folga = (max - min || 1) * 0.08;
  const topo = max + folga, piso = min < 0 ? min - folga : 0;
  const y = v => mT + alt * ((topo - v) / (topo - piso));
  const y0 = y(0);
  const banda = larg / n;
  const bw = Math.max(2, Math.min(14, banda * 0.3));
  const cx = i => mE + banda * (i + 0.5);

  const pontos = linhas.map((l, i) => [cx(i), y(l.saldo)]);
  const linhaSaldo = caminhoSuave(pontos);
  const areaSaldo = n > 1 ? `${linhaSaldo} L${cx(n - 1)},${y0} L${cx(0)},${y0} Z` : '';
  const mover = e => setFoco(indiceNaPosicao(e, svgRef.current, W, mE, larg, n, true));

  const rotulo = `Entradas e saídas no período: ${linhas.filter(l => l.entradas || l.saidas)
    .map(l => `${l.longo}, entradas ${num(l.entradas)}, saídas ${num(l.saidas)}`).join('; ') || 'sem movimentações'}`;

  return (
    <div ref={ref} className="relative w-full min-w-0">
      {W > 0 && (
        <svg ref={svgRef} className="block overflow-visible" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={rotulo}>
          {areaSaldo && <path d={areaSaldo} fill={SALDO_AREA} />}
          <line x1={mE} x2={W - mD} y1={y0} y2={y0} stroke={SALDO_LINHA} />
          {n > 1 && <path d={linhaSaldo} fill="none" stroke={SALDO_LINHA} strokeWidth="1.5" />}
          {foco != null && <rect x={mE + banda * foco} y={mT} width={banda} height={alt} fill="var(--color-texto)" opacity="0.05" />}
          {linhas.map((l, i) => (
            <g key={l.de}>
              <path d={colunaCima(cx(i) - bw - 1, y(l.entradas), bw, y0 - y(l.entradas), 2)} fill={COR_ENTRADA} />
              <path d={colunaCima(cx(i) + 1, y(l.saidas), bw, y0 - y(l.saidas), 2)} fill={COR_SAIDA} />
            </g>
          ))}
          {foco != null && (
            <>
              <circle cx={pontos[foco][0]} cy={pontos[foco][1]} r="8" fill="var(--color-superficie-2)" stroke="var(--color-serie-3)" />
              <circle cx={pontos[foco][0]} cy={pontos[foco][1]} r="2.5" fill="var(--color-texto)" />
            </>
          )}
          <rect
            className="cursor-crosshair touch-pan-y" fill="transparent" x={0} y={0} width={W} height={H}
            onMouseMove={mover} onTouchStart={mover} onTouchMove={mover} onMouseLeave={() => setFoco(null)}
          />
        </svg>
      )}
      {foco != null && (
        <DicaBranca x={pontos[foco][0]} y={Math.min(pontos[foco][1], y(Math.max(linhas[foco].entradas, linhas[foco].saidas)))}>
          <span className="text-texto-2">Saldo em {dmy(linhas[foco].ate)}</span>
          <b className="text-sm font-bold tabular-nums">{reais(linhas[foco].saldo)}</b>
          {(linhas[foco].entradas > 0 || linhas[foco].saidas > 0) && (
            <span className="mt-1 flex gap-3 border-t border-borda pt-1.5 text-2xs tabular-nums">
              <span style={{ color: COR_ENTRADA }}>+ {num(linhas[foco].entradas)}</span>
              <span style={{ color: COR_SAIDA }}>− {num(linhas[foco].saidas)}</span>
            </span>
          )}
        </DicaBranca>
      )}
    </div>
  );
}

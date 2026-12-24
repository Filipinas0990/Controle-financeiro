import { useRef, useState } from 'react';
import { useLargura } from '../../hooks/useLargura.js';
import { DicaBranca, caminhoSuave, indiceNaPosicao } from './pecas.jsx';
import { reais } from './dados.js';

/* ------------------------------------------------------------------ *
 *  Uma linha suave por categoria ao longo do período
 *
 *  categorias: [{ rotulo, cor, valores[] }] · faixas: intervalos (periodo.js)
 * ------------------------------------------------------------------ */

const H = 250, mT = 16, mB = 14, mE = 12, mD = 12;

export function LinhasCategorias({ categorias, faixas, rotuloAria }) {
  const ref = useRef(null);
  const svgRef = useRef(null);
  const W = useLargura(ref);
  const [foco, setFoco] = useState(null);

  const n = faixas.length;
  const larg = Math.max(1, W - mE - mD), alt = H - mT - mB;
  const max = Math.max(1, ...categorias.flatMap(c => c.valores)) * 1.08;
  const x = i => mE + (n <= 1 ? larg / 2 : (i / (n - 1)) * larg);
  const y = v => mT + alt * (1 - v / max);
  const mover = e => setFoco(indiceNaPosicao(e, svgRef.current, W, mE, larg, n, false));
  const topoFoco = foco == null ? 0 : Math.min(...categorias.map(c => y(c.valores[foco])));

  return (
    <div ref={ref} className="relative w-full min-w-0">
      {W > 0 && (
        <svg ref={svgRef} className="block overflow-visible" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={rotuloAria}>
          {foco != null && <line x1={x(foco)} x2={x(foco)} y1={mT} y2={mT + alt} stroke="var(--color-g-cruz)" strokeDasharray="4 4" />}
          {categorias.map(c => (n > 1
            ? <path key={c.rotulo} d={caminhoSuave(c.valores.map((v, i) => [x(i), y(v)]))} fill="none" stroke={c.cor} strokeWidth="2.5" strokeLinecap="round" />
            : <circle key={c.rotulo} cx={x(0)} cy={y(c.valores[0])} r="4" fill={c.cor} />))}
          {foco != null && categorias.map(c => (
            <circle key={c.rotulo} cx={x(foco)} cy={y(c.valores[foco])} r="4.5" fill={c.cor} stroke="#fff" strokeWidth="2" />
          ))}
          <rect
            className="cursor-crosshair touch-pan-y" fill="transparent" x={0} y={0} width={W} height={H}
            onMouseMove={mover} onTouchStart={mover} onTouchMove={mover} onMouseLeave={() => setFoco(null)}
          />
        </svg>
      )}
      {foco != null && (
        <DicaBranca x={x(foco)} y={topoFoco}>
          <span className="text-texto-2">{faixas[foco].longo}</span>
          {categorias.map(c => (
            <span key={c.rotulo} className="flex w-full items-center gap-2">
              <i className="size-2 shrink-0 rounded-full" style={{ background: c.cor }} />
              <span className="flex-1 text-texto-2">{c.rotulo}</span>
              <b className="pl-3 font-semibold tabular-nums">{reais(c.valores[foco])}</b>
            </span>
          ))}
        </DicaBranca>
      )}
    </div>
  );
}

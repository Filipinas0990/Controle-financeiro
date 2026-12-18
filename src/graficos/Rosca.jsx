import { useRef } from 'react';
import { cx } from '../estilos/classes.js';
import { useDica, Dica } from './Dica.jsx';

/* ------------------------------------------------------------------ *
 *  Rosca — fatias separadas por 2px de superfície; o centro é HTML
 *
 *  fatias: [{ rotulo, valor, cor, dica }]
 *  Com uma fatia em foco, as outras ficam esmaecidas.
 * ------------------------------------------------------------------ */

export function Rosca({ fatias, tamanho = 188, espessura = 26, centro, rotuloAria }) {
  const ref = useRef(null);
  const dica = useDica(ref);
  const total = fatias.reduce((a, s) => a + s.valor, 0);
  const c = tamanho / 2, r = (tamanho - espessura) / 2;
  const folga = fatias.length > 1 ? 2.5 / r : 0;
  let angulo = -Math.PI / 2;

  const arcos = fatias.map((s, i) => {
    const esmaecida = dica.ativo != null && dica.ativo !== i;
    const comum = {
      className: cx('cursor-pointer outline-none transition-opacity duration-150', esmaecida && 'opacity-35'),
      stroke: s.cor, strokeWidth: espessura, fill: 'none', tabIndex: 0, 'aria-label': s.rotulo,
      ...dica.alvo(i, s.dica),
    };
    if (fatias.length === 1) return <circle key={i} cx={c} cy={c} r={r} {...comum} />;
    const varredura = (s.valor / total) * Math.PI * 2;
    const a0 = angulo + folga / 2, a1 = angulo + varredura - folga / 2;
    angulo += varredura;
    if (a1 <= a0) return null;
    const p = a => `${(c + r * Math.cos(a)).toFixed(2)},${(c + r * Math.sin(a)).toFixed(2)}`;
    return <path key={i} d={`M${p(a0)} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`} {...comum} />;
  });

  return (
    <div ref={ref} className="relative mx-auto aspect-square max-w-full" style={{ width: tamanho }}>
      <svg className="block size-full" viewBox={`0 0 ${tamanho} ${tamanho}`} role="img" aria-label={rotuloAria}>{arcos}</svg>
      {centro && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xs text-texto-2">{centro.rotulo}</span>
          <strong className="mt-0.5 text-xl font-extrabold tracking-tight tabular-nums">{centro.valor}</strong>
        </div>
      )}
      <Dica dica={dica} />
    </div>
  );
}

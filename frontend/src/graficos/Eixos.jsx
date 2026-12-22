import { fmtCompacto } from '../lib/formato.js';
import { f } from './escalas.js';
import { G, alvo } from './classes.js';

/* ------------------------------------------------------------------ *
 *  Peças comuns dos gráficos cartesianos
 * ------------------------------------------------------------------ */

/** Linhas de grade horizontais com o valor à esquerda. */
export function GradeY({ marcas, y, W, mE, mD }) {
  return marcas.map(t => (
    <g key={t}>
      <line className={t === 0 ? G.eixo : G.grade} x1={mE} x2={W - mD} y1={f(y(t))} y2={f(y(t))} />
      <text className={G.tick} x={mE - 10} y={f(y(t) + 4)} textAnchor="end">{fmtCompacto(t)}</text>
    </g>
  ));
}

/** Rótulo do eixo x. */
export function RotuloX({ x, H, children }) {
  return <text className={G.tick} x={f(x)} y={H - 8} textAnchor="middle">{children}</text>;
}

/**
 * Faixas invisíveis, uma por coluna, que mostram a dica ao passar o mouse
 * ou focar pelo teclado.
 */
export function AlvosColunas({ quantidade, banda, mE, mT, alt, dica, conteudo, rotulo }) {
  return Array.from({ length: quantidade }, (_, i) => (
    <rect key={i} className={alvo(dica.ativo === i)} x={f(mE + banda * i)} y={mT} width={f(banda)} height={alt}
          tabIndex={0} aria-label={rotulo(i)} {...dica.alvo(i, conteudo(i))} />
  ));
}

import { cx } from '../estilos/classes.js';

/* ------------------------------------------------------------------ *
 *  Classes Tailwind das peças dos gráficos em SVG
 *
 *  Grade e eixos ficam discretos (cinza claro); os dados levam a cor.
 * ------------------------------------------------------------------ */

export const G = {
  svg:       'block h-auto w-full overflow-visible focus-visible:rounded-sm focus-visible:outline-offset-4',
  grade:     'stroke-g-grade stroke-1',
  eixo:      'stroke-texto-3/60 stroke-1',            // linha de base / zero
  tick:      'fill-texto-3 text-eixo tabular-nums',
  rotulo:    'fill-texto-2 text-eixo-lg',
  valor:     'fill-texto text-eixo-lg font-semibold tabular-nums',
  linha:     'fill-none stroke-2',
  ref:       'fill-none stroke-g-ref stroke-[1.5]',    // linha tracejada de referência
  ponto:     'stroke-superficie stroke-2',
  cruz:      'stroke-g-cruz stroke-1',                 // cursor vertical
  captura:   'fill-transparent cursor-crosshair',
  trilho:    'fill-g-trilho',
};

/** Faixa invisível que mostra a dica no hover/foco; fica levemente cinza quando ativa. */
export const alvo = (ativo = false, clicavel = false) => cx(
  'outline-none focus-visible:fill-marca-600/8 focus-visible:stroke-marca-600 focus-visible:stroke-[1.5]',
  ativo ? 'fill-texto/4' : 'fill-transparent hover:fill-texto/4',
  clicavel && 'cursor-pointer',
);

/** Caixa "sem dados" no lugar do gráfico. */
export const graficoVazio = 'rounded-xl border border-dashed border-borda-forte bg-superficie-2 px-4 py-8 text-center text-sm text-texto-2';

/** Props de traço arredondado/tracejado (atributos SVG, não CSS). */
export const TRACO_LINHA = { strokeLinejoin: 'round', strokeLinecap: 'round' };
export const TRACO_REF   = { strokeDasharray: '6 4' };

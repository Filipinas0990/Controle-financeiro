import { rotuloCurto } from './dados.js';
import { RotuloX } from '../../graficos/Eixos.jsx';

/* ------------------------------------------------------------------ *
 *  Peças dos gráficos de colunas mês a mês
 * ------------------------------------------------------------------ */

export const MARGENS = { mE: 54, mD: 16, mT: 14, mB: 32 };
export const ALTURA = 260;

/** Rótulos do eixo x: pula meses quando a banda é estreita, sempre mostra o último. */
export function RotulosMeses({ meses, banda, x, H }) {
  const passo = banda >= 40 ? 1 : banda >= 22 ? 2 : 3;
  return meses.map((m, i) => ((i % passo && i !== meses.length - 1)
    ? null
    : <RotuloX key={m.chave} x={x(i)} H={H}>{rotuloCurto(m.chave, i, meses)}</RotuloX>));
}

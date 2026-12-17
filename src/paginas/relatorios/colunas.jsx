import { rotuloCurto } from './dados.js';
import { RotuloX } from '../../graficos/Eixos.jsx';
import { rotulosQueCabem } from '../../graficos/escalas.js';

/* ------------------------------------------------------------------ *
 *  Peças dos gráficos de colunas mês a mês
 * ------------------------------------------------------------------ */

export const MARGENS = { mE: 54, mD: 16, mT: 14, mB: 32 };
export const ALTURA = 260;

/** Rótulos do eixo x: pula meses quando não cabem (~36px por rótulo), sempre mostra o último. */
export function RotulosMeses({ meses, x, H }) {
  const visiveis = rotulosQueCabem(meses.map((_, i) => i), x, 36);
  return visiveis.map(i => <RotuloX key={meses[i].chave} x={x(i)} H={H}>{rotuloCurto(meses[i].chave, i, meses)}</RotuloX>);
}

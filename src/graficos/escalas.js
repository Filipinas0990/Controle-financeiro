/* ------------------------------------------------------------------ *
 *  Escalas
 * ------------------------------------------------------------------ */

/** Passo "redondo" (1/2/2,5/5 × 10ⁿ) para uma escala que precisa cobrir `max`. */
export function passoBonito(max, alvo = 4) {
  if (!(max > 0)) return 1;
  const bruto = max / alvo;
  const mag   = Math.pow(10, Math.floor(Math.log10(bruto)));
  const norm  = bruto / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
}

/** Ticks de 0 até o primeiro múltiplo do passo que cobre `max`. */
export function ticksBonitos(max, alvo = 4) {
  if (!(max > 0)) return [0, 1];
  const passo = passoBonito(max, alvo);
  const topo  = Math.ceil(max / passo - 1e-9) * passo;
  const ticks = [];
  for (let v = 0; v <= topo + passo * 1e-4; v += passo) ticks.push(+v.toFixed(6));
  return ticks;
}

/** Arredonda coordenadas para o SVG ficar enxuto. */
export const f = v => v.toFixed(1);

/**
 * Rótulos do eixo x que cabem sem encostar um no outro: dos índices
 * pedidos, fica cada um que está a pelo menos `minimo` px do anterior.
 * O último sempre fica (se encostar, sai o penúltimo). Na tela estreita
 * do celular isso evita "25 fev28 fev" colados.
 */
export function rotulosQueCabem(indices, x, minimo) {
  const ficam = [];
  indices.forEach(i => {
    if (!ficam.length || x(i) - x(ficam[ficam.length - 1]) >= minimo) ficam.push(i);
  });
  const ultimo = indices[indices.length - 1];
  if (ultimo != null && ficam[ficam.length - 1] !== ultimo) {
    if (x(ultimo) - x(ficam[ficam.length - 1]) < minimo) ficam.pop();
    ficam.push(ultimo);
  }
  return ficam;
}

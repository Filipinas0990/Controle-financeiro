/* ------------------------------------------------------------------ *
 *  Formas (atributo "d" de <path>)
 * ------------------------------------------------------------------ */

/** Coluna: topo arredondado (4px), base reta na linha de base. */
export function colunaCima(x, y, w, h, r = 4) {
  if (h <= 0.5) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

/** Coluna que desce a partir da linha de base (valores negativos). */
export function colunaBaixo(x, y, w, h, r = 4) {
  if (h <= 0.5) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y} L${x},${y + h - rr} Q${x},${y + h} ${x + rr},${y + h} L${x + w - rr},${y + h} Q${x + w},${y + h} ${x + w},${y + h - rr} L${x + w},${y} Z`;
}

/** Barra horizontal: ponta direita arredondada, início reto. */
export function barraDireita(x, y, w, h, r = 4) {
  if (w <= 0.5) return '';
  const rr = Math.min(r, h / 2, w);
  return `M${x},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h - rr} Q${x + w},${y + h} ${x + w - rr},${y + h} L${x},${y + h} Z`;
}

export function truncar(texto, max) {
  const t = String(texto);
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

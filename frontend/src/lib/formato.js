/* ------------------------------------------------------------------ *
 *  Formatação
 * ------------------------------------------------------------------ */

export function fmt(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Eixos e rótulos curtos: 950 · 2,5 mil · 1,2 mi */
export function fmtCompacto(v) {
  const abs = Math.abs(v);
  if (abs >= 1e6) return `${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (abs >= 1e3) return `${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return Math.round(v).toLocaleString('pt-BR');
}

export function pct(parte, total) {
  if (!total) return 0;
  return +((parte / total) * 100).toFixed(1);
}

export function fmtPct(v) {
  return `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

export function plural(n, singular, pluralTexto) {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

export function semAcento(texto) {
  return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export const capitalizar = t => t.charAt(0).toUpperCase() + t.slice(1);

/** Aceita "1.234,56", "1234,56", "10.000" (dez mil) e "1234.56". */
export function lerValor(texto) {
  let t = String(texto || '').trim().replace(/[R$\s]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');   // pontos de milhar, sem centavos
  const n = parseFloat(t);
  return Number.isFinite(n) ? +n.toFixed(2) : NaN;
}

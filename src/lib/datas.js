import { semAcento, capitalizar } from './formato.js';

/* ------------------------------------------------------------------ *
 *  Datas
 *
 *  "chave" de mês = ano * 12 + índice do mês (0 a 11). Somar 1 avança um
 *  mês, inclusive na virada do ano.
 * ------------------------------------------------------------------ */

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
                      'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const pad = n => String(n).padStart(2, '0');

export function chaveDe(data)     { return data.getFullYear() * 12 + data.getMonth(); }
export function chaveHoje()       { return chaveDe(new Date()); }
export function anoDe(chave)      { return Math.floor(chave / 12); }
export function mesDe(chave)      { return ((chave % 12) + 12) % 12; }
export function diasNoMes(chave)  { return new Date(anoDe(chave), mesDe(chave) + 1, 0).getDate(); }
export function rotuloMes(chave)  { return `${capitalizar(MESES[mesDe(chave)])} de ${anoDe(chave)}`; }
export function nomeMes(chave)    { return capitalizar(MESES[mesDe(chave)]); }
export function mesCurto(chave)   { return MESES_CURTOS[mesDe(chave)]; }
/** Nome padrão das linhas da tabela "meses" — o mesmo formato que chaveDoNome entende. */
export function nomeContainer(chave) { return `${nomeMes(chave)} ${anoDe(chave)}`; }

export function isoLocal(data) {
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`;
}

export function deIso(iso) {
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function hojeIso()          { return isoLocal(new Date()); }
/** "2026-12-01": primeiro dia do mês da chave. */
export function inicioDoMesIso(chave) { return `${anoDe(chave)}-${pad(mesDe(chave) + 1)}-01`; }
export function chaveDoIso(iso)    { const [a, m] = String(iso).split('-').map(Number); return a * 12 + m - 1; }
export function diaDoIso(iso)      { return Number(String(iso).slice(8, 10)); }

/** Diferença em dias de calendário (b - a). */
export function diasEntre(isoA, isoB) {
  return Math.round((deIso(isoB) - deIso(isoA)) / 864e5);
}

/** Mesmo dia n meses depois; dia 31 vira o último dia do mês quando ele for mais curto. */
export function somarMeses(data, n) {
  const ano = data.getFullYear(), mes = data.getMonth() + n;
  const dia = Math.min(data.getDate(), new Date(ano, mes + 1, 0).getDate());
  return new Date(ano, mes, dia);
}

/** "12 dez" */
export function dataCurta(iso) {
  return `${pad(diaDoIso(iso))} ${MESES_CURTOS[deIso(iso).getMonth()]}`;
}

/** "sex, 12 de dezembro" */
export function dataLonga(iso) {
  const d = deIso(iso);
  return `${DIAS_SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

/** "vence hoje", "venceu há 3 dias", "vence em 2 dias" */
export function prazo(iso, tipo = 'saida') {
  const dif = diasEntre(hojeIso(), iso);
  const verbo = tipo === 'entrada' ? ['entra', 'era para entrar'] : ['vence', 'venceu'];
  if (dif === 0)  return `${verbo[0]} hoje`;
  if (dif === 1)  return `${verbo[0]} amanhã`;
  if (dif > 1)    return `${verbo[0]} em ${dif} dias`;
  if (dif === -1) return `${verbo[1]} ontem`;
  return `${verbo[1]} há ${-dif} dias`;
}

const MESES_POR_NOME = {
  janeiro: 0, jan: 0, fevereiro: 1, fev: 1, marco: 2, mar: 2, abril: 3, abr: 3,
  maio: 4, mai: 4, junho: 5, jun: 5, julho: 6, jul: 6, agosto: 7, ago: 7,
  setembro: 8, set: 8, outubro: 9, out: 9, novembro: 10, nov: 10, dezembro: 11, dez: 11,
};

/**
 * Lê o mês do nome livre que a versão antiga deixava digitar.
 * Entende "Janeiro 2025", "jan/25", "Mês de março 2025", "03/2025" e "2025-03".
 * Devolve null quando não dá para saber o ano e o mês.
 */
export function chaveDoNome(nome) {
  const limpo = semAcento(String(nome || '').toLowerCase());

  const mes = (limpo.match(/[a-z]+/g) || []).map(p => MESES_POR_NOME[p]).find(v => v !== undefined);
  if (mes !== undefined) {
    const ano4 = limpo.match(/\b(\d{4})\b/);
    const ano2 = limpo.match(/[a-z]\s*[\/\-]?\s*(\d{2})\b/);
    let ano = ano4 ? Number(ano4[1]) : ano2 ? Number(ano2[1]) + 2000 : null;
    return ano ? ano * 12 + mes : null;
  }

  const mmAaaa = limpo.match(/\b(\d{1,2})\s*[\/\-]\s*(\d{4})\b/);
  if (mmAaaa && +mmAaaa[1] >= 1 && +mmAaaa[1] <= 12) return Number(mmAaaa[2]) * 12 + Number(mmAaaa[1]) - 1;

  const aaaaMm = limpo.match(/\b(\d{4})\s*[\/\-]\s*(\d{1,2})\b/);
  if (aaaaMm && +aaaaMm[2] >= 1 && +aaaaMm[2] <= 12) return Number(aaaaMm[1]) * 12 + Number(aaaaMm[2]) - 1;

  return null;
}

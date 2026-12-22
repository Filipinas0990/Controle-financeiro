import { capitalizar } from './formato.js';

/* ------------------------------------------------------------------ *
 *  Datas
 *
 *  "chave" de mês = ano * 12 + índice do mês (0 a 11). Somar 1 avança um
 *  mês, inclusive na virada do ano.
 * ------------------------------------------------------------------ */

// Nomes de mês e leitura do nome das linhas "meses": compartilhados com a API.
import { MESES, nomeContainer, chaveDoNome, chaveDoIso } from '../../../backend/src/compartilhado/meses.js';

export { MESES, nomeContainer, chaveDoNome, chaveDoIso };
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

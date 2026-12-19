/* ------------------------------------------------------------------ *
 *  Meses: compartilhado entre a API e a tela (src/lib/datas.js reexporta)
 *
 *  "chave" de mês = ano * 12 + índice do mês (0 a 11). As linhas da tabela
 *  "meses" são achadas pelo nome ("Dezembro 2026"), por isso o servidor e a
 *  tela precisam gerar e ler o nome do mesmo jeito. Só JavaScript puro aqui.
 * ------------------------------------------------------------------ */

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
                      'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const semAcento = texto => String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '');
const capitalizar = t => t.charAt(0).toUpperCase() + t.slice(1);
const anoDe = chave => Math.floor(chave / 12);
const mesDe = chave => ((chave % 12) + 12) % 12;

/** Nome padrão das linhas da tabela "meses" — o mesmo formato que chaveDoNome entende. */
export function nomeContainer(chave) { return `${capitalizar(MESES[mesDe(chave)])} ${anoDe(chave)}`; }

/** '2026-12-19' → chave do mês */
export function chaveDoIso(iso) { const [a, m] = String(iso).split('-').map(Number); return a * 12 + m - 1; }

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
    const ano = ano4 ? Number(ano4[1]) : ano2 ? Number(ano2[1]) + 2000 : null;
    return ano ? ano * 12 + mes : null;
  }

  const mmAaaa = limpo.match(/\b(\d{1,2})\s*[\/\-]\s*(\d{4})\b/);
  if (mmAaaa && +mmAaaa[1] >= 1 && +mmAaaa[1] <= 12) return Number(mmAaaa[2]) * 12 + Number(mmAaaa[1]) - 1;

  const aaaaMm = limpo.match(/\b(\d{4})\s*[\/\-]\s*(\d{1,2})\b/);
  if (aaaaMm && +aaaaMm[2] >= 1 && +aaaaMm[2] <= 12) return Number(aaaaMm[1]) * 12 + Number(aaaaMm[2]) - 1;

  return null;
}

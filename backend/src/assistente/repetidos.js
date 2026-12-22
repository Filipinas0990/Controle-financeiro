/* ------------------------------------------------------------------ *
 *  Itens que parecem já lançados (mesmo tipo, data e valor)
 *
 *  O mesmo critério do jaLancado da tela (src/lib/extrato.js). Usado quando
 *  a proposta nasce, nas duas portas (app e Telegram): os repetidos já vêm
 *  desmarcados e com o aviso.
 * ------------------------------------------------------------------ */

const iguais = (i, t) => t.tipo === i.tipo
  && String(t.data).slice(0, 10) === i.data
  && Math.abs(Number(t.valor) - Number(i.valor)) < 0.005;

/** Marca { marcado: false, duplicado: true } nos itens que batem com algum lançamento existente. */
export function itensRepetidos(itens, existentes) {
  return itens.map(i => (existentes.some(t => iguais(i, t)) ? { ...i, marcado: false, duplicado: true } : i));
}

/** Busca os lançamentos da conta nas datas dos itens e marca os repetidos. */
export async function marcarRepetidos(pool, userId, itens) {
  if (!itens.length) return itens;
  const datas = [...new Set(itens.map(i => i.data))];
  const { rows } = await pool.query(
    'select tipo, data, valor from transacoes where user_id = $1 and data = any($2::date[])', [userId, datas]);
  return itensRepetidos(itens, rows);
}

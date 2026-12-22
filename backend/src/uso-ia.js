import { erroHttp } from './util.js';

/* ------------------------------------------------------------------ *
 *  Uso de IA por conta e limite mensal
 *
 *  Cada conta usa a própria IA e chave (chave-ia.js) e paga o próprio uso;
 *  o limite fica como trava de segurança contra gasto fora do comum.
 *  Cada chamada registra o custo em uso_ia; antes de cada chamada, a conta
 *  é conferida contra XAI_LIMITE_MENSAL_USD (0 = sem limite). O mês é o
 *  do calendário de Brasília.
 * ------------------------------------------------------------------ */

const MENSAGEM_LIMITE = 'O limite de uso da IA deste mês acabou. Ele renova no dia 1º.';

/** Quanto a conta já gastou com IA neste mês (em dólares). */
export async function usoDoMes(pool, userId) {
  const { rows: [linha] } = await pool.query(
    `select coalesce(sum(custo_usd), 0)::float8 as total from uso_ia
      where user_id = $1
        and criado_em >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`,
    [userId]);
  return Number(linha?.total) || 0;
}

/** Quantos tokens a conta já usou com IA neste mês. */
export async function tokensDoMes(pool, userId) {
  const { rows: [linha] } = await pool.query(
    `select coalesce(sum(tokens), 0)::bigint as total from uso_ia
      where user_id = $1
        and criado_em >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`,
    [userId]);
  return Number(linha?.total) || 0;
}

/** Salva o último retrato da cota retornado pelo Claude Code CLI. */
export async function salvarCotaIa(pool, userId, cota) {
  if (!cota || typeof cota !== 'object') return;
  await pool.query('update usuarios set ia_cota = $1 where id = $2', [JSON.stringify(cota), userId]);
}

/** Lança 429 (limite_ia) se a conta já chegou no limite do mês. */
export async function conferirLimite(pool, config, userId) {
  const limite = Number(config.limiteMensalUsd) || 0;
  if (!(limite > 0)) return;
  if (await usoDoMes(pool, userId) >= limite) throw erroHttp(429, MENSAGEM_LIMITE, 'limite_ia');
}

/** Registra o custo (e os tokens, se informados) de uma chamada (origem: assistente | telegram | extrato | voz). */
export async function registrarUso(pool, userId, origem, custoUsd, tokens = 0) {
  const custo = Number(custoUsd) > 0 ? +Number(custoUsd).toFixed(6) : 0;
  const qtdTokens = Number(tokens) > 0 ? Math.round(Number(tokens)) : 0;
  if (!custo && !qtdTokens) return;
  if (qtdTokens > 0) {
    await pool.query('insert into uso_ia (user_id, origem, custo_usd, tokens) values ($1, $2, $3, $4)',
      [userId, origem, custo || null, qtdTokens]);
    return;
  }
  await pool.query('insert into uso_ia (user_id, origem, custo_usd) values ($1, $2, $3)',
    [userId, origem, custo]);
}

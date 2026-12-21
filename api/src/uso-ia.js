import { erroHttp } from './util.js';

/* ------------------------------------------------------------------ *
 *  Uso de IA por conta e limite mensal
 *
 *  Cada conta usa a própria chave da xAI (chave-ia.js) e paga o próprio uso;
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

/** Lança 429 (limite_ia) se a conta já chegou no limite do mês. */
export async function conferirLimite(pool, config, userId) {
  const limite = Number(config.limiteMensalUsd) || 0;
  if (!(limite > 0)) return;
  if (await usoDoMes(pool, userId) >= limite) throw erroHttp(429, MENSAGEM_LIMITE, 'limite_ia');
}

/** Registra o custo de uma chamada (origem: assistente | telegram | extrato | voz). */
export async function registrarUso(pool, userId, origem, custoUsd) {
  if (!(Number(custoUsd) > 0)) return;
  await pool.query('insert into uso_ia (user_id, origem, custo_usd) values ($1, $2, $3)',
    [userId, origem, +Number(custoUsd).toFixed(6)]);
}

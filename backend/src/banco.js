import pg from 'pg';

/* ------------------------------------------------------------------ *
 *  Conexão com o PostgreSQL
 *
 *  Um pool por processo. Com várias réplicas da API, o total de
 *  conexões é réplicas × PG_POOL_MAX: mantenha abaixo do max_connections
 *  do Postgres (100 por padrão).
 * ------------------------------------------------------------------ */

// numeric chega como texto por padrão (para não perder precisão).
// Valores de dinheiro com 2 casas cabem num number sem problema.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, v => (v == null ? null : parseFloat(v)));
// date vira Date à meia-noite do fuso do servidor e "anda" um dia em
// outros fusos. O app quer o texto puro: '2026-12-15'.
pg.types.setTypeParser(pg.types.builtins.DATE, v => v);

export function criarPool({ bancoUrl, poolMax }) {
  const pool = new pg.Pool({
    connectionString: bancoUrl,
    max: poolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  // Sem isso, uma conexão ociosa que cai derruba o processo.
  pool.on('error', erro => console.error('Erro numa conexão ociosa do pool:', erro.message));
  return pool;
}

/** Roda fn dentro de uma transação. Desfaz tudo se fn lançar erro. */
export async function emTransacao(pool, fn) {
  const cliente = await pool.connect();
  try {
    await cliente.query('begin');
    const resultado = await fn(cliente);
    await cliente.query('commit');
    return resultado;
  } catch (erro) {
    await cliente.query('rollback').catch(() => {});
    throw erro;
  } finally {
    cliente.release();
  }
}

/* ------------------------------------------------------------------ *
 *  /api/v1/saude: usado pelo healthcheck do Docker e por balanceadores
 * ------------------------------------------------------------------ */

export async function rotasSaude(app) {
  app.get('/saude', { logLevel: 'warn' }, async (request, reply) => {
    try {
      await app.pool.query('select 1');
    } catch {
      return reply.code(503).send({ ok: false, banco: false });
    }
    return { ok: true, banco: true, tempoReal: app.central.conectado };
  });
}

import { montarInsert, semDono, listaDeIds, UUID, TEXTO_OPCIONAL } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/logs: histórico de atividades
 *
 *    GET    /logs?mes_id=a,b   os últimos 500 dos meses
 *    POST   /logs              registra um (201 com o registro)
 * ------------------------------------------------------------------ */

const COLUNAS = ['mes_id', 'acao', 'descricao', 'valor', 'extra'];
const LIMITE = 500;

const NOVO = {
  type: 'object',
  required: ['mes_id', 'acao'],
  additionalProperties: false,
  properties: {
    mes_id:    UUID,
    acao:      { type: 'string', enum: ['adicionou', 'removeu', 'editou', 'abateu'] },
    descricao: TEXTO_OPCIONAL(200),
    valor:     { type: ['number', 'null'], maximum: 9_999_999_999.99 },
    extra:     TEXTO_OPCIONAL(300),
  },
};

export async function rotasLogs(app) {
  app.addHook('onRequest', app.autenticar);

  app.get('/logs', {
    schema: {
      querystring: {
        type: 'object',
        required: ['mes_id'],
        properties: { mes_id: { type: 'string', minLength: 1, maxLength: 4000 } },
      },
    },
  }, async request => {
    const ids = listaDeIds(request.query.mes_id);
    const { rows } = await app.pool.query(
      `select * from logs
        where user_id = $1 and mes_id = any($2::uuid[])
        order by criado_em desc
        limit ${LIMITE}`, [request.user.sub, ids]);
    return rows.map(semDono);
  });

  app.post('/logs', { schema: { body: NOVO } }, async (request, reply) => {
    const { texto, valores } = montarInsert('logs', COLUNAS, [request.body], { user_id: request.user.sub });
    const { rows: [log] } = await app.pool.query(texto, valores);
    return reply.code(201).send(semDono(log));
  });
}

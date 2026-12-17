import {
  erroHttp, montarInsert, montarUpdate, semDono,
  DINHEIRO, TEXTO, PARAM_ID, umOuVarios,
} from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/meses: um "mês" de cada espaço (pessoal / empresa)
 * ------------------------------------------------------------------ */

const COLUNAS = ['nome', 'contexto', 'meta_renda'];

const CAMPOS = {
  nome:       TEXTO(60),
  contexto:   { type: 'string', enum: ['pessoal', 'empresa'] },
  meta_renda: { anyOf: [DINHEIRO, { type: 'null' }] },
};

const NOVO = { type: 'object', required: ['nome'], additionalProperties: false, properties: CAMPOS };

export async function rotasMeses(app) {
  app.addHook('preHandler', app.autenticar);

  app.get('/meses', async request => {
    const { rows } = await app.pool.query(
      'select * from meses where user_id = $1 order by criado_em, id', [request.user.sub]);
    return rows.map(semDono);
  });

  app.post('/meses', { schema: { body: umOuVarios(NOVO, 24) } }, async (request, reply) => {
    const linhas = [].concat(request.body);
    const { texto, valores } = montarInsert('meses', COLUNAS, linhas, { user_id: request.user.sub });
    const { rows } = await app.pool.query(texto, valores);
    return reply.code(201).send(rows.map(semDono));
  });

  app.patch('/meses/:id', {
    schema: {
      params: PARAM_ID,
      body: { type: 'object', minProperties: 1, additionalProperties: false, properties: CAMPOS },
    },
  }, async request => {
    const { texto, valores } = montarUpdate('meses', COLUNAS, request.body, { id: request.params.id, userId: request.user.sub });
    const { rows: [mes] } = await app.pool.query(texto, valores);
    if (!mes) throw erroHttp(404, 'Mês não encontrado.', 'mes_inexistente');
    return semDono(mes);
  });
}

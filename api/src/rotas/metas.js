import { erroHttp, montarInsert, montarUpdate, semDono, DINHEIRO, PARAM_ID, TEXTO } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/metas: metas financeiras (quanto guardar e até quando)
 *
 *    GET    /metas?contexto=pessoal   metas do espaço
 *    POST   /metas                    cria
 *    PATCH  /metas/:id                altera (inclusive o valor já guardado)
 *    DELETE /metas/:id                apaga
 * ------------------------------------------------------------------ */

const MAX_METAS = 50;
const CONTEXTO = { type: 'string', enum: ['pessoal', 'empresa'] };
const GUARDADO = { type: 'number', minimum: 0, maximum: 9_999_999_999.99 };
const PRAZO = { type: ['string', 'null'], format: 'date' };
const COLUNAS = ['contexto', 'nome', 'valor_alvo', 'valor_guardado', 'prazo'];

const limparNome = nome => {
  const limpo = nome.replace(/\s+/g, ' ').trim();
  if (!limpo) throw erroHttp(400, 'Dê um nome para a meta.', 'nome_vazio');
  return limpo;
};

export async function rotasMetas(app) {
  app.addHook('onRequest', app.autenticar);

  app.get('/metas', {
    schema: { querystring: { type: 'object', properties: { contexto: CONTEXTO } } },
  }, async request => {
    const { rows } = await app.pool.query(
      `select * from metas where user_id = $1 and contexto = $2
        order by prazo nulls last, criado_em`,
      [request.user.sub, request.query.contexto ?? 'pessoal']);
    return rows.map(semDono);
  });

  app.post('/metas', {
    config: { rateLimit: { max: 60, timeWindow: '15 minutes' } },
    schema: {
      body: {
        type: 'object',
        required: ['contexto', 'nome', 'valor_alvo'],
        additionalProperties: false,
        properties: { contexto: CONTEXTO, nome: TEXTO(60), valor_alvo: DINHEIRO, valor_guardado: GUARDADO, prazo: PRAZO },
      },
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    const { rows: [{ total }] } = await app.pool.query('select count(*)::int as total from metas where user_id = $1', [userId]);
    if (total >= MAX_METAS) throw erroHttp(409, `Dá para ter até ${MAX_METAS} metas. Apague uma que já foi cumprida.`, 'metas_demais');
    const meta = { ...request.body, nome: limparNome(request.body.nome) };
    const { texto, valores } = montarInsert('metas', COLUNAS, [meta], { user_id: userId });
    const { rows: [criada] } = await app.pool.query(texto, valores);
    return reply.code(201).send(semDono(criada));
  });

  app.patch('/metas/:id', {
    schema: {
      params: PARAM_ID,
      body: {
        type: 'object',
        minProperties: 1,
        additionalProperties: false,
        properties: { nome: TEXTO(60), valor_alvo: DINHEIRO, valor_guardado: GUARDADO, prazo: PRAZO },
      },
    },
  }, async request => {
    const campos = { ...request.body };
    if (campos.nome !== undefined) campos.nome = limparNome(campos.nome);
    const { texto, valores } = montarUpdate('metas', COLUNAS.slice(1), campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [meta] } = await app.pool.query(texto, valores);
    if (!meta) throw erroHttp(404, 'Essa meta não existe mais.', 'meta_nao_encontrada');
    return semDono(meta);
  });

  app.delete('/metas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from metas where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw erroHttp(404, 'Essa meta não existe mais.', 'meta_nao_encontrada');
    return reply.code(204).send();
  });
}

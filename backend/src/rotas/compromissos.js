import { erroHttp, montarInsert, montarUpdate, TEXTO, TEXTO_OPCIONAL, PARAM_ID } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/compromissos: agenda
 *
 *    GET    /compromissos                          todos os da conta
 *    POST   /compromissos                          cria um
 *    PATCH  /compromissos/:id                      altera
 *    DELETE /compromissos/:id                      apaga (com as repetições)
 *    PUT    /compromissos/:id/conclusoes/:data     marca a data como concluída
 *    DELETE /compromissos/:id/conclusoes/:data     desmarca
 *    (as duas devolvem o compromisso; repetir não muda nada)
 *
 *  As repetições não viram linhas: o app calcula as datas (veja
 *  migracoes/005_compromissos.sql).
 * ------------------------------------------------------------------ */

const COLUNAS = ['titulo', 'local', 'data', 'hora', 'repetir', 'lembrete'];

// Formato que o app usa: data 'AAAA-MM-DD', hora 'HH:MM' e concluidas como lista de textos.
const SAIDA = `id, titulo, local, to_char(data, 'YYYY-MM-DD') as data, to_char(hora, 'HH24:MI') as hora,
  repetir, lembrete, concluidas::text[] as concluidas, criado_em`;

const DATA = { type: 'string', format: 'date' };

const CAMPOS = {
  titulo:   TEXTO(120),
  local:    TEXTO_OPCIONAL(300),
  data:     DATA,
  hora:     { type: ['string', 'null'], pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
  repetir:  { type: 'string', enum: ['nao', 'semana', 'mes', 'ano'] },
  lembrete: { type: ['integer', 'null'], enum: [15, 60, 1440, null] },
};

const NOVO = {
  type: 'object',
  required: ['titulo', 'data'],
  additionalProperties: false,
  properties: CAMPOS,
};

const comSaida = texto => texto.replace(/returning \*$/, `returning ${SAIDA}`);
const naoAchou = () => erroHttp(404, 'Compromisso não encontrado.', 'compromisso_inexistente');

export async function rotasCompromissos(app) {
  app.addHook('onRequest', app.autenticar);

  app.get('/compromissos', async request => {
    const { rows } = await app.pool.query(
      `select ${SAIDA} from compromissos where user_id = $1
        order by data, hora nulls first, criado_em`, [request.user.sub]);
    return rows;
  });

  app.post('/compromissos', { schema: { body: NOVO } }, async (request, reply) => {
    const { texto, valores } = montarInsert('compromissos', COLUNAS, [request.body], { user_id: request.user.sub });
    const { rows: [compromisso] } = await app.pool.query(comSaida(texto), valores);
    return reply.code(201).send(compromisso);
  });

  app.patch('/compromissos/:id', {
    schema: {
      params: PARAM_ID,
      body: { type: 'object', minProperties: 1, additionalProperties: false, properties: CAMPOS },
    },
  }, async request => {
    const { texto, valores } = montarUpdate('compromissos', COLUNAS, request.body, { id: request.params.id, userId: request.user.sub });
    const { rows: [compromisso] } = await app.pool.query(comSaida(texto), valores);
    if (!compromisso) throw naoAchou();
    return compromisso;
  });

  app.delete('/compromissos/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query(
      'delete from compromissos where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou();
    return reply.code(204).send();
  });

  // A conta é feita no banco: duas abas marcando ao mesmo tempo não se atropelam.
  const PARAM_CONCLUSAO = {
    type: 'object',
    required: ['id', 'data'],
    properties: { id: PARAM_ID.properties.id, data: DATA },
  };
  const marcarConclusao = concluido => async request => {
    const { id, data } = request.params;
    const { rows: [compromisso] } = await app.pool.query(
      `update compromissos
          set concluidas = case when $4 then array_append(array_remove(concluidas, $3::date), $3::date)
                                else array_remove(concluidas, $3::date) end
        where id = $1 and user_id = $2
        returning ${SAIDA}`, [id, request.user.sub, data, concluido]);
    if (!compromisso) throw naoAchou();
    return compromisso;
  };
  app.put('/compromissos/:id/conclusoes/:data', { schema: { params: PARAM_CONCLUSAO } }, marcarConclusao(true));
  app.delete('/compromissos/:id/conclusoes/:data', { schema: { params: PARAM_CONCLUSAO } }, marcarConclusao(false));
}

import {
  erroHttp, montarInsert, montarUpdate, semDono,
  DINHEIRO, TEXTO, PARAM_ID, umOuVarios,
} from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/meses: os meses do espaço da conta
 *
 *  O espaço (contexto) de um mês é sempre o tipo da conta: pessoal ou
 *  empresa. A API preenche sozinha e recusa pedido para o outro espaço;
 *  no banco, uma chave estrangeira garante o mesmo.
 * ------------------------------------------------------------------ */

const COLUNAS = ['nome', 'meta_renda'];

const CAMPOS = {
  nome:       TEXTO(60),
  meta_renda: { anyOf: [DINHEIRO, { type: 'null' }] },
};

// O front manda o espaço ao criar: serve só para conferir com o da conta.
const NOVO = {
  type: 'object',
  required: ['nome'],
  additionalProperties: false,
  properties: { ...CAMPOS, contexto: { type: 'string', enum: ['pessoal', 'empresa'] } },
};

const OUTRO_ESPACO = {
  pessoal: 'Esta conta é pessoal: as finanças da empresa ficam numa conta de empresa.',
  empresa: 'Esta conta é de empresa: as finanças pessoais ficam numa conta pessoal.',
};

async function tipoDaConta(app, userId) {
  const { rows: [conta] } = await app.pool.query('select tipo from usuarios where id = $1', [userId]);
  if (!conta) throw erroHttp(401, 'Sua sessão expirou. Entre de novo.', 'sem_sessao');
  return conta.tipo;
}

export async function rotasMeses(app) {
  app.addHook('onRequest', app.autenticar);

  app.get('/meses', async request => {
    const { rows } = await app.pool.query(
      'select * from meses where user_id = $1 order by criado_em, id', [request.user.sub]);
    return rows.map(semDono);
  });

  app.post('/meses', { schema: { body: umOuVarios(NOVO, 24) } }, async (request, reply) => {
    const linhas = [].concat(request.body);
    const tipo = await tipoDaConta(app, request.user.sub);
    if (linhas.some(l => l.contexto && l.contexto !== tipo)) {
      throw erroHttp(403, OUTRO_ESPACO[tipo], 'outro_espaco');
    }
    const fixos = { user_id: request.user.sub, contexto: tipo };
    const { texto, valores } = montarInsert('meses', COLUNAS, linhas, fixos);
    const { rows } = await app.pool.query(texto, valores);
    return reply.code(201).send(rows.map(semDono));
  });

  // O espaço do mês não muda: só nome e meta de renda.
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

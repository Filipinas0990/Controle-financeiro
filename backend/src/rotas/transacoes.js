import { emTransacao } from '../banco.js';
import {
  erroHttp, montarInsert, montarUpdate, semDono, listaDeIds,
  UUID, DINHEIRO, TEXTO, TEXTO_OPCIONAL, PARAM_ID, umOuVarios,
} from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/transacoes e /api/v1/abatimentos
 *
 *    GET    /transacoes                       todos os lançamentos da conta
 *    POST   /transacoes                       um ou vários
 *    PATCH  /transacoes/:id                   altera
 *    DELETE /transacoes/:id                   apaga
 *    POST   /transacoes/:id/abatimentos       { valor, descricao? } paga uma parte
 *    GET    /abatimentos?transacao_id=a,b     abatimentos dos lançamentos
 * ------------------------------------------------------------------ */

const COLUNAS = ['mes_id', 'descricao', 'observacao', 'valor', 'valor_restante', 'tipo', 'categoria', 'data', 'status', 'loja_id'];

const CAMPOS = {
  mes_id:         UUID,
  descricao:      TEXTO(200),
  observacao:     TEXTO_OPCIONAL(500),
  valor:          DINHEIRO,
  valor_restante: { type: 'number', minimum: 0, maximum: 9_999_999_999.99 },
  tipo:           { type: 'string', enum: ['entrada', 'saida'] },
  categoria:      TEXTO_OPCIONAL(40),
  data:           { type: 'string', format: 'date' },
  status:         { type: 'string', enum: ['pago', 'pendente'] },
  loja_id:        { anyOf: [UUID, { type: 'null' }] },   // contas de empresa; null = da empresa toda
};

const NOVA = {
  type: 'object',
  required: ['mes_id', 'descricao', 'valor', 'tipo'],
  additionalProperties: false,
  properties: CAMPOS,
};

/** O total do dia vindo das vendas é recalculado pela API: mudar aqui seria desfeito na próxima venda. */
async function recusarSeForDasVendas(app, id, userId) {
  const { rows: [t] } = await app.pool.query('select origem from transacoes where id = $1 and user_id = $2', [id, userId]);
  if (t?.origem === 'vendas') {
    throw erroHttp(409, 'Este lançamento é o total do dia da página Vendas. Mude ou apague as vendas por lá.', 'lancamento_das_vendas');
  }
}

export async function rotasTransacoes(app) {
  app.addHook('onRequest', app.autenticar);

  app.get('/transacoes', async request => {
    const { rows } = await app.pool.query(
      'select * from transacoes where user_id = $1 order by criado_em, id', [request.user.sub]);
    return rows.map(semDono);
  });

  // Aceita várias de uma vez (lançamento repetido em N meses, extrato
  // importado): entram todas ou nenhuma, num INSERT só.
  app.post('/transacoes', { schema: { body: umOuVarios(NOVA, 500) } }, async (request, reply) => {
    const linhas = [].concat(request.body).map(l => ({ ...l, valor_restante: l.valor_restante ?? l.valor }));
    const { texto, valores } = montarInsert('transacoes', COLUNAS, linhas, { user_id: request.user.sub });
    const { rows } = await app.pool.query(texto, valores);
    return reply.code(201).send(rows.map(semDono));
  });

  app.patch('/transacoes/:id', {
    schema: {
      params: PARAM_ID,
      body: { type: 'object', minProperties: 1, additionalProperties: false, properties: CAMPOS },
    },
  }, async request => {
    await recusarSeForDasVendas(app, request.params.id, request.user.sub);
    const { texto, valores } = montarUpdate('transacoes', COLUNAS, request.body, { id: request.params.id, userId: request.user.sub });
    const { rows: [transacao] } = await app.pool.query(texto, valores);
    if (!transacao) throw erroHttp(404, 'Lançamento não encontrado.', 'transacao_inexistente');
    return semDono(transacao);
  });

  app.delete('/transacoes/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    await recusarSeForDasVendas(app, request.params.id, request.user.sub);
    const { rowCount } = await app.pool.query(
      'delete from transacoes where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw erroHttp(404, 'Lançamento não encontrado.', 'transacao_inexistente');
    return reply.code(204).send();
  });

  // Abatimento (pagamento parcial). Desconta e registra numa transação só,
  // e a conta é feita no banco: dois abatimentos ao mesmo tempo não se
  // atropelam, e o restante nunca fica negativo.
  app.post('/transacoes/:id/abatimentos', {
    schema: {
      params: PARAM_ID,
      body: {
        type: 'object',
        required: ['valor'],
        additionalProperties: false,
        properties: { valor: DINHEIRO, descricao: TEXTO_OPCIONAL(200) },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params;
    const userId = request.user.sub;
    const { valor, descricao = null } = request.body;
    await recusarSeForDasVendas(app, id, userId);

    const resultado = await emTransacao(app.pool, async cliente => {
      const { rows: [transacao] } = await cliente.query(
        `update transacoes set valor_restante = valor_restante - $3
          where id = $1 and user_id = $2 and valor_restante >= $3
          returning *`, [id, userId, valor]);
      if (!transacao) {
        const { rowCount } = await cliente.query('select 1 from transacoes where id = $1 and user_id = $2', [id, userId]);
        throw rowCount
          ? erroHttp(409, 'O valor é maior do que falta pagar.', 'abatimento_excede')
          : erroHttp(404, 'Lançamento não encontrado.', 'transacao_inexistente');
      }
      const { rows: [abatimento] } = await cliente.query(
        `insert into abatimentos (transacao_id, user_id, valor, descricao)
         values ($1, $2, $3, $4) returning *`, [id, userId, valor, descricao]);
      return { transacao: semDono(transacao), abatimento: semDono(abatimento) };
    });
    return reply.code(201).send(resultado);
  });

  app.get('/abatimentos', {
    schema: {
      querystring: {
        type: 'object',
        required: ['transacao_id'],
        properties: { transacao_id: { type: 'string', minLength: 1, maxLength: 4000 } },
      },
    },
  }, async request => {
    const ids = listaDeIds(request.query.transacao_id);
    const { rows } = await app.pool.query(
      `select * from abatimentos
        where user_id = $1 and transacao_id = any($2::uuid[])
        order by criado_em desc`, [request.user.sub, ids]);
    return rows.map(semDono);
  });
}

import { emTransacao } from '../banco.js';
import { erroHttp, montarInsert, montarUpdate, semDono, PARAM_ID, UUID } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/quadros, /api/colunas, /api/cartoes: tarefas estilo Trello
 *
 *    GET    /quadros | /colunas | /cartoes     tudo da conta
 *    POST   /quadros { nome }                  cria com "A fazer", "Fazendo", "Feito"
 *    POST   /colunas { quadro_id, nome, ordem }
 *    POST   /cartoes { coluna_id, titulo, descricao?, prazo?, etiqueta?, ordem }
 *    PATCH  /quadros/:id | /colunas/:id | /cartoes/:id
 *    DELETE /quadros/:id | /colunas/:id | /cartoes/:id   (com o que tem dentro)
 *    POST   /cartoes/ordem [{ id, ordem }]     renumeração em lote
 *
 *  Tudo filtrado pela conta da sessão; as chaves estrangeiras compostas
 *  impedem ligar dados de contas diferentes (veja migracoes/009_tarefas.sql).
 * ------------------------------------------------------------------ */

const LIMITE = { quadros: 30, colunas: 20, cartoes: 500 };
const COLUNAS_PADRAO = ['A fazer', 'Fazendo', 'Feito'];

const NOME      = { type: 'string', minLength: 1, maxLength: 60, pattern: '\\S' };
const TITULO    = { type: 'string', minLength: 1, maxLength: 200, pattern: '\\S' };
const ORDEM     = { type: 'number' };
const DESCRICAO = { type: ['string', 'null'], maxLength: 2000 };
const PRAZO     = { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] };
const ETIQUETA  = { anyOf: [{ type: 'string', pattern: '^#[0-9a-f]{6}$' }, { type: 'null' }] };

const corpo = (propriedades, obrigatorios = []) => ({
  type: 'object', additionalProperties: false, required: obrigatorios, properties: propriedades,
  ...(obrigatorios.length ? {} : { minProperties: 1 }),
});

const CAMPOS = {
  quadros: { nome: NOME, ordem: ORDEM },
  colunas: { quadro_id: UUID, nome: NOME, ordem: ORDEM },
  cartoes: { coluna_id: UUID, titulo: TITULO, descricao: DESCRICAO, prazo: PRAZO, etiqueta: ETIQUETA, ordem: ORDEM },
};
const EDITAVEIS = {
  quadros: ['nome', 'ordem'],
  colunas: ['nome', 'ordem'],
  cartoes: ['coluna_id', 'titulo', 'descricao', 'prazo', 'etiqueta', 'ordem'],
};
const NAO_ACHOU = { quadros: 'Quadro', colunas: 'Coluna', cartoes: 'Cartão' };

const limpar = texto => (typeof texto === 'string' ? texto.replace(/\s+/g, ' ').trim() : texto);

export async function rotasTarefas(app) {
  app.addHook('preHandler', app.autenticar);

  for (const tabela of ['quadros', 'colunas', 'cartoes']) {
    app.get(`/${tabela}`, async (request) => {
      const { rows } = await app.pool.query(
        `select * from ${tabela} where user_id = $1 order by ordem, criado_em`, [request.user.sub]);
      return rows.map(semDono);
    });

    app.patch(`/${tabela}/:id`, { schema: { params: PARAM_ID, body: corpo(CAMPOS[tabela]) } }, async (request) => {
      const campos = { ...request.body };
      for (const c of ['nome', 'titulo']) if (c in campos) campos[c] = limpar(campos[c]);
      const { texto, valores } = montarUpdate(tabela, EDITAVEIS[tabela], campos, { id: request.params.id, userId: request.user.sub });
      const { rows: [linha] } = await app.pool.query(texto, valores);
      if (!linha) throw erroHttp(404, `${NAO_ACHOU[tabela]} não encontrado.`, `${tabela}_inexistente`);
      return semDono(linha);
    });

    app.delete(`/${tabela}/:id`, { schema: { params: PARAM_ID } }, async (request, reply) => {
      const { rowCount } = await app.pool.query(
        `delete from ${tabela} where id = $1 and user_id = $2`, [request.params.id, request.user.sub]);
      if (!rowCount) throw erroHttp(404, `${NAO_ACHOU[tabela]} não encontrado.`, `${tabela}_inexistente`);
      return reply.code(204).send();
    });
  }

  // Quadro novo já vem com as três colunas padrão.
  app.post('/quadros', { schema: { body: corpo({ nome: NOME, ordem: ORDEM, inicial: { type: 'boolean' } }, ['nome']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const resultado = await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`quadros:${userId}`]);
      const { rows: [{ total }] } = await cliente.query('select count(*)::int as total from quadros where user_id = $1', [userId]);
      // Quadro da primeira visita: só se a conta ainda não tem nenhum (duas abas não criam dois).
      if (request.body.inicial && total > 0) throw erroHttp(409, 'A conta já tem um quadro.', 'quadro_existente');
      if (total >= LIMITE.quadros) throw erroHttp(400, `Você chegou ao máximo de ${LIMITE.quadros} quadros.`, 'limite_quadros');
      let { ordem } = request.body;
      if (ordem == null) {
        ({ rows: [{ proxima: ordem }] } = await cliente.query(
          'select coalesce(max(ordem), 0) + 1 as proxima from quadros where user_id = $1', [userId]));
      }
      const ins = montarInsert('quadros', ['nome', 'ordem'], [{ nome: limpar(request.body.nome), ordem }], { user_id: userId });
      const { rows: [quadro] } = await cliente.query(ins.texto, ins.valores);
      const cols = montarInsert('colunas', ['quadro_id', 'nome', 'ordem'],
        COLUNAS_PADRAO.map((nome, i) => ({ quadro_id: quadro.id, nome, ordem: i + 1 })), { user_id: userId });
      const { rows: colunas } = await cliente.query(cols.texto, cols.valores);
      return { quadro: semDono(quadro), colunas: colunas.map(semDono) };
    });
    return reply.code(201).send(resultado);
  });

  app.post('/colunas', { schema: { body: corpo(CAMPOS.colunas, ['quadro_id', 'nome', 'ordem']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const linha = await emTransacao(app.pool, async (cliente) => {
      const { rows: [{ total }] } = await cliente.query(
        'select count(*)::int as total from colunas where quadro_id = $1 and user_id = $2', [request.body.quadro_id, userId]);
      if (total >= LIMITE.colunas) throw erroHttp(400, `Este quadro já tem ${LIMITE.colunas} colunas.`, 'limite_colunas');
      const ins = montarInsert('colunas', ['quadro_id', 'nome', 'ordem'], [{ ...request.body, nome: limpar(request.body.nome) }], { user_id: userId });
      const { rows: [nova] } = await cliente.query(ins.texto, ins.valores);
      return nova;
    });
    return reply.code(201).send(semDono(linha));
  });

  app.post('/cartoes', { schema: { body: corpo(CAMPOS.cartoes, ['coluna_id', 'titulo', 'ordem']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const linha = await emTransacao(app.pool, async (cliente) => {
      const { rows: [{ total }] } = await cliente.query(
        'select count(*)::int as total from cartoes where coluna_id = $1 and user_id = $2', [request.body.coluna_id, userId]);
      if (total >= LIMITE.cartoes) throw erroHttp(400, `Esta coluna já tem ${LIMITE.cartoes} cartões.`, 'limite_cartoes');
      const ins = montarInsert('cartoes', EDITAVEIS.cartoes, [{ ...request.body, titulo: limpar(request.body.titulo) }], { user_id: userId });
      const { rows: [novo] } = await cliente.query(ins.texto, ins.valores);
      return novo;
    });
    return reply.code(201).send(semDono(linha));
  });

  // Renumeração em lote (quando as ordens ficam próximas demais depois de muitos arrastos).
  app.post('/cartoes/ordem', {
    schema: {
      body: {
        type: 'array', minItems: 1, maxItems: LIMITE.cartoes,
        items: { type: 'object', required: ['id', 'ordem'], additionalProperties: false, properties: { id: UUID, ordem: ORDEM } },
      },
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    await emTransacao(app.pool, async (cliente) => {
      for (const { id, ordem } of request.body) {
        await cliente.query('update cartoes set ordem = $3 where id = $1 and user_id = $2', [id, userId, ordem]);
      }
    });
    return reply.code(204).send();
  });
}

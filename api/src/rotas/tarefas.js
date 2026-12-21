import { emTransacao } from '../banco.js';
import { erroHttp, montarInsert, montarUpdate, semDono, PARAM_ID, UUID } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/quadros, /colunas, /cartoes: tarefas estilo Trello
 *
 *    GET    /quadros | /colunas | /cartoes     tudo da conta
 *    POST   /quadros { nome }                  cria com "A fazer", "Fazendo", "Feito"
 *    POST   /colunas { quadro_id, nome, ordem? }
 *    POST   /cartoes { coluna_id, titulo, descricao?, prazo?, etiqueta?, ordem? }
 *           (sem ordem: vai para o fim, calculado aqui com o pai travado)
 *    PATCH  /quadros/:id | /colunas/:id | /cartoes/:id
 *    DELETE /quadros/:id | /colunas/:id | /cartoes/:id   (com o que tem dentro)
 *    POST   /quadros/:id/colunas/renumeracao   ordens 1, 2, 3… (quando ficam coladas)
 *    POST   /colunas/:id/cartoes/renumeracao
 *
 *  Tudo filtrado pela conta da sessão; as chaves estrangeiras compostas
 *  impedem ligar dados de contas diferentes (veja migracoes/009_tarefas.sql).
 *  Criar ou mover para dentro de um pai trava a linha do pai: os limites
 *  valem mesmo com dois pedidos ao mesmo tempo.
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

// O que cada PATCH pode mudar (coluna não troca de quadro).
const EDITAVEIS = {
  quadros: { nome: NOME, ordem: ORDEM },
  colunas: { nome: NOME, ordem: ORDEM },
  cartoes: { coluna_id: UUID, titulo: TITULO, descricao: DESCRICAO, prazo: PRAZO, etiqueta: ETIQUETA, ordem: ORDEM },
};
// 404 de cada tabela: { erro, codigo } no singular, como no resto da API.
const NAO_ACHOU = {
  quadros: ['Quadro não encontrado.', 'quadro_inexistente'],
  colunas: ['Coluna não encontrada.', 'coluna_inexistente'],
  cartoes: ['Cartão não encontrado.', 'cartao_inexistente'],
};
const naoAchou = tabela => erroHttp(404, ...NAO_ACHOU[tabela]);
// Pai de cada tabela: [tabela do pai, coluna que aponta para ele].
const PAI = { colunas: ['quadros', 'quadro_id'], cartoes: ['colunas', 'coluna_id'] };

const limpar = texto => (typeof texto === 'string' ? texto.replace(/\s+/g, ' ').trim() : texto);

/** Trava a linha do pai (da conta) até o fim da transação; 404 se não existe. */
async function travarPai(cliente, tabelaPai, id, userId) {
  const { rows } = await cliente.query(`select id from ${tabelaPai} where id = $1 and user_id = $2 for update`, [id, userId]);
  if (!rows.length) throw naoAchou(tabelaPai);
}

/** Recusa se o pai já tem o máximo de filhos (sem contar `semContar`, o item que está sendo movido). */
async function conferirLimite(cliente, tabela, paiId, userId, semContar = null) {
  const [, campo] = PAI[tabela];
  const { rows: [{ total }] } = await cliente.query(
    `select count(*)::int as total from ${tabela} where ${campo} = $1 and user_id = $2${semContar ? ' and id <> $3' : ''}`,
    semContar ? [paiId, userId, semContar] : [paiId, userId]);
  if (total >= LIMITE[tabela]) {
    throw erroHttp(409, tabela === 'cartoes' ? `Esta coluna já tem ${LIMITE.cartoes} cartões.` : `Este quadro já tem ${LIMITE.colunas} colunas.`, `limite_${tabela}`);
  }
}

/** Cria coluna ou cartão no fim do pai (ou na ordem pedida), com o pai travado. */
async function criarFilho(app, tabela, corpoPedido, userId) {
  const [tabelaPai, campo] = PAI[tabela];
  return emTransacao(app.pool, async (cliente) => {
    await travarPai(cliente, tabelaPai, corpoPedido[campo], userId);
    await conferirLimite(cliente, tabela, corpoPedido[campo], userId);
    let { ordem } = corpoPedido;
    if (ordem == null) {
      ({ rows: [{ proxima: ordem }] } = await cliente.query(
        `select coalesce(max(ordem), 0) + 1 as proxima from ${tabela} where ${campo} = $1 and user_id = $2`, [corpoPedido[campo], userId]));
    }
    const campos = [campo, ...Object.keys(EDITAVEIS[tabela]).filter(c => c !== campo)];
    const ins = montarInsert(tabela, campos, [{ ...corpoPedido, ordem }], { user_id: userId });
    const { rows: [nova] } = await cliente.query(ins.texto, ins.valores);
    return nova;
  });
}

export async function rotasTarefas(app) {
  app.addHook('onRequest', app.autenticar);

  for (const tabela of ['quadros', 'colunas', 'cartoes']) {
    app.get(`/${tabela}`, async (request) => {
      const { rows } = await app.pool.query(
        `select * from ${tabela} where user_id = $1 order by ordem, criado_em`, [request.user.sub]);
      return rows.map(semDono);
    });

    app.patch(`/${tabela}/:id`, { schema: { params: PARAM_ID, body: corpo(EDITAVEIS[tabela]) } }, async (request) => {
      const userId = request.user.sub;
      const campos = { ...request.body };
      for (const c of ['nome', 'titulo']) if (c in campos) campos[c] = limpar(campos[c]);
      const { texto, valores } = montarUpdate(tabela, Object.keys(EDITAVEIS[tabela]), campos, { id: request.params.id, userId });
      const atualizar = async (cliente) => {
        const { rows: [linha] } = await cliente.query(texto, valores);
        if (!linha) throw naoAchou(tabela);
        return semDono(linha);
      };
      // Cartão indo para outra coluna: a de destino é travada e não pode passar do limite.
      if (tabela === 'cartoes' && campos.coluna_id) {
        return emTransacao(app.pool, async (cliente) => {
          await travarPai(cliente, 'colunas', campos.coluna_id, userId);
          await conferirLimite(cliente, 'cartoes', campos.coluna_id, userId, request.params.id);
          return atualizar(cliente);
        });
      }
      return atualizar(app.pool);
    });

    app.delete(`/${tabela}/:id`, { schema: { params: PARAM_ID } }, async (request, reply) => {
      const { rowCount } = await app.pool.query(
        `delete from ${tabela} where id = $1 and user_id = $2`, [request.params.id, request.user.sub]);
      if (!rowCount) throw naoAchou(tabela);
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
      if (total >= LIMITE.quadros) throw erroHttp(409, `Você chegou ao máximo de ${LIMITE.quadros} quadros.`, 'limite_quadros');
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

  app.post('/colunas', { schema: { body: corpo({ quadro_id: UUID, nome: NOME, ordem: ORDEM }, ['quadro_id', 'nome']) } }, async (request, reply) => {
    const linha = await criarFilho(app, 'colunas', { ...request.body, nome: limpar(request.body.nome) }, request.user.sub);
    return reply.code(201).send(semDono(linha));
  });

  app.post('/cartoes', { schema: { body: corpo(EDITAVEIS.cartoes, ['coluna_id', 'titulo']) } }, async (request, reply) => {
    const linha = await criarFilho(app, 'cartoes', { ...request.body, titulo: limpar(request.body.titulo) }, request.user.sub);
    return reply.code(201).send(semDono(linha));
  });

  // Renumeração (1, 2, 3…) no próprio servidor, na ordem atual: quando os arrastos deixam as ordens coladas.
  for (const [tabelaPai, tabela] of [['quadros', 'colunas'], ['colunas', 'cartoes']]) {
    const [, campo] = PAI[tabela];
    app.post(`/${tabelaPai}/:id/${tabela}/renumeracao`, { schema: { params: PARAM_ID } }, async (request, reply) => {
      const userId = request.user.sub;
      await emTransacao(app.pool, async (cliente) => {
        await travarPai(cliente, tabelaPai, request.params.id, userId);
        await cliente.query(
          `update ${tabela} t set ordem = n.posicao
             from (select id, row_number() over (order by ordem, criado_em, id) as posicao
                     from ${tabela} where ${campo} = $1 and user_id = $2) n
            where t.id = n.id`,
          [request.params.id, userId]);
      });
      return reply.code(204).send();
    });
  }
}

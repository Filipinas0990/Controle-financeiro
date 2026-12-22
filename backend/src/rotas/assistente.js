import { erroHttp, PARAM_ID } from '../util.js';
import { IMAGEM, MAX_LANCAMENTOS, CORPO_CATEGORIAS } from '../ia.js';
import { responder, conversaAberta, SAIDA } from '../assistente/nucleo.js';
import { usoDoMes, tokensDoMes } from '../uso-ia.js';
import { PROVEDORES } from '../provedores-ia.js';
import { lancarProposta } from '../assistente/lancar.js';
import { ACOES } from '../compartilhado/acoes.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/assistente: o chat do app
 *
 *    GET    /assistente/conversa                     a conversa aberta e suas mensagens
 *    DELETE /assistente/conversa                     encerra (a próxima mensagem abre outra)
 *    POST   /assistente/mensagens                    manda uma mensagem e recebe a resposta (201)
 *    PATCH  /assistente/propostas/:id                { estado: lancada | descartada, itens?, lancados? }
 *    POST   /assistente/propostas/:id/lancamentos    { itens } grava o cartão: lançamentos e ações (201)
 *    GET    /assistente/uso                          { gastoUsd, limiteUsd } do mês
 *
 *  O "cérebro" fica em src/assistente/nucleo.js (também usado pelo
 *  Telegram). O campo "categorias" que versões antigas da tela mandam é
 *  aceito e ignorado: as categorias vêm do servidor.
 * ------------------------------------------------------------------ */

const MAX_TEXTO = 4_000;
const MAX_TEXTO_ANEXO = 150_000;
const MAX_IMAGENS = 8;
const MAX_NA_TELA = 200;         // mensagens devolvidas ao abrir a conversa

/* ---------- Esquemas dos pedidos ---------- */

const ANEXO = {
  type: 'object',
  required: ['tipo', 'nome'],
  additionalProperties: false,
  properties: {
    tipo:    { type: 'string', enum: ['imagem', 'pdf', 'texto'] },
    nome:    { type: 'string', minLength: 1, maxLength: 120 },
    paginas: { type: 'integer', minimum: 1, maximum: 100_000 },
  },
};

const CORPO_MENSAGEM = {
  type: 'object',
  additionalProperties: false,
  anyOf: [{ required: ['texto'] }, { required: ['imagens'] }, { required: ['textoAnexo'] }],
  properties: {
    texto:      { type: 'string', minLength: 1, maxLength: MAX_TEXTO },
    textoAnexo: { type: 'string', minLength: 1, maxLength: MAX_TEXTO_ANEXO },
    imagens:    { type: 'array', minItems: 1, maxItems: MAX_IMAGENS, items: IMAGEM },
    anexos:     { type: 'array', maxItems: 12, items: ANEXO },
    categorias: CORPO_CATEGORIAS,
  },
};

// Lançamento (data, descrição, valor, tipo…) ou ação do cartão (só chave, acao e marcado:
// o resto vem da proposta guardada). lancar.js confere cada um; sem "required" aqui.
const ITEM_PROPOSTA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    chave:     { type: 'integer', minimum: 0 },
    acao:      { type: 'string', enum: Object.keys(ACOES) },
    data:      { type: 'string', format: 'date' },
    descricao: { type: 'string', minLength: 1, maxLength: 200 },
    valor:     { type: 'number', exclusiveMinimum: 0, maximum: 9_999_999_999.99 },
    tipo:      { type: 'string', enum: ['entrada', 'saida'] },
    categoria: { type: 'string', maxLength: 40 },
    status:    { type: 'string', enum: ['pago', 'pendente'] },
    marcado:   { type: 'boolean' },
  },
};

const CORPO_PROPOSTA = {
  type: 'object',
  required: ['estado'],
  additionalProperties: false,
  properties: {
    estado:   { type: 'string', enum: ['lancada', 'descartada'] },
    itens:    { type: 'array', maxItems: MAX_LANCAMENTOS, items: ITEM_PROPOSTA },
    lancados: { type: 'integer', minimum: 0, maximum: MAX_LANCAMENTOS },
  },
};


/* ---------- Rotas ---------- */

export async function rotasAssistente(app, { config }) {
  app.addHook('onRequest', app.autenticar);

  app.get('/assistente/conversa', async request => {
    const userId = request.user.sub;
    const conversa = await conversaAberta(app.pool, userId);
    if (!conversa) return { conversa: null, mensagens: [] };
    // Só o que aparece na tela: mensagens da pessoa e respostas com texto ou cartão.
    const { rows } = await app.pool.query(
      `select * from (
         select ${SAIDA}, ordem from mensagens
          where conversa_id = $1 and user_id = $2
            and (papel = 'usuario' or (papel = 'assistente' and (texto <> '' or proposta is not null)))
          order by ordem desc limit ${MAX_NA_TELA}
       ) ultimas order by ordem`, [conversa.id, userId]);
    return { conversa, mensagens: rows.map(({ ordem, ...m }) => m) };
  });


  app.post('/assistente/mensagens', {
    bodyLimit: 12 * 1024 * 1024,
    config: { rateLimit: { max: 60, timeWindow: '1 hour' } },
    schema: { body: CORPO_MENSAGEM },
  }, async (request, reply) => {
    const { texto, imagens, textoAnexo, anexos } = request.body;
    return reply.code(201).send(await responder({
      pool: app.pool, config, log: request.log, userId: request.user.sub,
      texto, imagens, textoAnexo, anexos, origem: 'app',
    }));
  });

  // "Lançar" do cartão: grava no servidor, numa transação (o mesmo caminho do Telegram).
  app.post('/assistente/propostas/:id/lancamentos', {
    schema: {
      params: PARAM_ID,
      body: {
        type: 'object',
        required: ['itens'],
        additionalProperties: false,
        properties: { itens: { type: 'array', minItems: 1, maxItems: MAX_LANCAMENTOS, items: ITEM_PROPOSTA } },
      },
    },
  }, async (request, reply) => reply.code(201).send(await lancarProposta({
    pool: app.pool, userId: request.user.sub, mensagemId: request.params.id, itens: request.body.itens, origem: 'app',
  })));

  app.get('/assistente/uso', async request => {
    const userId = request.user.sub;
    const { rows: [u] } = await app.pool.query('select ia_provedor, ia_cota from usuarios where id = $1', [userId]);
    const provedor = PROVEDORES[u?.ia_provedor] ? u.ia_provedor : null;
    const modo = provedor ? (PROVEDORES[provedor].modo ?? 'chave') : null;
    return {
      provedor,
      modo,
      gastoUsd: await usoDoMes(app.pool, userId),
      limiteUsd: modo === 'cli' ? 0 : (Number(config.limiteMensalUsd) || 0),
      tokensMes: await tokensDoMes(app.pool, userId),
      cota: modo === 'cli' ? (u?.ia_cota ?? null) : null,
    };
  });

  app.patch('/assistente/propostas/:id', {
    schema: { params: PARAM_ID, body: CORPO_PROPOSTA },
  }, async request => {
    const userId = request.user.sub;
    const { estado, itens, lancados } = request.body;
    const mudancas = { estado };
    // Caminho antigo da tela (ela mesma gravava os lançamentos). Ações só se gravam pelo POST.
    if (itens && !itens.some(i => i.acao)) mudancas.itens = itens.map((item, i) => ({ chave: i, categoria: '', status: 'pago', marcado: true, ...item }));
    if (lancados != null) mudancas.lancados = lancados;

    const { rows: [mensagem] } = await app.pool.query(
      `update mensagens set proposta = proposta || $3::jsonb
        where id = $1 and user_id = $2 and papel = 'assistente' and proposta->>'estado' = 'aberta'
        returning ${SAIDA}`, [request.params.id, userId, JSON.stringify(mudancas)]);
    if (mensagem) return mensagem;

    const { rowCount } = await app.pool.query(
      'select 1 from mensagens where id = $1 and user_id = $2 and proposta is not null', [request.params.id, userId]);
    throw rowCount
      ? erroHttp(409, 'Este cartão já foi lançado, descartado ou corrigido.', 'proposta_fechada')
      : erroHttp(404, 'Cartão não encontrado.', 'proposta_inexistente');
  });

  app.delete('/assistente/conversa', async (request, reply) => {
    await app.pool.query(
      'update conversas set encerrada_em = now() where user_id = $1 and encerrada_em is null', [request.user.sub]);
    return reply.code(204).send();
  });
}

import { createHash, randomBytes } from 'node:crypto';
import { emTransacao } from '../banco.js';
import { erroHttp, montarInsert, montarUpdate, semDono, PARAM_ID, UUID } from '../util.js';
import {
  CARGOS, REGIMES, PAGAMENTOS, LIMITES_EMPRESA as LIMITE, limparDocumento, normalizarVenda,
} from '../compartilhado/empresa.js';
import { gravarVendas, sincronizarCaixa, travarVendas } from '../vendas.js';

/* ------------------------------------------------------------------ *
 *  /api/v1: módulos da empresa (só contas do tipo empresa)
 *
 *    GET         /empresa                 perfil, lojas, equipe e integrações
 *    PUT         /empresa/perfil          { ramo, regime, sobre, rateio, vendas_no_caixa }
 *    POST        /lojas, /equipe, /clientes        PATCH|DELETE em /:id
 *    GET         /clientes                com total comprado e última compra
 *    GET         /vendas?de=&ate=         as 500 mais novas do período e os totais
 *    POST        /vendas                  uma venda (ids)   PATCH|DELETE /vendas/:id
 *    POST        /vendas/importacao       { loja_id?, vendas: [linhas da planilha] }
 *    GET         /vendas/resumo?de=&ate=  total por mês, loja e vendedor (comissões)
 *    POST        /integracoes-pdv         cria e devolve o token (só desta vez)
 *    POST        /integracoes-pdv/:id/token   troca o token    DELETE /integracoes-pdv/:id
 *
 *  Para o PDV (sem sessão: Authorization: Bearer <token da integração>):
 *    GET         /pdv/situacao            confere o token
 *    POST        /pdv/vendas              uma venda, uma lista ou { vendas: [...] }
 *
 *  DRE, resultado por loja, comissões e previsão são contas da tela, com as
 *  mesmas funções que o assistente usa (compartilhado/empresa.js).
 * ------------------------------------------------------------------ */

const nulo = esquema => ({ anyOf: [esquema, { type: 'null' }] });
const NOME = max => ({ type: 'string', minLength: 1, maxLength: max, pattern: '\\S' });
const TEXTO = max => nulo({ type: 'string', maxLength: max });
const DINHEIRO0 = { type: 'number', minimum: 0, maximum: 9_999_999_999.99 };
const DINHEIRO = { type: 'number', exclusiveMinimum: 0, maximum: 9_999_999_999.99 };
const DATA = { type: 'string', format: 'date' };
const enumDe = obj => ({ type: 'string', enum: Object.keys(obj) });
const corpo = (properties, required = []) => ({ type: 'object', additionalProperties: false, minProperties: 1, required, properties });
const PERIODO = { type: 'object', required: ['de', 'ate'], properties: { de: DATA, ate: DATA } };

const LOJA = { nome: NOME(60), cidade: TEXTO(60), ativa: { type: 'boolean' } };
const CLIENTE = { nome: NOME(120), documento: TEXTO(30), telefone: TEXTO(30), email: TEXTO(160), cidade: TEXTO(60), observacao: TEXTO(500) };
const PESSOA = {
  nome: NOME(80), cargo: enumDe(CARGOS), loja_id: nulo(UUID), salario: DINHEIRO0,
  comissao_pct: { type: 'number', minimum: 0, maximum: 100 }, comissao_de: { type: 'string', enum: ['proprias', 'loja'] },
  meta: nulo(DINHEIRO), bonus: DINHEIRO0, admissao: nulo(DATA), ativo: { type: 'boolean' },
};
const VENDA = {
  data: DATA, valor: DINHEIRO, descricao: TEXTO(200), pagamento: enumDe(PAGAMENTOS),
  situacao: { type: 'string', enum: ['concluida', 'cancelada'] },
  loja_id: nulo(UUID), vendedor_id: nulo(UUID), cliente_id: nulo(UUID),
};
const PERFIL = {
  ramo: TEXTO(80), regime: nulo(enumDe(REGIMES)), sobre: TEXTO(1000),
  rateio: { type: 'string', enum: ['faturamento', 'igual'] }, vendas_no_caixa: { type: 'boolean' },
};
const PERFIL_PADRAO = { ramo: null, regime: null, sobre: null, rateio: 'faturamento', vendas_no_caixa: true };
const COLUNAS_INTEGRACAO = 'id, nome, loja_id, token_final, ultimo_uso, criado_em';
const MAX_LOTE = 500;

const hashDe = token => createHash('sha256').update(token).digest('hex');
const novoToken = () => `kpdv_${randomBytes(32).toString('hex')}`;

/** Vazio vira null; documento fica só com letras e números. */
function limpar(campos) {
  const r = {};
  for (const [k, v] of Object.entries(campos)) r[k] = typeof v === 'string' ? v.trim() || null : v;
  if ('documento' in r) r.documento = limparDocumento(r.documento);
  return r;
}

/** Erros do banco que têm uma explicação melhor para quem está na tela. */
async function comErros(mapa, fn) {
  try { return await fn(); } catch (erro) { throw mapa[erro.code] ?? erro; }
}

export async function rotasEmpresa(app) {
  app.addHook('onRequest', app.autenticar);
  app.addHook('preHandler', async (request) => {
    const { rows: [conta] } = await app.pool.query('select tipo from usuarios where id = $1', [request.user.sub]);
    if (conta?.tipo !== 'empresa') throw erroHttp(403, 'Este módulo é das contas de empresa.', 'so_empresa');
  });

  app.get('/empresa', async (request) => {
    const u = [request.user.sub];
    const [perfil, lojas, equipe, integracoes] = await Promise.all([
      app.pool.query('select * from empresa_perfil where user_id = $1', u),
      app.pool.query('select * from lojas where user_id = $1 order by lower(nome)', u),
      app.pool.query('select * from equipe where user_id = $1 order by lower(nome)', u),
      app.pool.query(`select ${COLUNAS_INTEGRACAO} from integracoes_pdv where user_id = $1 order by criado_em`, u),
    ]);
    return {
      perfil: perfil.rows[0] ? semDono(perfil.rows[0]) : PERFIL_PADRAO,
      lojas: lojas.rows.map(semDono), equipe: equipe.rows.map(semDono), integracoes: integracoes.rows,
    };
  });

  app.put('/empresa/perfil', { schema: { body: corpo(PERFIL, ['rateio', 'vendas_no_caixa']) } }, async (request) => {
    const userId = request.user.sub;
    const p = { ...PERFIL_PADRAO, ...limpar(request.body) };
    return emTransacao(app.pool, async (cliente) => {
      await travarVendas(cliente, userId);
      const { rows: [antes] } = await cliente.query('select vendas_no_caixa from empresa_perfil where user_id = $1', [userId]);
      const { rows: [salvo] } = await cliente.query(
        `insert into empresa_perfil (user_id, ramo, regime, sobre, rateio, vendas_no_caixa) values ($1, $2, $3, $4, $5, $6)
         on conflict (user_id) do update set ramo = $2, regime = $3, sobre = $4, rateio = $5, vendas_no_caixa = $6 returning *`,
        [userId, p.ramo, p.regime, p.sobre, p.rateio, p.vendas_no_caixa]);
      if ((antes?.vendas_no_caixa ?? true) !== p.vendas_no_caixa) {
        const { rows: dias } = await cliente.query('select distinct data, loja_id from vendas where user_id = $1', [userId]);
        await sincronizarCaixa(cliente, userId, dias);
      }
      return semDono(salvo);
    });
  });

  /* ---------- Lojas, equipe e clientes: o mesmo cadastro ---------- */

  function cadastro({ tabela, caminho, campos, limite, codigo, sumiu, erros = {}, obrigatorios = ['nome'] }) {
    const colunas = Object.keys(campos);
    app.post(caminho, { schema: { body: corpo(campos, obrigatorios) } }, async (request, reply) => {
      const userId = request.user.sub;
      const { rows: [{ total }] } = await app.pool.query(`select count(*)::int as total from ${tabela} where user_id = $1`, [userId]);
      if (total >= limite) throw erroHttp(409, `Você chegou ao máximo de ${limite} cadastros aqui.`, `limite_${tabela}`);
      const { texto, valores } = montarInsert(tabela, colunas, [limpar(request.body)], { user_id: userId });
      const { rows: [linha] } = await comErros(erros, () => app.pool.query(texto, valores));
      return reply.code(201).send(semDono(linha));
    });
    app.patch(`${caminho}/:id`, { schema: { params: PARAM_ID, body: corpo(campos) } }, async (request) => {
      const { texto, valores } = montarUpdate(tabela, colunas, limpar(request.body), { id: request.params.id, userId: request.user.sub });
      const { rows: [linha] } = await comErros(erros, () => app.pool.query(texto, valores));
      if (!linha) throw erroHttp(404, sumiu, `${codigo}_inexistente`);
      return semDono(linha);
    });
    app.delete(`${caminho}/:id`, { schema: { params: PARAM_ID } }, async (request, reply) => {
      const emUso = { 23503: erroHttp(409, 'Já tem movimento ligado a este cadastro. Desative em vez de apagar, para não perder o histórico.', `${codigo}_em_uso`) };
      const { rowCount } = await comErros(emUso, () =>
        app.pool.query(`delete from ${tabela} where id = $1 and user_id = $2`, [request.params.id, request.user.sub]));
      if (!rowCount) throw erroHttp(404, sumiu, `${codigo}_inexistente`);
      return reply.code(204).send();
    });
  }

  cadastro({
    tabela: 'lojas', caminho: '/lojas', campos: LOJA, limite: LIMITE.lojas, codigo: 'loja', sumiu: 'Loja não encontrada.',
    erros: { 23505: erroHttp(409, 'Já existe uma loja com esse nome.', 'loja_repetida') },
  });
  cadastro({
    tabela: 'equipe', caminho: '/equipe', campos: PESSOA, limite: LIMITE.equipe, codigo: 'pessoa', sumiu: 'Pessoa não encontrada.',
    obrigatorios: ['nome', 'cargo'],
  });
  cadastro({
    tabela: 'clientes', caminho: '/clientes', campos: CLIENTE, limite: LIMITE.clientes, codigo: 'cliente', sumiu: 'Cliente não encontrado.',
    erros: { 23505: erroHttp(409, 'Já existe um cliente com esse CPF ou CNPJ.', 'cliente_repetido') },
  });

  app.get('/clientes', async (request) => {
    const { rows } = await app.pool.query(
      `select c.*, coalesce(v.total, 0)::float8 as total, coalesce(v.compras, 0) as compras, v.ultima
         from clientes c
         left join (select cliente_id, sum(valor) as total, count(*)::int as compras, max(data) as ultima
                      from vendas where user_id = $1 and situacao = 'concluida' and cliente_id is not null group by cliente_id) v
           on v.cliente_id = c.id
        where c.user_id = $1 order by lower(c.nome)`, [request.user.sub]);
    return rows.map(semDono);
  });

  /* ---------- Vendas ---------- */

  app.get('/vendas', { schema: { querystring: PERIODO } }, async (request) => {
    const params = [request.user.sub, request.query.de, request.query.ate];
    const [{ rows: vendas }, { rows: [total] }] = await Promise.all([
      app.pool.query(
        `select v.*, c.nome as cliente, i.nome as integracao from vendas v
           left join clientes c on c.id = v.cliente_id
           left join integracoes_pdv i on i.id = v.integracao_id
          where v.user_id = $1 and v.data between $2 and $3 order by v.data desc, v.criado_em desc limit 500`, params),
      app.pool.query(
        `select count(*)::int as quantidade, coalesce(sum(valor), 0)::float8 as total from vendas
          where user_id = $1 and data between $2 and $3 and situacao = 'concluida'`, params),
    ]);
    return { vendas: vendas.map(semDono), ...total };
  });

  app.get('/vendas/resumo', { schema: { querystring: PERIODO } }, async (request) => {
    const { rows } = await app.pool.query(
      `select to_char(data, 'YYYY-MM') as mes, loja_id, vendedor_id, sum(valor)::float8 as total, count(*)::int as quantidade
         from vendas where user_id = $1 and data between $2 and $3 and situacao = 'concluida' group by 1, 2, 3`,
      [request.user.sub, request.query.de, request.query.ate]);
    return rows;
  });

  app.post('/vendas', { schema: { body: corpo(VENDA, ['data', 'valor']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const venda = await emTransacao(app.pool, async (cliente) => {
      await travarVendas(cliente, userId);
      const { texto, valores } = montarInsert('vendas', Object.keys(VENDA), [limpar(request.body)], { user_id: userId });
      const { rows: [nova] } = await cliente.query(texto, valores);
      await sincronizarCaixa(cliente, userId, [nova]);
      return nova;
    });
    return reply.code(201).send(semDono(venda));
  });

  app.patch('/vendas/:id', { schema: { params: PARAM_ID, body: corpo(VENDA) } }, async (request) => {
    const userId = request.user.sub;
    return emTransacao(app.pool, async (cliente) => {
      await travarVendas(cliente, userId);
      const { rows: [antes] } = await cliente.query('select data, loja_id from vendas where id = $1 and user_id = $2', [request.params.id, userId]);
      if (!antes) throw erroHttp(404, 'Venda não encontrada.', 'venda_inexistente');
      const { texto, valores } = montarUpdate('vendas', Object.keys(VENDA), limpar(request.body), { id: request.params.id, userId });
      const { rows: [depois] } = await cliente.query(texto, valores);
      await sincronizarCaixa(cliente, userId, [antes, depois]);
      return semDono(depois);
    });
  });

  app.delete('/vendas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const userId = request.user.sub;
    await emTransacao(app.pool, async (cliente) => {
      await travarVendas(cliente, userId);
      const { rows: [antiga] } = await cliente.query(
        'delete from vendas where id = $1 and user_id = $2 returning data, loja_id', [request.params.id, userId]);
      if (!antiga) throw erroHttp(404, 'Venda não encontrada.', 'venda_inexistente');
      await sincronizarCaixa(cliente, userId, [antiga]);
    });
    return reply.code(204).send();
  });

  app.post('/vendas/importacao', {
    schema: { body: corpo({ loja_id: nulo(UUID), vendas: { type: 'array', minItems: 1, maxItems: MAX_LOTE, items: { type: 'object' } } }, ['vendas']) },
  }, async (request) => {
    const { vendas, erros } = normalizarLote(request.body.vendas);
    if (!vendas.length) throw erroHttp(400, `Nenhuma venda válida. ${erros[0]?.erro ?? ''}`.trim(), 'vendas_invalidas');
    const r = await emTransacao(app.pool, cliente =>
      gravarVendas(cliente, request.user.sub, vendas, { lojaPadrao: request.body.loja_id ?? null }));
    return { ...r, erros };
  });

  /* ---------- Integrações ---------- */

  app.post('/integracoes-pdv', { schema: { body: corpo({ nome: NOME(60), loja_id: nulo(UUID) }, ['nome']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const { rows: [{ total }] } = await app.pool.query('select count(*)::int as total from integracoes_pdv where user_id = $1', [userId]);
    if (total >= LIMITE.integracoes) throw erroHttp(409, `Você chegou ao máximo de ${LIMITE.integracoes} integrações.`, 'limite_integracoes');
    const token = novoToken();
    const { rows: [nova] } = await app.pool.query(
      `insert into integracoes_pdv (user_id, nome, loja_id, token_hash, token_final) values ($1, $2, $3, $4, $5) returning ${COLUNAS_INTEGRACAO}`,
      [userId, request.body.nome.trim(), request.body.loja_id ?? null, hashDe(token), token.slice(-4)]);
    return reply.code(201).send({ ...nova, token });
  });

  app.post('/integracoes-pdv/:id/token', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const token = novoToken();
    const { rows: [r] } = await app.pool.query(
      `update integracoes_pdv set token_hash = $3, token_final = $4 where id = $1 and user_id = $2 returning ${COLUNAS_INTEGRACAO}`,
      [request.params.id, request.user.sub, hashDe(token), token.slice(-4)]);
    if (!r) throw erroHttp(404, 'Integração não encontrada.', 'integracao_inexistente');
    return reply.code(201).send({ ...r, token });
  });

  app.delete('/integracoes-pdv/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from integracoes_pdv where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw erroHttp(404, 'Integração não encontrada.', 'integracao_inexistente');
    return reply.code(204).send();
  });
}

/** Separa as vendas válidas das recusadas (com a posição na lista, a partir de 1). */
function normalizarLote(brutas) {
  const vendas = [], erros = [];
  brutas.forEach((bruta, i) => {
    const { venda, erro } = normalizarVenda(bruta);
    if (erro) erros.push({ item: i + 1, erro }); else vendas.push(venda);
  });
  return { vendas, erros: erros.slice(0, 50) };
}

/* ---------- O que o PDV chama ---------- */

export async function rotasPdv(app) {
  app.decorateRequest('integracao', null);
  // Sem o "vigia" de IP: um PDV com token velho bloquearia a loja inteira. O token tem 256 bits.
  app.addHook('onRequest', async (request) => {
    const token = /^Bearer\s+(kpdv_[0-9a-f]{64})$/i.exec(request.headers.authorization ?? '')?.[1];
    const { rows: [integracao] } = token ? await app.pool.query(
      `select i.id, i.user_id, i.nome, i.loja_id from integracoes_pdv i
         join usuarios u on u.id = i.user_id and u.tipo = 'empresa' where i.token_hash = $1`, [hashDe(token)]) : { rows: [] };
    if (!integracao) throw erroHttp(401, 'Token do PDV ausente ou inválido.', 'token_invalido');
    request.integracao = integracao;
  });

  const config = { rateLimit: { max: 600, timeWindow: '1 minute' } };

  app.get('/pdv/situacao', { config }, async request => ({ ok: true, integracao: request.integracao.nome }));

  app.post('/pdv/vendas', { config }, async (request) => {
    const { body, integracao } = request;
    const lista = Array.isArray(body) ? body : Array.isArray(body?.vendas) ? body.vendas : Array.isArray(body?.sales) ? body.sales : [body];
    if (!lista.length || lista.length > MAX_LOTE) throw erroHttp(400, `Mande de 1 a ${MAX_LOTE} vendas por vez.`, 'dados_invalidos');
    const { vendas, erros } = normalizarLote(lista);
    // Sem número, reenviar a venda duplicaria: aqui ele é obrigatório.
    const comCodigo = vendas.filter(v => v.codigo);
    if (comCodigo.length < vendas.length) erros.push({ item: null, erro: `${vendas.length - comCodigo.length} sem o código da venda.` });
    if (!comCodigo.length) throw erroHttp(400, `Nenhuma venda válida. ${erros[0]?.erro ?? ''}`.trim(), 'vendas_invalidas');
    const r = await emTransacao(app.pool, cliente =>
      gravarVendas(cliente, integracao.user_id, comCodigo, { integracao: integracao.id, lojaPadrao: integracao.loja_id }));
    await app.pool.query('update integracoes_pdv set ultimo_uso = now() where id = $1', [integracao.id]);
    return { recebidas: comCodigo.length, novas: r.novas, atualizadas: r.atualizadas, avisos: r.avisos, erros };
  });
}

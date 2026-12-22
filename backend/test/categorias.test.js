import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { gerarCodigo, rotasCategorias } from '../src/rotas/categorias.js';

/* Testes da rota /api/categorias com um banco falso: o pool registra cada SQL
   e responde pelo começo do texto. Rode com: cd api && node --test test/ */

test('gerarCodigo', () => {
  assert.equal(gerarCodigo('Pet', new Set()), 'c-pet');
  assert.equal(gerarCodigo('Alimentação Fora', new Set()), 'c-alimentacao-fora');
  assert.equal(gerarCodigo('Pet', new Set(['c-pet'])), 'c-pet-2');
  assert.equal(gerarCodigo('Pet', new Set(['c-pet', 'c-pet-2'])), 'c-pet-3');
  assert.equal(gerarCodigo('🐶  ', new Set()), 'c-categoria');
  const longo = gerarCodigo('a'.repeat(80), new Set());
  assert.match(longo, /^[a-z0-9_-]{1,40}$/);
});

/** App só com a rota de categorias; `responder(sql)` devolve { rows, rowCount }. */
async function montarApp(responder) {
  const consultas = [];
  const query = async (sql, params = []) => {
    const texto = sql.replace(/\s+/g, ' ').trim();
    consultas.push(texto);
    return { rows: [], rowCount: 0, ...(responder(texto, params) ?? {}) };
  };
  const app = Fastify({ logger: false });
  app.decorate('pool', { query, connect: async () => ({ query, release() {} }) });
  app.decorate('autenticar', async request => { request.user = { sub: 'u' }; });
  // Igual ao app de verdade: erro vira { erro, codigo }.
  app.setErrorHandler((erro, request, reply) => {
    reply.code(erro.statusCode || 500).send({ erro: erro.message, codigo: erro.codigo || (erro.validation ? 'dados_invalidos' : 'erro') });
  });
  await app.register(async api => { await api.register(rotasCategorias); }, { prefix: '/api/v1' });
  return { app, consultas };
}

test('apagar move os lançamentos, tira o limite e apaga, numa transação', async () => {
  const { app, consultas } = await montarApp(sql => {
    if (sql.startsWith('select')) return { rows: [{ propria: true }], rowCount: 1 };
    if (sql.startsWith('update transacoes')) return { rowCount: 3 };
    return null;
  });
  const r = await app.inject({ method: 'DELETE', url: '/api/v1/categorias/saida/c-pet?mover_para=outros' });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json(), { movidos: 3 });
  const ordem = ['begin', 'update transacoes', 'delete from limites', 'delete from categorias', 'commit']
    .map(trecho => consultas.findIndex(c => c.startsWith(trecho)));
  assert.ok(ordem.every(i => i >= 0), `faltou SQL: ${JSON.stringify(consultas)}`);
  assert.deepEqual([...ordem].sort((a, b) => a - b), ordem);
  // O código de criada é único nas duas listas: o update pega lançamentos dos dois tipos
  // (os do outro tipo ficam sem categoria), senão sobram órfãos apontando para a apagada.
  const update = consultas.find(c => c.startsWith('update transacoes'));
  assert.doesNotMatch(update, /where[^]*\btipo\s*=/);
  assert.match(update, /case when tipo/);
  await app.close();
});

test('a 41ª categoria criada é recusada', async () => {
  const quarenta = Array.from({ length: 40 }, (_, i) => ({ codigo: `c-x${i}` }));
  const { app } = await montarApp(sql => (sql.startsWith('select codigo from categorias') ? { rows: quarenta } : null));
  const r = await app.inject({ method: 'POST', url: '/api/v1/categorias', payload: { tipo: 'saida', rotulo: 'Pet', cor: '#7a5ce6', icone: 'pata' } });
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().codigo, 'limite_categorias');
  await app.close();
});

test('PATCH: criada que não existe dá 404 e esconder "Outros" dá 400', async () => {
  const { app } = await montarApp(() => null);
  const sumiu = await app.inject({ method: 'PATCH', url: '/api/v1/categorias/saida/c-sumiu', payload: { rotulo: 'X' } });
  assert.equal(sumiu.statusCode, 404);
  assert.equal(sumiu.json().codigo, 'categoria_inexistente');
  const outros = await app.inject({ method: 'PATCH', url: '/api/v1/categorias/saida/outros', payload: { escondida: true } });
  assert.equal(outros.statusCode, 400);
  await app.close();
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';

/* Rotas de tarefas (quadros, colunas, cartões) no app de verdade, com banco falso.
   Rode com: cd api && node --test "test/*.test.js" */

const ID = '00000000-0000-0000-0000-0000000000aa';

function poolFalso({ contagem = 0, erroUpdate = null, semPai = false } = {}) {
  const sql = [];
  const query = async (texto, p = []) => {
    const s = texto.replace(/\s+/g, ' ').trim();
    sql.push([s, p]);
    if (/^select id from (quadros|colunas) where id = \$1 and user_id = \$2 for update$/.test(s)) return { rows: semPai ? [] : [{ id: p[0] }] };
    if (s.startsWith('select count(*)')) return { rows: [{ total: contagem }] };
    if (s.startsWith('select coalesce(max(ordem)')) return { rows: [{ proxima: 1 }] };
    if (s.startsWith('insert into quadros')) return { rows: [{ id: 'q1', user_id: 'u', nome: p[1], ordem: 1 }] };
    if (s.startsWith('insert into colunas')) return { rows: [1, 2, 3].map(n => ({ id: `c${n}`, user_id: 'u', ordem: n })) };
    if (s.startsWith('update cartoes') && erroUpdate) throw erroUpdate;
    return { rows: [{ id: 'x', user_id: 'u' }], rowCount: 1 };
  };
  return { sql, pool: { query, connect: async () => ({ query, release() {} }) } };
}

async function montar(opcoes) {
  const { sql, pool } = poolFalso(opcoes);
  const config = { segredoJwt: 'x'.repeat(40), duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0 };
  const app = await construirApp({ config, pool, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const cookies = { [COOKIE_SESSAO]: app.jwt.sign({ sub: 'u' }) };
  const pedir = (method, url, payload) => app.inject({ method, url, payload, cookies });
  return { app, sql, pedir };
}

test('novo quadro já vem com as 3 colunas, numa transação', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', '/api/v1/quadros', { nome: 'Trabalho' });
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().colunas.length, 3);
  const textos = sql.map(([s]) => s);
  const pos = trecho => textos.findIndex(s => s.startsWith(trecho));
  assert.ok(pos('begin') < pos('insert into quadros') && pos('insert into quadros') < pos('insert into colunas') && pos('insert into colunas') < pos('commit'));
  const [, params] = sql.find(([s]) => s.startsWith('insert into colunas'));
  for (const nome of ['A fazer', 'Fazendo', 'Feito']) assert.ok(params.includes(nome));
  await app.close();
});

test('o 31º quadro é recusado', async () => {
  const { app, pedir } = await montar({ contagem: 30 });
  const r = await pedir('POST', '/api/v1/quadros', { nome: 'Mais um' });
  assert.equal(r.statusCode, 400);
  assert.equal(r.json().codigo, 'limite_quadros');
  await app.close();
});

test('mover cartão para coluna de outra conta é recusado (chave estrangeira)', async () => {
  const { app, pedir } = await montar({ erroUpdate: Object.assign(new Error('fk'), { code: '23503' }) });
  const r = await pedir('PATCH', `/api/v1/cartoes/${ID}`, { coluna_id: '00000000-0000-0000-0000-0000000000bb', ordem: 1.5 });
  assert.equal(r.statusCode, 404);
  await app.close();
});

test('toda escrita leva a conta da sessão', async () => {
  const { app, sql, pedir } = await montar();
  await pedir('POST', '/api/v1/colunas', { quadro_id: ID, nome: 'Revisar', ordem: 4 });
  await pedir('POST', '/api/v1/cartoes', { coluna_id: ID, titulo: 'Renovar CNH', ordem: 1, prazo: '2027-01-15', etiqueta: '#7a5ce6' });
  await pedir('PATCH', `/api/v1/colunas/${ID}`, { nome: 'Feito!' });
  await pedir('DELETE', `/api/v1/quadros/${ID}`);
  const escritas = sql.filter(([s]) => /^(insert|update|delete)/.test(s));
  assert.ok(escritas.length >= 4);
  for (const [s, p] of escritas) assert.ok(p.includes('u'), s);
  await app.close();
});

test('renumerar os cartões de uma coluna: um comando só, no servidor, só da conta', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', `/api/v1/colunas/${ID}/cartoes/renumeracao`);
  assert.equal(r.statusCode, 204);
  const updates = sql.filter(([s]) => s.startsWith('update cartoes'));
  assert.equal(updates.length, 1);
  assert.match(updates[0][0], /row_number\(\) over \(order by ordem, criado_em, id\)/);
  assert.deepEqual(updates[0][1], [ID, 'u']);
  const textos = sql.map(([s]) => s);
  assert.ok(textos.findIndex(s => s.endsWith('for update')) < textos.findIndex(s => s.startsWith('update cartoes')));
  await app.close();
});

test('renumerar colunas de um quadro de outra conta: 404, sem mexer em nada', async () => {
  const { app, sql, pedir } = await montar({ semPai: true });
  const r = await pedir('POST', `/api/v1/quadros/${ID}/colunas/renumeracao`);
  assert.equal(r.statusCode, 404);
  assert.ok(!sql.some(([s]) => s.startsWith('update')));
  await app.close();
});

test('arrastar cartão para coluna cheia (500) é recusado; a contagem trava a coluna de destino', async () => {
  const { app, sql, pedir } = await montar({ contagem: 500 });
  const r = await pedir('PATCH', `/api/v1/cartoes/${ID}`, { coluna_id: '00000000-0000-0000-0000-0000000000bb', ordem: 2 });
  assert.equal(r.statusCode, 400);
  assert.equal(r.json().codigo, 'limite_cartoes');
  assert.ok(!sql.some(([s]) => s.startsWith('update')));
  const textos = sql.map(([s]) => s);
  assert.ok(textos.findIndex(s => s.endsWith('for update')) < textos.findIndex(s => s.startsWith('select count(*)')));
  await app.close();
});

test('cartão novo sem ordem: o servidor põe no fim, com a coluna travada', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', '/api/v1/cartoes', { coluna_id: ID, titulo: 'Ligar para o contador' });
  assert.equal(r.statusCode, 201);
  const textos = sql.map(([s]) => s);
  const trava = textos.findIndex(s => s === 'select id from colunas where id = $1 and user_id = $2 for update');
  assert.ok(trava >= 0 && trava < textos.findIndex(s => s.startsWith('select coalesce(max(ordem)')));
  assert.ok(textos.findIndex(s => s.startsWith('select coalesce(max(ordem)')) < textos.findIndex(s => s.startsWith('insert into cartoes')));
  await app.close();
});

test('coluna ou cartão num pai que não é da conta: 404 sem inserir', async () => {
  const { app, sql, pedir } = await montar({ semPai: true });
  assert.equal((await pedir('POST', '/api/v1/colunas', { quadro_id: ID, nome: 'Revisar' })).statusCode, 404);
  assert.equal((await pedir('POST', '/api/v1/cartoes', { coluna_id: ID, titulo: 'X' })).statusCode, 404);
  assert.ok(!sql.some(([s]) => s.startsWith('insert')));
  await app.close();
});

test('PATCH de coluna não troca de quadro (o campo é descartado pelo esquema)', async () => {
  const { app, sql, pedir } = await montar();
  const outro = '00000000-0000-0000-0000-0000000000bb';
  await pedir('PATCH', `/api/v1/colunas/${ID}`, { quadro_id: outro, nome: 'Feito' });
  const [s, p] = sql.find(([t]) => t.startsWith('update colunas'));
  assert.doesNotMatch(s, /quadro_id/);
  assert.ok(!p.includes(outro));
  await app.close();
});

test('cartão com etiqueta inválida ou título vazio é recusado', async () => {
  const { app, pedir } = await montar();
  assert.equal((await pedir('POST', '/api/v1/cartoes', { coluna_id: ID, titulo: '  ', ordem: 1 })).statusCode, 400);
  assert.equal((await pedir('POST', '/api/v1/cartoes', { coluna_id: ID, titulo: 'X', ordem: 1, etiqueta: 'azul' })).statusCode, 400);
  await app.close();
});

test('quadro inicial (primeira visita) não é criado em dobro com duas abas', async () => {
  const { app, sql, pedir } = await montar({ contagem: 1 });
  const r = await pedir('POST', '/api/v1/quadros', { nome: 'Minhas tarefas', inicial: true });
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().codigo, 'quadro_existente');
  assert.ok(!sql.some(([s]) => s.startsWith('insert into quadros')));
  await app.close();
});

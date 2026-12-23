import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { COOKIE_TESTE, sessoesFalsas } from './apoio.js';

/* Áreas do menu por conta (PUT /conta/menu) e o que a sessão devolve. */

async function montar({ ocultas = null } = {}) {
  const sql = [];
  let guardadas = ocultas;
  const query = async (texto, valores = []) => {
    sql.push({ texto, valores });
    if (texto.startsWith('update usuarios set areas_ocultas')) { guardadas = valores[0]; return { rowCount: 1 }; }
    if (texto.includes('from usuarios')) {
      return { rows: [{ id: 'u', email: 'a@b.dev', nome: 'A', username: null, tipo: 'pessoal', ia: false, areas_ocultas: guardadas }] };
    }
    return { rows: [{ total: 0 }] };   // uso da IA no mês
  };
  const config = { duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0 };
  const app = await construirApp({ config, sessoes: sessoesFalsas(), pool: { query, connect: async () => ({ query, release() {} }) }, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const cookies = { [COOKIE_SESSAO]: COOKIE_TESTE };
  const pedir = (method, url, payload) => app.inject({ method, url: `/api/v1${url}`, payload, cookies });
  return { app, sql, pedir };
}

test('menu: sessão diz null enquanto a pessoa não escolheu', async () => {
  const { app, pedir } = await montar();
  assert.equal((await pedir('GET', '/sessao')).json().usuario.areas_ocultas, null);
  await app.close();
});

test('menu: PUT grava as desligadas na ordem do menu e devolve a conta', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('PUT', '/conta/menu', { ocultas: ['estudos', 'projecoes'] });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(sql.find(s => s.texto.startsWith('update usuarios')).valores, [['projecoes', 'estudos'], 'u']);
  assert.deepEqual(r.json().usuario.areas_ocultas, ['projecoes', 'estudos']);
  // Lista vazia = tudo ligado (e a escolha fica marcada como feita).
  assert.deepEqual((await pedir('PUT', '/conta/menu', { ocultas: [] })).json().usuario.areas_ocultas, []);
  await app.close();
});

test('menu: recusa área inventada, Visão geral, repetida e corpo sem lista', async () => {
  const { app, pedir } = await montar();
  for (const corpo of [{ ocultas: ['cassino'] }, { ocultas: ['visao-geral'] }, { ocultas: ['treinos', 'treinos'] }, {}]) {
    assert.equal((await pedir('PUT', '/conta/menu', corpo)).statusCode, 400, JSON.stringify(corpo));
  }
  assert.equal((await app.inject({ method: 'PUT', url: '/api/v1/conta/menu', payload: { ocultas: [] } })).statusCode, 401);
  await app.close();
});

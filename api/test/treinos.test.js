import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';

/* Rotas de treinos com um banco falso: registra cada SQL e devolve a linha. */

const ID = '00000000-0000-4000-8000-000000000001';

async function montar({ contagem = 0, existe = true, repetido = false, preferencias = null } = {}) {
  const sql = [];
  const query = async (texto, valores = []) => {
    sql.push({ texto, valores });
    if (texto.startsWith('select count(*)')) return { rows: [{ n: contagem }] };
    if (texto.startsWith('insert into exercicios') && repetido) throw Object.assign(new Error('dup'), { code: '23505' });
    if (texto.includes('from preferencias_treino')) return { rows: preferencias ? [preferencias] : [] };
    if (texto.startsWith('insert into preferencias_treino')) {
      const [, meta_min, meta_series, meta_km, descanso_s] = valores;
      return { rows: [{ meta_min, meta_series, meta_km, descanso_s }] };
    }
    if (texto.startsWith('insert into') || texto.startsWith('update')) return { rows: existe ? [{ id: ID, user_id: 'u', valores }] : [] };
    if (texto.startsWith('delete')) return { rowCount: existe ? 1 : 0 };
    return { rows: [] };
  };
  const config = { segredoJwt: 'x'.repeat(40), duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0 };
  const app = await construirApp({ config, pool: { query, connect: async () => ({ query, release() {} }) }, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const cookies = { [COOKIE_SESSAO]: app.jwt.sign({ sub: 'u' }) };
  const pedir = (method, url, payload) => app.inject({ method, url: `/api/v1${url}`, payload, cookies });
  return { app, sql, pedir };
}

const FICHA = {
  nome: '  Treino   A ', dias: [1, 3, 5],
  itens: [{ exercicio: 'supino-reto-barra', nome: 'Supino reto com barra', grupo: 'peito', series: 4, reps: '8-12', carga: 40, descanso_s: 90 }],
};

test('fichas: cria com nome limpo, dias como lista e itens como JSON', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', '/fichas', FICHA);
  assert.equal(r.statusCode, 201);
  const ins = sql.find(s => s.texto.startsWith('insert into fichas'));
  assert.match(ins.texto, /\(user_id, nome, dias, itens\)/);
  assert.deepEqual(ins.valores, ['u', 'Treino A', [1, 3, 5], JSON.stringify(FICHA.itens)]);
  assert.ok(!('user_id' in r.json()));
  await app.close();
});

test('fichas: recusa dia 8, dia repetido, item sem séries e limite cheio', async () => {
  const { app, pedir } = await montar();
  assert.equal((await pedir('POST', '/fichas', { ...FICHA, dias: [8] })).statusCode, 400);
  assert.equal((await pedir('POST', '/fichas', { ...FICHA, dias: [1, 1] })).statusCode, 400);
  assert.equal((await pedir('POST', '/fichas', { ...FICHA, itens: [{ exercicio: 'x', nome: 'X' }] })).statusCode, 400);
  await app.close();
  const cheio = await montar({ contagem: 30 });
  const r = await cheio.pedir('POST', '/fichas', FICHA);
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().codigo, 'fichas_demais');
  await cheio.app.close();
});

test('fichas: alterar ou apagar a de outra conta (ou que sumiu) dá 404', async () => {
  const { app, pedir } = await montar({ existe: false });
  assert.equal((await pedir('PATCH', `/fichas/${ID}`, { nome: 'B' })).statusCode, 404);
  assert.equal((await pedir('DELETE', `/fichas/${ID}`)).statusCode, 404);
  await app.close();
});

test('treinos: musculação guarda as séries; corrida não aceita séries', async () => {
  const { app, sql, pedir } = await montar();
  const series = [{ exercicio: 'supino-reto-barra', nome: 'Supino', grupo: 'peito', carga: 40, reps: 10, feita: true }];
  const r = await pedir('POST', '/treinos', { tipo: 'forca', nome: 'Treino A', data: '2026-12-21', duracao_min: 55, ficha_id: ID, series });
  assert.equal(r.statusCode, 201);
  const ins = sql.find(s => s.texto.startsWith('insert into treinos'));
  assert.ok(ins.valores.includes(JSON.stringify(series)));

  const corrida = await pedir('POST', '/treinos', { tipo: 'corrida', nome: 'Corrida', data: '2026-12-21', duracao_min: 30, distancia_km: 5, esforco: 7, series });
  assert.equal(corrida.json().codigo, 'series_fora_de_lugar');
  const semSeries = await pedir('POST', '/treinos', { tipo: 'corrida', nome: 'Corrida', data: '2026-12-21', duracao_min: 30, distancia_km: 5.2, esforco: 7 });
  assert.equal(semSeries.statusCode, 201);
  await app.close();
});

test('treinos: recusa tempo zero, esforço 11, data inválida e tipo desconhecido', async () => {
  const { app, pedir } = await montar();
  const base = { tipo: 'corrida', nome: 'C', data: '2026-12-21', duracao_min: 30 };
  for (const ruim of [{ duracao_min: 0 }, { esforco: 11 }, { data: '21/12/2026' }, { tipo: 'yoga' }]) {
    assert.equal((await pedir('POST', '/treinos', { ...base, ...ruim })).statusCode, 400, JSON.stringify(ruim));
  }
  await app.close();
});

test('treinos: lista do último ano por padrão, ou desde a data pedida', async () => {
  const { app, sql, pedir } = await montar();
  await pedir('GET', '/treinos');
  assert.deepEqual(sql.at(-1).valores, ['u', null]);
  await pedir('GET', '/treinos?desde=2026-01-01');
  assert.deepEqual(sql.at(-1).valores, ['u', '2026-01-01']);
  assert.equal((await pedir('GET', '/treinos?desde=ontem')).statusCode, 400);
  await app.close();
});

test('exercícios: nome repetido dá 409; grupo inventado dá 400', async () => {
  const { app, pedir } = await montar({ repetido: true });
  const r = await pedir('POST', '/exercicios', { nome: 'Remada cavalinho', grupo: 'costas', equipamento: 'maquina' });
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().codigo, 'exercicio_repetido');
  assert.equal((await pedir('POST', '/exercicios', { nome: 'X', grupo: 'orelha' })).statusCode, 400);
  await app.close();
});

test('preferências: sem nada salvo vêm as padrão; PUT grava todas', async () => {
  const { app, pedir } = await montar();
  assert.deepEqual((await pedir('GET', '/preferencias/treinos')).json(), { meta_min: 30, meta_series: 12, meta_km: 3, descanso_s: 90 });
  const r = await pedir('PUT', '/preferencias/treinos', { meta_min: 45, meta_series: 16, meta_km: 5, descanso_s: 120 });
  assert.deepEqual(r.json(), { meta_min: 45, meta_series: 16, meta_km: 5, descanso_s: 120 });
  assert.equal((await pedir('PUT', '/preferencias/treinos', { meta_min: 45 })).statusCode, 400);
  await app.close();
});

test('treinos: tudo pede sessão', async () => {
  const { app } = await montar();
  for (const [method, url] of [['GET', '/fichas'], ['POST', '/treinos'], ['GET', '/exercicios'], ['PUT', '/preferencias/treinos']]) {
    assert.equal((await app.inject({ method, url: `/api/v1${url}` })).statusCode, 401, url);
  }
  await app.close();
});

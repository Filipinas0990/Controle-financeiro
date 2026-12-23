import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { COOKIE_TESTE, sessoesFalsas } from './apoio.js';
import { PREFERENCIAS_TREINO_PADRAO } from '../src/compartilhado/treinos.js';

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
  const config = { duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0 };
  const app = await construirApp({ config, sessoes: sessoesFalsas(), pool: { query, connect: async () => ({ query, release() {} }) }, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const cookies = { [COOKIE_SESSAO]: COOKIE_TESTE };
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
  assert.equal(r.json().codigo, 'limite_fichas');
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
  for (const ruim of [{ duracao_min: 0 }, { esforco: 11 }, { data: '21/12/2026' }, { tipo: 'yoga' }, { tipo: 'corrida', modalidade: 'ioga' }]) {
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

test('preferências: sem nada salvo vêm as padrão; PUT exige as metas; PATCH grava só o que veio', async () => {
  const { app, sql, pedir } = await montar();
  assert.deepEqual((await pedir('GET', '/preferencias/treinos')).json(), PREFERENCIAS_TREINO_PADRAO);
  const r = await pedir('PUT', '/preferencias/treinos', { meta_min: 45, meta_series: 16, meta_km: 5, descanso_s: 120 });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(sql.at(-1).valores, ['u', 45, 16, 5, 120]);
  assert.equal((await pedir('PUT', '/preferencias/treinos', { meta_min: 45 })).statusCode, 400);

  const p = await pedir('PATCH', '/preferencias/treinos', { nivel: 'iniciante', poupar: ['lombar'], som: false });
  assert.equal(p.statusCode, 200);
  const ins = sql.at(-1);
  assert.match(ins.texto, /\(user_id, nivel, som, poupar\)/);
  assert.match(ins.texto, /do update set nivel = excluded\.nivel, som = excluded\.som, poupar = excluded\.poupar/);
  assert.deepEqual(ins.valores, ['u', 'iniciante', false, ['lombar']]);
  for (const ruim of [{}, { nivel: 'mestre' }, { poupar: ['orelha'] }, { saude_autorizada_em: '2026-01-01' }, { equipamentos: ['barra', 'barra'] }]) {
    assert.equal((await pedir('PATCH', '/preferencias/treinos', ruim)).statusCode, 400, JSON.stringify(ruim));
  }
  await app.close();
});

test('treinos: modalidade, piscina e percurso só no tipo certo', async () => {
  const { app, sql, pedir } = await montar();
  const base = { nome: 'X', data: '2026-12-21', duracao_min: 30 };
  const natacao = await pedir('POST', '/treinos', { ...base, tipo: 'natacao', modalidade: 'piscina', piscina_m: 25, distancia_km: 1.2, parciais: [{ metros: 400, segundos: 480 }] });
  assert.equal(natacao.statusCode, 201);
  assert.ok(sql.at(-1).valores.includes(JSON.stringify([{ metros: 400, segundos: 480 }])));

  const linha = [[-23.55052, -46.63331], [-23.55101, -46.63402]];
  assert.equal((await pedir('POST', '/treinos', { ...base, tipo: 'corrida', percurso: { linha } })).statusCode, 201);
  assert.ok(sql.at(-1).valores.includes(JSON.stringify({ linha })));

  for (const [ruim, codigo] of [
    [{ tipo: 'corrida', piscina_m: 25 }, 'natacao_fora_de_lugar'],
    [{ tipo: 'forca', percurso: { linha } }, 'percurso_fora_de_lugar'],
    [{ tipo: 'corrida', modalidade: 'yoga' }, 'modalidade_fora_de_lugar'],
  ]) {
    assert.equal((await pedir('POST', '/treinos', { ...base, ...ruim })).json().codigo, codigo);
  }
  assert.equal((await pedir('POST', '/treinos', { ...base, tipo: 'funcional', modalidade: 'yoga' })).statusCode, 201);
  assert.equal((await pedir('POST', '/treinos', { ...base, tipo: 'corrida', percurso: { linha: [[1, 2]] } })).statusCode, 400);
  await app.close();
});

test('treinos: série com tipo, tempo ou distância; aquecimento é aceito', async () => {
  const { app, pedir } = await montar();
  const series = [
    { exercicio: 'prancha', nome: 'Prancha', tipo: 'normal', tempo_s: 60, feita: true },
    { exercicio: 'supino-reto-barra', nome: 'Supino', tipo: 'aquecimento', carga: 20, reps: 12, feita: true },
  ];
  assert.equal((await pedir('POST', '/treinos', { tipo: 'forca', nome: 'A', data: '2026-12-21', duracao_min: 40, series })).statusCode, 201);
  const ruim = [{ exercicio: 'x', nome: 'X', tipo: 'gigante', reps: 10 }];
  assert.equal((await pedir('POST', '/treinos', { tipo: 'forca', nome: 'A', data: '2026-12-21', duracao_min: 40, series: ruim })).statusCode, 400);
  await app.close();
});

test('exercícios próprios: auxiliares e como medir', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', '/exercicios', { nome: 'Prancha lateral', grupo: 'abdomen', equipamento: 'peso-corporal', auxiliares: ['ombros'], medicao: 'tempo' });
  assert.equal(r.statusCode, 201);
  assert.match(sql.at(-1).texto, /\(user_id, nome, grupo, equipamento, auxiliares, medicao\)/);
  assert.deepEqual(sql.at(-1).valores, ['u', 'Prancha lateral', 'abdomen', 'peso-corporal', ['ombros'], 'tempo']);
  assert.equal((await pedir('POST', '/exercicios', { nome: 'X', grupo: 'abdomen', medicao: 'peso' })).statusCode, 400);
  await app.close();
});

test('plano: cria, move de dia, tira do calendário e apaga', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', '/treinos-planejados', { data: '2026-12-23', tipo: 'corrida', nome: ' Corrida  leve ', distancia_km: 5 });
  assert.equal(r.statusCode, 201);
  assert.deepEqual(sql.at(-1).valores, ['u', '2026-12-23', 'corrida', 'Corrida leve', 5]);
  assert.equal((await pedir('PATCH', `/treinos-planejados/${ID}`, { data: null })).statusCode, 200);
  assert.match(sql.at(-1).texto, /^update treinos_planejados set data = \$1 where id = \$2 and user_id = \$3/);
  assert.equal((await pedir('PATCH', `/treinos-planejados/${ID}`, { estado: 'feito' })).statusCode, 400);
  assert.equal((await pedir('POST', '/treinos-planejados', { tipo: 'descanso', nome: 'Descanso', distancia_km: 3 })).json().codigo, 'descanso_com_treino');
  assert.equal((await pedir('DELETE', `/treinos-planejados/${ID}`)).statusCode, 204);
  await app.close();

  const sumiu = await montar({ existe: false });
  assert.equal((await sumiu.pedir('PATCH', `/treinos-planejados/${ID}`, { data: '2026-12-24' })).json().codigo, 'planejado_inexistente');
  await sumiu.app.close();
  const cheio = await montar({ contagem: 1500 });
  assert.equal((await cheio.pedir('POST', '/treinos-planejados', { tipo: 'forca', nome: 'A' })).json().codigo, 'limite_planejados');
  await cheio.app.close();
});

test('programas: programa e sessões entram juntos, numa transação', async () => {
  const { app, sql, pedir } = await montar();
  const corpo = {
    nome: 'Base de corrida', modalidade: 'corrida', inicio: '2026-12-21', semanas: 2, dias: [2, 4],
    sessoes: [
      { data: '2026-12-22', tipo: 'corrida', nome: 'Leve', distancia_km: 4 },
      { data: '2026-12-24', tipo: 'corrida', nome: 'Intervalado', duracao_min: 35 },
    ],
  };
  const r = await pedir('POST', '/programas', corpo);
  assert.equal(r.statusCode, 201);
  const textos = sql.map(s => s.texto);
  assert.ok(textos.includes('begin') && textos.includes('commit'));
  const sessoes = sql.find(s => s.texto.startsWith('insert into treinos_planejados'));
  assert.match(sessoes.texto, /\(user_id, programa_id, data, tipo, nome, distancia_km, duracao_min\)/);
  assert.match(sessoes.texto, /values \(\$1, \$2, \$3, \$4, \$5, \$6, default\), \(\$7, \$8, \$9, \$10, \$11, default, \$12\)/);
  assert.equal((await pedir('POST', '/programas', { ...corpo, sessoes: [] })).statusCode, 400);
  assert.equal((await pedir('POST', '/programas', { ...corpo, semanas: 30 })).statusCode, 400);
  await app.close();
});

test('check-in: sem autorização não salva; com "autorizo" guarda a autorização e o dia', async () => {
  const hoje = new Date().toISOString().slice(0, 10);
  const sem = await montar();
  const r = await sem.pedir('PUT', `/checkins-treino/${hoje}`, { sono: 4, energia: 3 });
  assert.equal(r.statusCode, 400);
  assert.equal(r.json().codigo, 'autorizacao_necessaria');
  assert.ok(!sem.sql.some(s => s.texto.startsWith('insert into checkins_treino')));

  const ok = await sem.pedir('PUT', `/checkins-treino/${hoje}`, { sono: 4, energia: 3, dores: ['lombar'], autorizo: true });
  assert.equal(ok.statusCode, 200);
  assert.ok(sem.sql.some(s => /insert into preferencias_treino \(user_id, saude_autorizada_em\)/.test(s.texto)));
  const ins = sem.sql.find(s => s.texto.startsWith('insert into checkins_treino'));
  assert.deepEqual(ins.valores, ['u', hoje, 4, 3, null, ['lombar']]);
  assert.equal((await sem.pedir('PUT', `/checkins-treino/${hoje}`, { autorizo: true })).json().codigo, 'checkin_vazio');
  assert.equal((await sem.pedir('PUT', '/checkins-treino/2020-01-01', { sono: 3, autorizo: true })).json().codigo, 'data_fora_de_hoje');
  assert.equal((await sem.pedir('PUT', `/checkins-treino/${hoje}`, { sono: 6, autorizo: true })).statusCode, 400);
  await sem.app.close();

  const autorizado = await montar({ preferencias: { saude_autorizada_em: '2026-12-01T10:00:00Z' } });
  assert.equal((await autorizado.pedir('PUT', `/checkins-treino/${hoje}`, { estresse: 2 })).statusCode, 200);
  await autorizado.app.close();
});

test('check-in: apagar todos tira a autorização junto', async () => {
  const { app, sql, pedir } = await montar();
  assert.equal((await pedir('DELETE', '/checkins-treino')).statusCode, 204);
  assert.ok(sql.some(s => s.texto.startsWith('delete from checkins_treino')));
  assert.ok(sql.some(s => s.texto.startsWith('update preferencias_treino set saude_autorizada_em = null')));
  await app.close();
});

test('apagar tudo de Treinos pede confirmação e apaga numa transação', async () => {
  const { app, sql, pedir } = await montar();
  assert.equal((await pedir('DELETE', '/modulos/treinos')).statusCode, 400);
  assert.equal((await pedir('DELETE', '/modulos/treinos?confirmar=sim')).statusCode, 400);
  assert.ok(!sql.some(s => s.texto.startsWith('delete')));
  assert.equal((await pedir('DELETE', '/modulos/treinos?confirmar=excluir-tudo')).statusCode, 204);
  const apagadas = sql.filter(s => s.texto.startsWith('delete from')).map(s => s.texto.split(' ')[2]);
  assert.deepEqual(apagadas, ['treinos_planejados', 'programas', 'treinos', 'fichas', 'exercicios', 'checkins_treino', 'preferencias_treino']);
  assert.ok(sql.some(s => s.texto === 'commit'));
  await app.close();
});

test('treinos: tudo pede sessão', async () => {
  const { app } = await montar();
  for (const [method, url] of [['GET', '/fichas'], ['POST', '/treinos'], ['GET', '/exercicios'], ['PUT', '/preferencias/treinos'],
    ['GET', '/treinos-planejados'], ['POST', '/programas'], ['PUT', '/checkins-treino/2026-12-21'], ['DELETE', '/modulos/treinos']]) {
    assert.equal((await app.inject({ method, url: `/api/v1${url}` })).statusCode, 401, url);
  }
  await app.close();
});

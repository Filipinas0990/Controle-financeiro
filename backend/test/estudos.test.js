import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { COOKIE_TESTE, sessoesFalsas } from './apoio.js';
import { agendarCartao, somarDiasIso } from '../src/compartilhado/estudos.js';

/* Rotas de estudos com um banco falso: registra cada SQL e devolve a linha. */

const ID = '00000000-0000-4000-8000-000000000001';
const hoje = () => new Date().toISOString().slice(0, 10);

async function montar({ contagem = 0, existe = true, repetido = false, cartao = { intervalo_dias: 3, facilidade: 2.5, repeticoes: 2 } } = {}) {
  const sql = [];
  const query = async (texto, valores = []) => {
    sql.push({ texto, valores });
    if (texto.startsWith('select count(*)')) return { rows: [{ n: contagem }] };
    if (texto.startsWith('insert into materias') && repetido) throw Object.assign(new Error('dup'), { code: '23505' });
    if (texto.includes('from preferencias_estudo')) return { rows: [] };
    if (texto.startsWith('insert into preferencias_estudo')) {
      const [, foco_min, pausa_min, meta_min, meta_cartoes] = valores;
      return { rows: [{ foco_min, pausa_min, meta_min, meta_cartoes }] };
    }
    if (texto.startsWith('select intervalo_dias')) return { rows: existe ? [cartao] : [] };
    if (texto.startsWith('select id from baralhos')) return { rows: existe ? [{ id: ID }] : [] };
    if (texto.startsWith('insert into cartoes_revisao')) {
      const n = (texto.match(/\(/g).length - 1) - 1;   // tuplas
      return { rows: Array.from({ length: Math.max(1, n) }, (_, i) => ({ id: `${i}`, user_id: 'u' })) };
    }
    if (texto.startsWith('insert into') || texto.startsWith('update') || texto.startsWith('with c as')) {
      return { rows: existe ? [{ id: ID, user_id: 'u', valores }] : [] };
    }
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

test('repetição espaçada: errei volta hoje; bom 1, 3, depois multiplica; fácil pula mais', () => {
  const novo = { intervalo_dias: 0, facilidade: 2.5, repeticoes: 0 };
  assert.deepEqual(agendarCartao(novo, 'errei'), { intervalo_dias: 0, facilidade: 2.3, repeticoes: 0 });
  const b1 = agendarCartao(novo, 'bom');
  assert.deepEqual(b1, { intervalo_dias: 1, facilidade: 2.5, repeticoes: 1 });
  const b2 = agendarCartao(b1, 'bom');
  assert.equal(b2.intervalo_dias, 3);
  const b3 = agendarCartao(b2, 'bom');
  assert.equal(b3.intervalo_dias, 8);   // 3 × 2,5 = 7,5 → 8
  assert.equal(agendarCartao(novo, 'facil').intervalo_dias, 4);
  assert.equal(agendarCartao(novo, 'dificil').intervalo_dias, 1);
  assert.ok(agendarCartao(b3, 'dificil').intervalo_dias < agendarCartao(b3, 'bom').intervalo_dias);
  assert.ok(agendarCartao(b3, 'bom').intervalo_dias < agendarCartao(b3, 'facil').intervalo_dias);
});

test('repetição espaçada: facilidade fica entre 1,3 e 3; intervalo não passa de um ano', () => {
  let c = { intervalo_dias: 0, facilidade: 2.5, repeticoes: 0 };
  for (let i = 0; i < 20; i++) c = agendarCartao(c, 'errei');
  assert.equal(c.facilidade, 1.3);
  c = { intervalo_dias: 300, facilidade: 3, repeticoes: 9 };
  const f = agendarCartao(c, 'facil');
  assert.equal(f.facilidade, 3);
  assert.equal(f.intervalo_dias, 365);
  assert.throws(() => agendarCartao(c, 'talvez'));
  assert.equal(somarDiasIso('2026-12-30', 3), '2027-01-02');
  assert.equal(somarDiasIso('2026-03-01', -1), '2026-02-28');
});

test('resposta: grava o próximo vencimento e soma no placar do dia', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', `/cartoes-revisao/${ID}/respostas`, { nota: 'bom', data: hoje() });
  assert.equal(r.statusCode, 201);
  const upd = sql.find(s => s.texto.startsWith('with c as'));
  // intervalo 3 × 2,5 → 8 dias
  assert.deepEqual(upd.valores, [ID, 'u', 8, 2.5, 3, somarDiasIso(hoje(), 8), hoje(), 1]);
  assert.match(upd.texto, /insert into revisoes_dia/);

  await pedir('POST', `/cartoes-revisao/${ID}/respostas`, { nota: 'errei', data: hoje() });
  assert.equal(sql.at(-1).valores.at(-1), 0);   // errar não conta acerto
  await app.close();
});

test('resposta: nota inventada, data longe de hoje e cartão de outra conta', async () => {
  const { app, pedir } = await montar();
  assert.equal((await pedir('POST', `/cartoes-revisao/${ID}/respostas`, { nota: 'talvez', data: hoje() })).statusCode, 400);
  const longe = await pedir('POST', `/cartoes-revisao/${ID}/respostas`, { nota: 'bom', data: somarDiasIso(hoje(), -3) });
  assert.equal(longe.json().codigo, 'data_fora_de_hoje');
  await app.close();
  const outra = await montar({ existe: false });
  const sumiu = await outra.pedir('POST', `/cartoes-revisao/${ID}/respostas`, { nota: 'bom', data: hoje() });
  assert.equal(sumiu.statusCode, 404);
  assert.equal(sumiu.json().codigo, 'cartao_inexistente');
  await outra.app.close();
});

test('cartões: cria vários de uma vez, já vencidos, com o texto limpo', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', `/baralhos/${ID}/cartoes`, { cartoes: [{ frente: ' Capital da França? ', verso: 'Paris' }, { frente: '2 + 2', verso: '4' }] });
  assert.equal(r.statusCode, 201);
  const ins = sql.find(s => s.texto.startsWith('insert into cartoes_revisao'));
  assert.match(ins.texto, /\(user_id, baralho_id, vence_em, frente, verso\)/);
  assert.deepEqual(ins.valores.slice(0, 5), ['u', ID, somarDiasIso(hoje(), -1), 'Capital da França?', 'Paris']);
  assert.equal(ins.valores.length, 10);

  const vazio = await pedir('POST', `/baralhos/${ID}/cartoes`, { cartoes: [{ frente: '   ', verso: 'x' }] });
  assert.equal(vazio.json().codigo, 'cartao_vazio');
  assert.equal((await pedir('POST', `/baralhos/${ID}/cartoes`, { cartoes: [] })).statusCode, 400);
  await app.close();

  const cheio = await montar({ contagem: 1999 });
  const r2 = await cheio.pedir('POST', `/baralhos/${ID}/cartoes`, { cartoes: [{ frente: 'a', verso: 'b' }, { frente: 'c', verso: 'd' }] });
  assert.equal(r2.json().codigo, 'limite_cartoes');
  await cheio.app.close();
});

test('404 no padrão <recurso>_inexistente (baralho, matéria, sessão)', async () => {
  const { app, pedir } = await montar({ existe: false });
  const r = await pedir('GET', `/baralhos/${ID}/cartoes`);
  assert.equal(r.statusCode, 404);
  assert.equal(r.json().codigo, 'baralho_inexistente');
  assert.equal((await pedir('DELETE', `/materias/${ID}`)).json().codigo, 'materia_inexistente');
  assert.equal((await pedir('PATCH', `/sessoes-estudo/${ID}`, { minutos: 10 })).json().codigo, 'sessao_inexistente');
  await app.close();
});

test('revisão do dia: usa a data do aparelho e o filtro de baralho', async () => {
  const { app, sql, pedir } = await montar();
  await pedir('GET', `/cartoes-revisao?hoje=${hoje()}&baralho_id=${ID}`);
  assert.deepEqual(sql.at(-1).valores, ['u', hoje(), ID, 200]);
  await pedir('GET', '/cartoes-revisao');
  assert.deepEqual(sql.at(-1).valores, ['u', null, null, 200]);
  assert.equal((await pedir('GET', '/cartoes-revisao?limite=9999')).statusCode, 400);
  await app.close();
});

test('matérias: nome limpo, cor da lista, nome repetido dá 409 e limite cheio', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', '/materias', { nome: '  Direito   Civil ', cor: 'violeta', meta_semana_min: 300 });
  assert.equal(r.statusCode, 201);
  assert.deepEqual(sql.find(s => s.texto.startsWith('insert into materias')).valores, ['u', 'Direito Civil', 'violeta', 300]);
  assert.equal((await pedir('POST', '/materias', { nome: 'X', cor: 'rosa-choque' })).statusCode, 400);
  await app.close();

  const rep = await montar({ repetido: true });
  assert.equal((await rep.pedir('POST', '/materias', { nome: 'Direito Civil' })).json().codigo, 'materia_repetida');
  await rep.app.close();
  const cheio = await montar({ contagem: 40 });
  assert.equal((await cheio.pedir('POST', '/materias', { nome: 'Mais uma' })).json().codigo, 'limite_materias');
  await cheio.app.close();
});

test('sessões: foco com matéria; recusa minuto zero e origem inventada', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('POST', '/sessoes-estudo', { materia_id: ID, origem: 'foco', data: '2026-12-21', minutos: 25, assunto: '  Contratos  ' });
  assert.equal(r.statusCode, 201);
  assert.deepEqual(sql.find(s => s.texto.startsWith('insert into sessoes_estudo')).valores, ['u', ID, 'foco', '2026-12-21', 25, 'Contratos']);
  assert.equal((await pedir('POST', '/sessoes-estudo', { data: '2026-12-21', minutos: 0 })).statusCode, 400);
  assert.equal((await pedir('POST', '/sessoes-estudo', { data: '2026-12-21', minutos: 10, origem: 'sonho' })).statusCode, 400);
  await app.close();
});

test('preferências: padrão sem nada salvo; PUT pede todas', async () => {
  const { app, pedir } = await montar();
  assert.deepEqual((await pedir('GET', '/preferencias/estudos')).json(), { foco_min: 25, pausa_min: 5, meta_min: 60, meta_cartoes: 20 });
  const r = await pedir('PUT', '/preferencias/estudos', { foco_min: 50, pausa_min: 10, meta_min: 120, meta_cartoes: 40 });
  assert.deepEqual(r.json(), { foco_min: 50, pausa_min: 10, meta_min: 120, meta_cartoes: 40 });
  assert.equal((await pedir('PUT', '/preferencias/estudos', { foco_min: 50 })).statusCode, 400);
  await app.close();
});

test('estudos: tudo pede sessão', async () => {
  const { app } = await montar();
  for (const [method, url] of [['GET', '/materias'], ['POST', '/sessoes-estudo'], ['GET', '/baralhos'], ['GET', '/cartoes-revisao'],
    ['POST', `/cartoes-revisao/${ID}/respostas`], ['GET', '/revisoes'], ['PUT', '/preferencias/estudos']]) {
    assert.equal((await app.inject({ method, url: `/api/v1${url}` })).statusCode, 401, url);
  }
  await app.close();
});

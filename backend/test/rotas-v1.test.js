import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { COOKIE_TESTE, sessoesFalsas } from './apoio.js';

/* O mapa das rotas /api/v1: cada rota renomeada existe no caminho novo
   (sem sessão: 401, nunca 404 ou 410), e a conclusão de compromisso por
   PUT/DELETE grava a data certa. */

const ID = '00000000-0000-4000-8000-000000000001';

async function montar() {
  const sql = [];
  const query = async (texto, valores = []) => {
    sql.push({ texto, valores });
    if (texto.startsWith('update compromissos')) return { rows: [{ id: valores[0], concluidas: valores[3] ? [valores[2]] : [] }] };
    return { rows: [] };
  };
  const config = { duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0, tokenCadastro: 'k'.repeat(64) };
  const app = await construirApp({ config, sessoes: sessoesFalsas(), pool: { query, connect: async () => ({ query, release() {} }) }, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  return { app, sql, cookies: { [COOKIE_SESSAO]: COOKIE_TESTE } };
}

const PROTEGIDAS = [
  ['GET', '/sessao'],
  ['POST', `/transacoes/${ID}/abatimentos`],
  ['PUT', `/compromissos/${ID}/conclusoes/2027-01-15`],
  ['DELETE', `/compromissos/${ID}/conclusoes/2027-01-15`],
  ['POST', `/assistente/propostas/${ID}/lancamentos`],
  ['DELETE', '/assistente/conversa'],
  ['POST', '/assistente/mensagens'],
  ['POST', '/conta/ia/verificacao'],
  ['POST', '/extratos/leitura'],
  ['POST', '/tarefas/renumeracao'],
  ['DELETE', '/tarefas/lixeira'],
  ['GET', `/tarefas/${ID}/atividades`], ['GET', `/tarefas/${ID}/comentarios`], ['GET', `/projetos/${ID}/atividades`],
  ['GET', '/conta'], ['GET', '/metas'], ['GET', '/meses'], ['GET', '/transacoes?mes_id=x'],
  ['GET', '/abatimentos?transacao_id=x'], ['GET', '/logs'], ['GET', '/limites'], ['GET', '/compromissos'],
  ['GET', '/categorias'], ['GET', '/listas-tarefas'], ['GET', '/tarefas'], ['GET', '/projetos'],
  ['GET', `/metas/${ID}/atividades`], ['GET', '/metas/andamento?de=2026-12-01&ate=2026-12-31'],
  ['POST', `/metas/${ID}/resultados`], ['PATCH', `/metas/${ID}/resultados/${ID}`], ['DELETE', `/metas/${ID}/marcos/${ID}`],
  ['GET', '/roda-da-vida'], ['PUT', '/roda-da-vida/2026-12-22'], ['GET', '/revisoes-metas'], ['PUT', '/revisoes-metas/semana/2026-12-14'],
  ['GET', '/preferencias/metas'], ['PATCH', '/preferencias/metas'],
  ['GET', '/marcos'], ['GET', '/iniciativas'], ['GET', '/relacoes-tarefas'], ['GET', '/visoes-tarefas'], ['GET', '/colunas-tarefas'], ['DELETE', `/colunas-tarefas/${ID}`], ['GET', '/telegram/vinculo'], ['GET', '/eventos'],
];

test('rotas v1: todas existem no caminho novo e pedem sessão', async () => {
  const { app } = await montar();
  for (const [method, url] of PROTEGIDAS) {
    const r = await app.inject({ method, url: `/api/v1${url}` });
    assert.equal(r.statusCode, 401, `${method} ${url} → ${r.statusCode}`);
  }
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/saude' })).statusCode, 200);
  await app.close();
});

test('rotas v1: os caminhos com verbo de antes respondem 410', async () => {
  const { app, cookies } = await montar();
  for (const [method, url] of [['POST', `/api/v1/transacoes/${ID}/abater`], ['POST', '/api/v1/extratos/ler']]) {
    assert.equal((await app.inject({ method, url, cookies })).statusCode, 404, url);
  }
  for (const [method, url] of [['GET', '/api/auth/eu'], ['POST', '/api/extratos/ler'], ['GET', '/api/saude']]) {
    assert.equal((await app.inject({ method, url })).statusCode, 410, url);
  }
  await app.close();
});

test('compromissos: PUT marca a data, DELETE desmarca, data inválida é recusada', async () => {
  const { app, sql, cookies } = await montar();
  const marcar = await app.inject({ method: 'PUT', url: `/api/v1/compromissos/${ID}/conclusoes/2027-01-15`, cookies });
  assert.equal(marcar.statusCode, 200);
  assert.deepEqual(sql.at(-1).valores, [ID, 'u', '2027-01-15', true]);

  const desmarcar = await app.inject({ method: 'DELETE', url: `/api/v1/compromissos/${ID}/conclusoes/2027-01-15`, cookies });
  assert.equal(desmarcar.statusCode, 200);
  assert.deepEqual(sql.at(-1).valores, [ID, 'u', '2027-01-15', false]);

  const antes = sql.length;
  const ruim = await app.inject({ method: 'PUT', url: `/api/v1/compromissos/${ID}/conclusoes/15-01-2027`, cookies });
  assert.equal(ruim.statusCode, 400);
  assert.equal(sql.length, antes);
  await app.close();
});

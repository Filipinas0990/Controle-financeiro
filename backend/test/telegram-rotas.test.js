import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import Fastify from 'fastify';
import { rotasTelegram } from '../src/rotas/telegram.js';

/* Webhook e vínculo do Telegram. Rode com: cd api && node --test "test/*.test.js" */

const SEGREDO = 's'.repeat(40);
const HASH = bcrypt.hashSync('senha-certa', 4);

async function montar({ token = 'token-falso', vinculo = null } = {}) {
  const avisosVistos = new Set();
  const sql = [];
  const query = async (texto, p = []) => {
    const s = texto.replace(/\s+/g, ' ').trim();
    sql.push(s);
    if (s.startsWith('insert into telegram_avisos')) {
      if (avisosVistos.has(p[0])) return { rows: [], rowCount: 0 };
      avisosVistos.add(p[0]);
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('select email, senha_hash')) return { rows: [{ senha_hash: HASH }] };
    if (s.startsWith('select chat_id, nome from telegram_vinculos')) return { rows: vinculo ? [vinculo] : [] };
    return { rows: [], rowCount: 1 };
  };
  const tratados = [];
  const app = Fastify({ logger: false });
  app.decorate('pool', { query, connect: async () => ({ query, release() {} }) });
  app.decorate('autenticar', async request => { request.user = { sub: 'u' }; });
  await app.register(async api => {
    await api.register(rotasTelegram, {
      config: { telegramToken: token, telegramSegredo: SEGREDO },
      telegram: { eu: async () => ({ username: 'kelmor_bot' }), enviar: async () => {} },
      tratarAviso: async aviso => { tratados.push(aviso.update_id); },
    });
  }, { prefix: '/api/v1' });
  return { app, tratados, sql };
}

const espera = () => new Promise(r => setImmediate(r));
const aviso = id => ({ update_id: id, message: { chat: { id: 1 }, text: 'oi' } });

test('webhook: segredo errado é recusado e nada é tratado', async () => {
  const { app, tratados } = await montar();
  const r = await app.inject({ method: 'POST', url: '/api/v1/telegram/webhook', payload: aviso(10), headers: { 'x-telegram-bot-api-secret-token': 'errado' } });
  assert.equal(r.statusCode, 401);
  await espera();
  assert.deepEqual(tratados, []);
  await app.close();
});

test('webhook: responde 200 na hora, trata uma vez e ignora o reenvio', async () => {
  const { app, tratados } = await montar();
  const cab = { 'x-telegram-bot-api-secret-token': SEGREDO };
  const r1 = await app.inject({ method: 'POST', url: '/api/v1/telegram/webhook', payload: aviso(11), headers: cab });
  assert.equal(r1.statusCode, 200);
  await espera();
  const r2 = await app.inject({ method: 'POST', url: '/api/v1/telegram/webhook', payload: aviso(11), headers: cab });
  assert.equal(r2.statusCode, 200);
  await espera();
  assert.deepEqual(tratados, [11]);
  await app.close();
});

test('vínculo: link de uso único para o robô', async () => {
  const { app, sql } = await montar();
  const errada = await app.inject({ method: 'POST', url: '/api/v1/telegram/vinculo', payload: { senha_atual: 'errada' } });
  assert.equal(errada.statusCode, 403);
  assert.ok(!sql.some(s => s.startsWith('insert into telegram_codigos')));
  const r = await app.inject({ method: 'POST', url: '/api/v1/telegram/vinculo', payload: { senha_atual: 'senha-certa' } });
  assert.equal(r.statusCode, 201);
  assert.match(r.json().link, /^https:\/\/t\.me\/kelmor_bot\?start=[A-Za-z0-9_-]{24}$/);
  assert.ok(sql.some(s => s.startsWith('insert into telegram_codigos')));
  await app.close();
});

test('vínculo: sem token no servidor, o app fica sabendo que está desligado', async () => {
  const { app } = await montar({ token: null });
  const r = await app.inject({ method: 'GET', url: '/api/v1/telegram/vinculo' });
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().ligado, false);
  const w = await app.inject({ method: 'POST', url: '/api/v1/telegram/webhook', payload: aviso(12), headers: { 'x-telegram-bot-api-secret-token': SEGREDO } });
  assert.equal(w.statusCode, 404);
  await app.close();
});

test('vínculo: conectado mostra o nome', async () => {
  const { app } = await montar({ vinculo: { chat_id: 1, nome: '@filipe' } });
  const r = await app.inject({ method: 'GET', url: '/api/v1/telegram/vinculo' });
  assert.deepEqual(r.json(), { ligado: true, conectado: { nome: '@filipe' }, robo: 'kelmor_bot' });
  await app.close();
});

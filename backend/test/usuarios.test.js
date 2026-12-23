import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { tokenConfere } from '../src/rotas/usuarios.js';

/* POST /api/v1/usuarios só com o token de cadastro, rotas de sessão e
   caminhos antigos (antes do /api/v1). Banco falso: registra cada SQL. */

const TOKEN = 'k'.repeat(64);
const HASH_CERTO = bcrypt.hashSync('senha-certa', 4);

async function montar({ tokenCadastro = TOKEN } = {}) {
  const sql = [];
  const query = async (texto, valores = []) => {
    sql.push({ texto, valores });
    if (texto.startsWith('insert into usuarios')) {
      if (valores[0] === 'usado@exemplo.com') throw Object.assign(new Error('duplicado'), { code: '23505' });
      return { rows: [{ id: 'novo', email: valores[0], nome: valores[1], username: null, tipo: valores[2] }] };
    }
    if (texto.includes('from usuarios where email')) {
      return { rows: valores[0] === 'eu@exemplo.com'
        ? [{ id: 'u', email: 'eu@exemplo.com', nome: 'Eu', username: null, tipo: 'pessoal', senha_hash: HASH_CERTO, ia: false }]
        : [] };
    }
    if (texto.startsWith('insert into sessoes')) return { rows: [{ id: 's', vence_em: new Date(Date.now() + 86_400_000) }] };
    return { rows: [] };
  };
  const config = { duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0, tokenCadastro };
  const app = await construirApp({ config, pool: { query, connect: async () => ({ query, release() {} }) }, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const criar = (payload, token = TOKEN) => app.inject({
    method: 'POST', url: '/api/v1/usuarios', payload,
    headers: token == null ? {} : { authorization: `Bearer ${token}` },
  });
  return { app, sql, criar };
}

const NOVO = { nome: '  Lucas   Silva ', email: ' Lucas@Exemplo.com ', senha: 'senha-forte-1', tipo: 'pessoal' };
const insercoes = sql => sql.filter(s => s.texto.startsWith('insert into usuarios'));
// O que não é do bloqueio de IP (src/bloqueio-ip.js lê os bloqueios na subida).
const semBloqueio = sql => sql.filter(s => !/ips_bloqueados|tentativas_ip/.test(s.texto));

test('usuarios: com o token certo, cria a conta e guarda só o hash da senha', async () => {
  const { app, sql, criar } = await montar();
  const r = await criar(NOVO);
  assert.equal(r.statusCode, 201);
  assert.deepEqual(r.json().usuario, { id: 'novo', email: 'lucas@exemplo.com', nome: 'Lucas Silva', username: null, tipo: 'pessoal', ia: false });
  const [ins] = insercoes(sql);
  assert.deepEqual(ins.valores.slice(0, 3), ['lucas@exemplo.com', 'Lucas Silva', 'pessoal']);
  assert.ok(await bcrypt.compare('senha-forte-1', ins.valores[3]));
  assert.ok(!JSON.stringify(r.json()).includes('senha'));
  await app.close();
});

test('usuarios: sem token, com token errado ou com outro esquema, 401 e nada no banco', async () => {
  const { app, sql, criar } = await montar();
  for (const token of [null, 'errado', TOKEN.slice(1), `${TOKEN}x`]) {
    const r = await criar(NOVO, token);
    assert.equal(r.statusCode, 401, `token ${token}`);
    assert.equal(r.json().codigo, 'token_invalido');
  }
  const basico = await app.inject({ method: 'POST', url: '/api/v1/usuarios', payload: NOVO, headers: { authorization: `Basic ${TOKEN}` } });
  assert.equal(basico.statusCode, 401);
  assert.equal(semBloqueio(sql).length, 0);
  await app.close();
});

test('usuarios: sem token, nem o corpo é lido (não revela os campos que a rota aceita)', async () => {
  const { app, criar } = await montar();
  for (const corpo of [{ qualquer: 1 }, 'não é json']) {
    const r = await criar(corpo, null);
    assert.equal(r.statusCode, 401);
    assert.ok(!('detalhes' in r.json()));
  }
  await app.close();
});

test('usuarios: tentativas contam no limite, mesmo as recusadas (429 na 11ª)', async () => {
  const { app, criar } = await montar();
  for (let i = 0; i < 10; i++) assert.equal((await criar(NOVO, 'errado')).statusCode, 401);
  const r = await criar(NOVO);   // nem o token certo passa enquanto o limite vale
  assert.equal(r.statusCode, 429);
  await app.close();
});

test('usuarios: confere senha, e-mail e e-mail repetido', async () => {
  const { app, criar } = await montar();
  assert.equal((await criar({ ...NOVO, senha: '1234567' })).json().codigo, 'senha_curta');
  assert.equal((await criar({ ...NOVO, email: 'sem-arroba' })).json().codigo, 'email_invalido');
  assert.equal((await criar({ ...NOVO, tipo: 'outro' })).statusCode, 400);
  const repetido = await criar({ ...NOVO, email: 'usado@exemplo.com' });
  assert.equal(repetido.statusCode, 409);
  assert.equal(repetido.json().codigo, 'email_em_uso');
  await app.close();
});

test('usuarios: sem TOKEN_CADASTRO no servidor, a rota não existe', async () => {
  const { app, sql, criar } = await montar({ tokenCadastro: null });
  const r = await criar(NOVO);
  assert.equal(r.statusCode, 404);
  assert.equal(r.json().codigo, 'rota_inexistente');
  assert.equal(semBloqueio(sql).length, 0);
  await app.close();
});

test('tokenConfere: só o token idêntico', () => {
  assert.ok(tokenConfere(TOKEN, TOKEN));
  assert.ok(!tokenConfere(TOKEN.toUpperCase(), TOKEN));
  assert.ok(!tokenConfere('', TOKEN));
});

test('sessao: POST entra (201 + cookie), GET diz quem é, DELETE sai (204)', async () => {
  const { app } = await montar();
  const errada = await app.inject({ method: 'POST', url: '/api/v1/sessao', payload: { email: 'eu@exemplo.com', senha: 'errada' } });
  assert.equal(errada.statusCode, 401);

  const r = await app.inject({ method: 'POST', url: '/api/v1/sessao', payload: { email: ' Eu@Exemplo.com', senha: 'senha-certa' } });
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().usuario.email, 'eu@exemplo.com');
  const cookie = r.cookies.find(c => c.name === COOKIE_SESSAO);
  assert.equal(cookie.path, '/api');
  assert.ok(cookie.httpOnly);

  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/sessao' })).statusCode, 401);
  const sair = await app.inject({ method: 'DELETE', url: '/api/v1/sessao' });
  assert.equal(sair.statusCode, 204);
  await app.close();
});

test('caminho antigo (sem /api/v1): 410 pedindo para recarregar; rota inexistente na v1: 404', async () => {
  const { app } = await montar();
  const antigo = await app.inject({ method: 'POST', url: '/api/auth/entrar', payload: {} });
  assert.equal(antigo.statusCode, 410);
  assert.equal(antigo.json().codigo, 'versao_antiga');
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/nada' })).json().codigo, 'rota_inexistente');
  await app.close();
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';

/* Bloqueio de IP: passou do limite em entrar, trocar a senha ou criar
   conta, o IP fica bloqueado na API inteira (429 ip_bloqueado). */

const TOKEN = 'k'.repeat(64);
const ATACANTE = '203.0.113.7';
const OUTRO = '198.51.100.20';

/** Banco falso: guarda tentativas e bloqueios na memória, como as tabelas da migração 017. */
function bancoFalso({ bloqueados = [], falharContagem = false } = {}) {
  const tentativas = new Map();
  const ips = new Map(bloqueados.map(b => [b.ip, b.ate]));
  const query = async (texto, valores = []) => {
    if (texto.startsWith('insert into tentativas_ip')) {
      if (falharContagem) throw new Error('banco fora do ar');
      const chave = `${valores[0]}|${valores[1]}`;
      tentativas.set(chave, (tentativas.get(chave) ?? 0) + 1);
      return { rows: [{ total: tentativas.get(chave) }] };
    }
    if (texto.startsWith('insert into ips_bloqueados')) {
      const ate = new Date(Date.now() + valores[1] * 60_000);
      ips.set(valores[0], ate);
      return { rows: [{ ate }] };
    }
    if (texto.startsWith('delete from tentativas_ip where ip')) {
      tentativas.delete(`${valores[0]}|${valores[1]}`);
      return { rows: [] };
    }
    if (texto.startsWith('select ip, ate from ips_bloqueados')) {
      return { rows: [...ips].filter(([, ate]) => ate > new Date()).map(([ip, ate]) => ({ ip, ate })) };
    }
    return { rows: [] };   // login: o e-mail não existe
  };
  return { query, connect: async () => ({ query, release() {} }), ips };
}

async function montar(opcoes) {
  const pool = bancoFalso(opcoes);
  const config = { segredoJwt: 'x'.repeat(40), duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0, tokenCadastro: TOKEN };
  const app = await construirApp({ config, pool, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const pedir = (method, url, remoteAddress, extra = {}) => app.inject({ method, url: `/api/v1${url}`, remoteAddress, ...extra });
  return { app, pool, pedir };
}

const SENHA = { payload: { senha_atual: 'a', senha_nova: 'b'.repeat(10) } };

test('trocar a senha: 10 tentativas passam; na 11ª o IP é bloqueado na API inteira', async () => {
  const { app, pool, pedir } = await montar();
  for (let i = 1; i <= 10; i++) {
    const r = await pedir('PUT', '/conta/senha', ATACANTE, SENHA);
    assert.equal(r.json().codigo, 'sem_sessao', `tentativa ${i}`);
  }
  const bloqueado = await pedir('PUT', '/conta/senha', ATACANTE, SENHA);
  assert.equal(bloqueado.statusCode, 429);
  assert.equal(bloqueado.json().codigo, 'ip_bloqueado');
  assert.match(bloqueado.json().erro, /1 hora/);
  assert.ok(Number(bloqueado.headers['retry-after']) > 3500);
  assert.ok(pool.ips.has(ATACANTE), 'o bloqueio foi gravado no banco');

  // Bloqueado em tudo, não só na rota da senha.
  assert.equal((await pedir('GET', '/metas', ATACANTE)).json().codigo, 'ip_bloqueado');
  // Outro IP segue normal.
  assert.equal((await pedir('PUT', '/conta/senha', OUTRO, SENHA)).json().codigo, 'sem_sessao');
  await app.close();
});

test('criar conta: tentativas sem o token contam; a 11ª bloqueia por 24 h', async () => {
  const { app, pedir } = await montar();
  for (let i = 1; i <= 10; i++) {
    assert.equal((await pedir('POST', '/usuarios', ATACANTE, { payload: {} })).json().codigo, 'token_invalido');
  }
  const r = await pedir('POST', '/usuarios', ATACANTE, { payload: {} });
  assert.equal(r.json().codigo, 'ip_bloqueado');
  assert.match(r.json().erro, /24 horas/);
  await app.close();
});

test('entrar: a 11ª tentativa de login é bloqueada antes de conferir a senha', async () => {
  const { app, pedir } = await montar();
  const login = { payload: { email: 'a@b.com', senha: 'errada' } };
  for (let i = 1; i <= 10; i++) {
    assert.equal((await pedir('POST', '/sessao', ATACANTE, login)).json().codigo, 'credenciais_invalidas');
  }
  assert.equal((await pedir('POST', '/sessao', ATACANTE, login)).json().codigo, 'ip_bloqueado');
  await app.close();
});

test('bloqueio feito por outra réplica (já no banco) vale desde a subida; o vencido não vale', async () => {
  const { app, pedir } = await montar({
    bloqueados: [
      { ip: ATACANTE, ate: new Date(Date.now() + 30 * 60_000) },
      { ip: OUTRO, ate: new Date(Date.now() - 1_000) },
    ],
  });
  const r = await pedir('GET', '/sessao', ATACANTE);
  assert.equal(r.json().codigo, 'ip_bloqueado');
  assert.match(r.json().erro, /30 minutos/);
  assert.equal((await pedir('GET', '/sessao', OUTRO)).json().codigo, 'sem_sessao');
  await app.close();
});

test('o próprio servidor (127.0.0.1) nunca é bloqueado, e banco fora do ar não derruba a rota', async () => {
  const local = await montar();
  for (let i = 0; i < 12; i++) {
    assert.notEqual((await local.pedir('PUT', '/conta/senha', '127.0.0.1', SENHA)).json().codigo, 'ip_bloqueado');
  }
  assert.equal(local.pool.ips.size, 0);
  await local.app.close();

  const semBanco = await montar({ falharContagem: true });
  for (let i = 0; i < 11; i++) {
    assert.equal((await semBanco.pedir('PUT', '/conta/senha', ATACANTE, SENHA)).json().codigo, 'sem_sessao');
  }
  await semBanco.app.close();
});

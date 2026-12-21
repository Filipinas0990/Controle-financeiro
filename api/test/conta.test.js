import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { cifrar, decifrar } from '../src/cifra.js';
import { iaDaConta } from '../src/chave-ia.js';

/* Configurações da conta e chave de IA por conta. Rode com: cd api && node --test "test/*.test.js" */

const CIFRA = 'cd'.repeat(32);
const CHAVE = `xai-${'A1b2'.repeat(20)}`;

test('cifra: volta igual, mas não abre em outra conta nem mexida', () => {
  const pacote = cifrar(CIFRA, CHAVE, 'conta-1');
  assert.ok(pacote.startsWith('v1:'));
  assert.ok(!pacote.includes(CHAVE));
  assert.equal(decifrar(CIFRA, pacote, 'conta-1'), CHAVE);
  assert.throws(() => decifrar(CIFRA, pacote, 'conta-2'));
  assert.throws(() => decifrar('ef'.repeat(32), pacote, 'conta-1'));
  const [v, iv, tag, dados] = pacote.split(':');
  assert.throws(() => decifrar(CIFRA, [v, iv, tag, `A${dados.slice(1)}`].join(':'), 'conta-1'));
});

const poolCom = xaiChave => ({ query: async sql => (sql.includes('xai_chave') ? { rows: [{ xai_chave: xaiChave }] } : { rows: [{ total: 0 }] }) });

test('iaDaConta: sem chave cadastrada, diz onde cadastrar', async () => {
  await assert.rejects(iaDaConta(poolCom(null), { chaveCifra: CIFRA }, 'u'),
    e => e.statusCode === 409 && e.codigo === 'ia_sem_chave' && /Configurações/.test(e.message));
});

test('iaDaConta: devolve a config com a chave daquela conta', async () => {
  const ia = await iaDaConta(poolCom(cifrar(CIFRA, CHAVE, 'u')), { chaveCifra: CIFRA, xaiModelo: 'grok-4.3' }, 'u');
  assert.equal(ia.xaiChave, CHAVE);
  assert.equal(ia.xaiModelo, 'grok-4.3');
});

test('iaDaConta: chave cifrada para outra conta não serve', async () => {
  await assert.rejects(iaDaConta(poolCom(cifrar(CIFRA, CHAVE, 'outra')), { chaveCifra: CIFRA }, 'u'),
    e => e.codigo === 'ia_chave_ilegivel');
});

/** Banco falso com uma conta só (e um e-mail já usado por outra). */
async function montar() {
  const conta = {
    id: 'u', email: 'filipe@exemplo.com', nome: 'Filipe', tipo: 'pessoal',
    senha_hash: await bcrypt.hash('senha-certa', 4), xai_chave: null, xai_chave_final: null,
  };
  const query = async (sql, p = []) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (s.includes('from uso_ia')) return { rows: [{ total: 0.25 }] };
    if (s.startsWith('select email, senha_hash from usuarios')) return { rows: [conta] };
    if (s.startsWith('select id, email, nome, tipo, xai_chave is not null as ia')) return { rows: [{ ...conta, ia: conta.xai_chave != null }] };
    if (s.startsWith('update usuarios set xai_chave = null')) { conta.xai_chave = null; conta.xai_chave_final = null; return { rows: [] }; }
    if (s.startsWith('update usuarios set xai_chave = $1')) { [conta.xai_chave, conta.xai_chave_final] = p; return { rows: [] }; }
    if (s.startsWith('update usuarios set')) {
      const colunas = s.slice('update usuarios set '.length, s.indexOf(' where')).split(', ').map(c => c.split(' = ')[0]);
      if (colunas.includes('email') && p[colunas.indexOf('email')] === 'usado@exemplo.com') throw Object.assign(new Error('duplicado'), { code: '23505' });
      colunas.forEach((c, i) => { conta[c] = p[i]; });
      return { rows: [] };
    }
    return { rows: [] };
  };
  const config = { segredoJwt: 'x'.repeat(40), duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, chaveCifra: CIFRA, xaiModelo: 'grok-4.3', limiteMensalUsd: 3 };
  const app = await construirApp({ config, pool: { query, connect: async () => ({ query, release() {} }) }, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const cookies = { [COOKIE_SESSAO]: app.jwt.sign({ sub: 'u' }) };
  const pedir = (method, url, payload) => app.inject({ method, url, payload, cookies });
  return { app, conta, pedir };
}

test('conta: sem sessão, 401', async () => {
  const { app } = await montar();
  assert.equal((await app.inject({ method: 'GET', url: '/api/conta' })).statusCode, 401);
  await app.close();
});

test('conta: cadastra a chave conferida na xAI, guarda cifrada e nunca devolve', async () => {
  const { app, conta, pedir } = await montar();
  const pedidos = [];
  globalThis.fetch = async (url, opcoes) => { pedidos.push([url, opcoes.headers.Authorization]); return new Response('{"models":[]}', { status: 200 }); };

  const r = await pedir('PUT', '/api/conta/chave-ia', { chave: `  ${CHAVE}  ` });
  assert.equal(r.statusCode, 200);
  assert.equal(pedidos.length, 1);
  assert.match(pedidos[0][0], /language-models/);
  assert.equal(pedidos[0][1], `Bearer ${CHAVE}`);
  assert.ok(!r.body.includes(CHAVE), 'a resposta não pode trazer a chave');
  assert.deepEqual(r.json().ia.temChave, true);
  assert.equal(r.json().ia.final, CHAVE.slice(-4));
  assert.equal(r.json().usuario.ia, true);
  assert.ok(conta.xai_chave.startsWith('v1:') && !conta.xai_chave.includes(CHAVE), 'no banco, só cifrada');
  assert.equal(decifrar(CIFRA, conta.xai_chave, 'u'), CHAVE);

  const lida = await pedir('GET', '/api/conta');
  assert.ok(!lida.body.includes(CHAVE));
  assert.equal(lida.json().ia.gastoUsd, 0.25);

  const sem = await pedir('DELETE', '/api/conta/chave-ia');
  assert.equal(sem.json().ia.temChave, false);
  assert.equal(conta.xai_chave, null);
  await app.close();
});

test('conta: chave fora do formato ou recusada pela xAI não é guardada', async () => {
  const { app, conta, pedir } = await montar();
  let chamadas = 0;
  globalThis.fetch = async () => { chamadas++; return new Response('{}', { status: 401 }); };
  const formato = await pedir('PUT', '/api/conta/chave-ia', { chave: 'sk-123' });
  assert.equal(formato.statusCode, 400);
  assert.equal(formato.json().codigo, 'chave_invalida');
  assert.equal(chamadas, 0);
  const recusada = await pedir('PUT', '/api/conta/chave-ia', { chave: CHAVE });
  assert.equal(recusada.statusCode, 400);
  assert.equal(recusada.json().codigo, 'chave_recusada');
  assert.equal(conta.xai_chave, null);
  await app.close();
});

test('conta: muda o nome; o e-mail só com a senha atual e sem repetir o de outra conta', async () => {
  const { app, conta, pedir } = await montar();
  const nome = await pedir('PATCH', '/api/conta', { nome: '  Filipe   Oliveira ' });
  assert.equal(nome.statusCode, 200);
  assert.equal(conta.nome, 'Filipe Oliveira');

  const semSenha = await pedir('PATCH', '/api/conta', { email: 'novo@exemplo.com' });
  assert.equal(semSenha.statusCode, 403);
  assert.equal(conta.email, 'filipe@exemplo.com');

  const errada = await pedir('PATCH', '/api/conta', { email: 'novo@exemplo.com', senha_atual: 'errada' });
  assert.equal(errada.statusCode, 403);

  const repetido = await pedir('PATCH', '/api/conta', { email: 'usado@exemplo.com', senha_atual: 'senha-certa' });
  assert.equal(repetido.statusCode, 409);
  assert.equal(repetido.json().codigo, 'email_em_uso');

  const certo = await pedir('PATCH', '/api/conta', { email: ' Novo@Exemplo.com ', senha_atual: 'senha-certa' });
  assert.equal(certo.statusCode, 200);
  assert.equal(conta.email, 'novo@exemplo.com');

  // Mesmo e-mail de antes: não pede senha (nada muda).
  assert.equal((await pedir('PATCH', '/api/conta', { email: 'novo@exemplo.com', nome: 'Filipe' })).statusCode, 200);
  await app.close();
});

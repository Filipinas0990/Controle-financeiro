import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { construirApp } from '../src/app.js';
import { criarPool } from '../src/banco.js';
import { criarCentralDeEventos } from '../src/eventos.js';
import { migrar } from '../src/migrar.js';
import { nomeDoAparelho } from '../src/sessoes.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';

/* Sessões num Postgres de verdade (as regras estão no SQL). Use um banco VAZIO, só de teste:
   TESTE_DATABASE_URL=postgres://… node --test test/sessoes.test.js   (sem ela, os testes são pulados) */

const bancoUrl = process.env.TESTE_DATABASE_URL;
const comBanco = { skip: !bancoUrl && 'sem TESTE_DATABASE_URL' };
const silencio = { info() {}, warn() {} };
const config = { duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0 };
let pool, app, central, n = 0;

before(async () => {
  if (!bancoUrl) return;
  pool = criarPool({ bancoUrl, poolMax: 10 });
  await migrar(pool, silencio);
  central = criarCentralDeEventos({ bancoUrl }, silencio);
  app = await construirApp({ config, pool, central });
  await central.iniciar();
  await app.ready();
});
after(async () => { await app?.close(); await pool?.end(); });

const pedir = (cookie, method, url, payload) => app.inject({ method, url: `/api/v1${url}`, payload, cookies: cookie ? { [COOKIE_SESSAO]: cookie } : {} });
const cookieDe = r => r.cookies.find(c => c.name === COOKIE_SESSAO)?.value;
const vale = async cookie => (await pedir(cookie, 'GET', '/sessao')).statusCode === 200;
const envelhecer = (cookie, tempo, coluna = 'trocada_em') =>
  pool.query(`update sessoes set ${coluna} = now() - $2::interval where id = $1`, [cookie.split('.')[0], tempo]);

async function novaConta() {
  const email = `t${process.pid}-${++n}@exemplo.com`;
  await pool.query("insert into usuarios (email, nome, tipo, senha_hash) values ($1, 'Teste', 'pessoal', $2)", [email, await bcrypt.hash('senha-certa', 4)]);
  // Direto pela sessão: a rota de login tem limite por IP.
  const { rows: [u] } = await pool.query('select id from usuarios where email = $1', [email]);
  return { email, id: u.id, entrar: async () => (await app.sessoes.abrir(u.id, 'Teste')).cookie };
}

test('nomeDoAparelho', () => {
  assert.equal(nomeDoAparelho('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'), 'Chrome · Linux');
  assert.equal(nomeDoAparelho('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605 Version/19.0 Mobile/15E148 Safari/604.1'), 'Safari · iPhone');
  assert.equal(nomeDoAparelho(undefined), 'Navegador desconhecido');
});

test('login grava só o hash; sair mata o cookie; cookie inventado ou JWT antigo é 401', comBanco, async () => {
  const conta = await novaConta();
  const r = await pedir(null, 'POST', '/sessao', { email: conta.email, senha: 'senha-certa' });
  assert.equal(r.statusCode, 201);
  const c = cookieDe(r);
  const { rows } = await pool.query('select * from sessoes where user_id = $1', [conta.id]);
  assert.ok(!JSON.stringify(rows).includes(c.split('.')[1]));
  assert.ok(await vale(c));
  assert.equal((await pedir(c, 'DELETE', '/sessao')).statusCode, 204);
  assert.ok(!await vale(c));
  for (const ruim of ['aaa.bbb.ccc', 'x', `${rows[0].id}.${'a'.repeat(43)}`]) assert.ok(!await vale(ruim));
});

test('cookie copiado: usar o código velho derruba a sessão, mesmo duas trocas depois', comBanco, async () => {
  for (const trocas of [1, 2]) {
    const vitima = await (await novaConta()).entrar();
    let ladrao = vitima;
    for (let i = 0; i < trocas; i++) {
      await envelhecer(ladrao, '16 minutes');
      ladrao = cookieDe(await pedir(ladrao, 'GET', '/sessao'));
      assert.ok(ladrao, 'o código troca depois de 15 min');
      assert.ok(await vale(ladrao));
    }
    await envelhecer(ladrao, '2 minutes');
    assert.ok(!await vale(vitima));
    assert.ok(!await vale(ladrao), 'a cópia também cai');
  }
});

test('20 pedidos juntos na hora da troca: todos passam e só um troca', comBanco, async () => {
  const c = await (await novaConta()).entrar();
  await envelhecer(c, '16 minutes');
  const rs = await Promise.all(Array.from({ length: 20 }, () => pedir(c, 'GET', '/sessao')));
  assert.ok(rs.every(r => r.statusCode === 200));
  const novos = rs.map(cookieDe).filter(Boolean);
  assert.equal(novos.length, 1);
  assert.ok(await vale(novos[0]));
  assert.ok(await vale(c), 'pedido atrasado, dentro da folga');
});

test('resposta perdida: o cookie anterior continua valendo e ganha outro', comBanco, async () => {
  const c = await (await novaConta()).entrar();
  await envelhecer(c, '16 minutes');
  assert.ok(cookieDe(await pedir(c, 'GET', '/sessao')));   // nunca chegou ao navegador
  await envelhecer(c, '1 hour');
  const r = await pedir(c, 'GET', '/sessao');
  assert.equal(r.statusCode, 200);
  assert.ok(await vale(cookieDe(r)));
});

test('prazos: 7 dias parada ou 30 no total', comBanco, async () => {
  const conta = await novaConta();
  const parada = await conta.entrar();
  await envelhecer(parada, '8 days', 'usada_em');
  assert.ok(!await vale(parada));
  const velha = await conta.entrar();
  await envelhecer(velha, '1 minute', 'vence_em');
  assert.ok(!await vale(velha));
});

test('trocar a senha derruba os outros e a cópia do próprio cookie', comBanco, async () => {
  const conta = await novaConta();
  const [aqui, celular] = [await conta.entrar(), await conta.entrar()];
  const r = await pedir(aqui, 'PUT', '/conta/senha', { senha_atual: 'senha-certa', senha_nova: 'outra-senha-boa' });
  assert.equal(r.statusCode, 204);
  assert.ok(await vale(cookieDe(r)));
  assert.ok(!await vale(aqui));
  assert.ok(!await vale(celular));
});

test('sair dos outros: mantém o prazo de 30 dias e só mexe na própria conta', comBanco, async () => {
  const [conta, outra] = [await novaConta(), await novaConta()];
  const [aqui, celular, alheia] = [await conta.entrar(), await conta.entrar(), await outra.entrar()];
  await pool.query("update sessoes set vence_em = now() + interval '2 days' where id = $1", [aqui.split('.')[0]]);
  const r = await pedir(aqui, 'DELETE', '/sessoes');
  const novo = cookieDe(r);
  assert.ok(await vale(novo));
  assert.ok(!await vale(celular));
  assert.ok(await vale(alheia));
  const { rows: [s] } = await pool.query("select vence_em < now() + interval '3 days' as curto from sessoes where id = $1", [novo.split('.')[0]]);
  assert.ok(s.curto);
});

test('lista e derruba um; a sessão de outra conta não aparece nem cai', comBanco, async () => {
  const [conta, outra] = [await novaConta(), await novaConta()];
  const [aqui, celular, alheia] = [await conta.entrar(), await conta.entrar(), await outra.entrar()];
  const lista = (await pedir(aqui, 'GET', '/sessoes')).json();
  assert.equal(lista.length, 2);
  assert.deepEqual(Object.keys(lista[0]).sort(), ['aparelho', 'atual', 'criada_em', 'id', 'usada_em']);
  assert.equal(lista.find(s => s.atual).id, aqui.split('.')[0]);
  assert.equal((await pedir(aqui, 'DELETE', `/sessoes/${alheia.split('.')[0]}`)).statusCode, 404);
  assert.ok(await vale(alheia));
  assert.equal((await pedir(aqui, 'DELETE', `/sessoes/${celular.split('.')[0]}`)).statusCode, 204);
  assert.ok(!await vale(celular));
});

test('tempo real: não troca o cookie e fecha quando a sessão cai', comBanco, async () => {
  const c = await (await novaConta()).entrar();
  await envelhecer(c, '16 minutes');
  const aberto = pedir(c, 'GET', '/eventos');   // só responde quando a conexão fecha
  await new Promise(r => setTimeout(r, 300));
  const { rows: [s] } = await pool.query('select hash_anterior from sessoes where id = $1', [c.split('.')[0]]);
  assert.equal(s.hash_anterior, null);
  await pool.query('delete from sessoes where id = $1', [c.split('.')[0]]);
  assert.match((await aberto).body, /event: sessao_encerrada/);
});

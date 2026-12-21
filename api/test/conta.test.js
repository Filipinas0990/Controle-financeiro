import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { cifrar, decifrar } from '../src/cifra.js';
import { iaDaConta } from '../src/chave-ia.js';

/* Ajustes da conta e chave de IA por conta. Rode com: cd api && node --test "test/*.test.js" */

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

const linhaIa = (chave, extra = {}) => ({ ia_chave: chave, ia_provedor: 'xai', ia_modelo: null, ia_recursos: null, ...extra });
const poolCom = linha => ({ query: async sql => (sql.includes('ia_chave') ? { rows: [linha] } : { rows: [{ total: 0 }] }) });

test('iaDaConta: sem chave cadastrada, diz onde cadastrar', async () => {
  await assert.rejects(iaDaConta(poolCom(linhaIa(null)), { chaveCifra: CIFRA }, 'u'),
    e => e.statusCode === 409 && e.codigo === 'ia_sem_chave' && /Ajustes/.test(e.message));
});

test('iaDaConta: devolve provedor, modelo, recursos e a chave daquela conta', async () => {
  // Chave antiga (só xAI, sem modelo): vale o modelo do .env.
  const antiga = await iaDaConta(poolCom(linhaIa(cifrar(CIFRA, CHAVE, 'u'))), { chaveCifra: CIFRA, xaiModelo: 'grok-4.3' }, 'u');
  assert.deepEqual(antiga.ia, { provedor: 'xai', chave: CHAVE, modelo: 'grok-4.3', recursos: { imagem: true, estrutura: true, esforco: false } });

  const claude = await iaDaConta(poolCom(linhaIa(cifrar(CIFRA, 'sk-ant-chave-de-teste-123456', 'u'),
    { ia_provedor: 'anthropic', ia_modelo: 'claude-haiku-5-5', ia_recursos: { imagem: true, estrutura: true, esforco: true } })), { chaveCifra: CIFRA }, 'u');
  assert.equal(claude.ia.provedor, 'anthropic');
  assert.equal(claude.ia.modelo, 'claude-haiku-5-5');
  assert.equal(claude.ia.recursos.esforco, true);
});

test('iaDaConta: chave cifrada para outra conta não serve', async () => {
  await assert.rejects(iaDaConta(poolCom(linhaIa(cifrar(CIFRA, CHAVE, 'outra'))), { chaveCifra: CIFRA }, 'u'),
    e => e.codigo === 'ia_chave_ilegivel');
});

/** Banco falso com uma conta só (e um e-mail já usado por outra). */
async function montar() {
  const conta = {
    id: 'u', email: 'filipe@exemplo.com', nome: 'Filipe', tipo: 'pessoal',
    senha_hash: await bcrypt.hash('senha-certa', 4), ia_chave: null, ia_chave_final: null, ia_provedor: null, ia_modelo: null, ia_recursos: null, username: null,
  };
  const metas = [];   // tabela metas falsa (de todas as contas)
  let proximo = 0;
  const query = async (sql, p = []) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (s.includes('from uso_ia')) return { rows: [{ total: 0.25 }] };
    if (s.startsWith('select email, senha_hash from usuarios')) return { rows: [conta] };
    if (s.startsWith('select id, email, nome, username, tipo, ia_chave is not null as ia')) return { rows: [{ ...conta, ia: conta.ia_chave != null }] };
    if (s.startsWith('select ia_chave, ia_provedor from usuarios')) return { rows: [conta] };
    if (s.startsWith('select count(*)::int as total from metas')) return { rows: [{ total: metas.filter(m => m.user_id === p[0]).length }] };
    if (s.startsWith('select * from metas')) return { rows: metas.filter(m => m.user_id === p[0] && m.contexto === p[1]) };
    if (s.startsWith('insert into metas')) {
      const colunas = s.slice(s.indexOf('(') + 1, s.indexOf(')')).split(', ');
      const partes = s.slice(s.indexOf('values (') + 8, s.lastIndexOf(')')).split(', ');
      const meta = { id: `00000000-0000-4000-8000-${String(++proximo).padStart(12, '0')}`, valor_guardado: 0, prazo: null };
      colunas.forEach((c, i) => { if (partes[i] !== 'default') meta[c] = p[Number(partes[i].slice(1)) - 1]; });
      metas.push(meta);
      return { rows: [meta] };
    }
    if (s.startsWith('update metas set')) {
      const colunas = s.slice('update metas set '.length, s.indexOf(' where')).split(', ').map(c => c.split(' = ')[0]);
      const meta = metas.find(m => m.id === p.at(-2) && m.user_id === p.at(-1));
      if (meta) colunas.forEach((c, i) => { meta[c] = p[i]; });
      return { rows: meta ? [meta] : [] };
    }
    if (s.startsWith('delete from metas')) {
      const i = metas.findIndex(m => m.id === p[0] && m.user_id === p[1]);
      if (i >= 0) metas.splice(i, 1);
      return { rows: [], rowCount: i >= 0 ? 1 : 0 };
    }
    if (s.startsWith('update usuarios set senha_hash')) { conta.senha_hash = p[0]; return { rows: [] }; }
    if (s.startsWith('update usuarios set')) {
      const pares = s.slice('update usuarios set '.length, s.indexOf(' where')).split(', ').map(c => c.split(' = '));
      const colunas = pares.map(([c]) => c);
      const valorDe = v => (v === 'null' ? null : p[Number(v.slice(1)) - 1]);
      if (colunas.includes('email') && valorDe(pares[colunas.indexOf('email')][1]) === 'usado@exemplo.com') throw Object.assign(new Error('duplicado'), { code: '23505', constraint: 'usuarios_email_key' });
      if (colunas.includes('username') && valorDe(pares[colunas.indexOf('username')][1]) === 'usado') throw Object.assign(new Error('duplicado'), { code: '23505', constraint: 'usuarios_username_unico' });
      pares.forEach(([c, v]) => { const valor = valorDe(v); conta[c] = c === 'ia_recursos' && valor ? JSON.parse(valor) : valor; });
      return { rows: [] };
    }
    return { rows: [] };
  };
  const config = { segredoJwt: 'x'.repeat(40), duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, chaveCifra: CIFRA, xaiModelo: 'grok-4.3', limiteMensalUsd: 3 };
  const app = await construirApp({ config, pool: { query, connect: async () => ({ query, release() {} }) }, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const cookies = { [COOKIE_SESSAO]: app.jwt.sign({ sub: 'u' }) };
  const pedir = (method, url, payload) => app.inject({ method, url, payload, cookies });
  return { app, conta, metas, pedir };
}

test('conta: sem sessão, 401', async () => {
  const { app } = await montar();
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/conta' })).statusCode, 401);
  await app.close();
});

/** Provedor falso: responde a lista de modelos (e conta os pedidos). */
function provedorFalso({ status = 200, modelos = ['gpt-5-mini', 'gpt-5', 'text-embedding-3-small', 'whisper-1', 'dall-e-3'] } = {}) {
  const pedidos = [];
  globalThis.fetch = async (url, opcoes = {}) => {
    pedidos.push({ url: String(url), auth: opcoes.headers?.Authorization });
    if (status !== 200) return new Response('{}', { status });
    return new Response(JSON.stringify({ data: modelos.map(id => ({ id })) }), { status: 200 });
  };
  return pedidos;
}

const CHAVE_OPENAI = `sk-proj-${'Z9y8'.repeat(10)}`;

test('conta: confere a chave, lista os modelos de conversa e guarda tudo cifrado', async () => {
  const { app, conta, pedir } = await montar();
  const pedidos = provedorFalso();

  const lista = await pedir('POST', '/api/v1/conta/ia/verificacao', { provedor: 'openai', chave: `  ${CHAVE_OPENAI} ` });
  assert.equal(lista.statusCode, 200);
  assert.deepEqual(lista.json().modelos, ['gpt-5', 'gpt-5-mini'], 'sem embeddings, voz ou imagem');
  assert.equal(lista.json().sugerido, 'gpt-5-mini');
  assert.equal(pedidos[0].url, 'https://api.openai.com/v1/models');
  assert.equal(pedidos[0].auth, `Bearer ${CHAVE_OPENAI}`);
  assert.equal(conta.ia_chave, null, 'listar não guarda nada');

  const r = await pedir('PUT', '/api/v1/conta/ia', { provedor: 'openai', modelo: 'gpt-5-mini', chave: CHAVE_OPENAI });
  assert.equal(r.statusCode, 200);
  assert.ok(!r.body.includes(CHAVE_OPENAI), 'a resposta não pode trazer a chave');
  assert.deepEqual(
    { temChave: r.json().ia.temChave, provedor: r.json().ia.provedor, modelo: r.json().ia.modelo, final: r.json().ia.final },
    { temChave: true, provedor: 'openai', modelo: 'gpt-5-mini', final: CHAVE_OPENAI.slice(-4) });
  assert.equal(r.json().usuario.ia, true);
  assert.ok(r.json().provedores.some(p => p.id === 'anthropic'));
  assert.ok(conta.ia_chave.startsWith('v1:') && !conta.ia_chave.includes(CHAVE_OPENAI), 'no banco, só cifrada');
  assert.equal(decifrar(CIFRA, conta.ia_chave, 'u'), CHAVE_OPENAI);
  assert.deepEqual(conta.ia_recursos, { imagem: true, estrutura: true, esforco: false });

  // Trocar só o modelo usa a chave guardada (do mesmo provedor).
  const outro = await pedir('PUT', '/api/v1/conta/ia', { provedor: 'openai', modelo: 'gpt-5' });
  assert.equal(outro.statusCode, 200);
  assert.equal(conta.ia_modelo, 'gpt-5');
  assert.equal(pedidos.at(-1).auth, `Bearer ${CHAVE_OPENAI}`);

  // Outro provedor sem chave nova: pede a chave.
  const semChave = await pedir('PUT', '/api/v1/conta/ia', { provedor: 'gemini', modelo: 'gemini-2.5-flash' });
  assert.equal(semChave.json().codigo, 'chave_faltando');
  assert.equal(conta.ia_provedor, 'openai');

  const sem = await pedir('DELETE', '/api/v1/conta/ia');
  assert.equal(sem.json().ia.temChave, false);
  assert.equal(conta.ia_chave, null);
  assert.equal(conta.ia_provedor, null);
  await app.close();
});

test('conta: chave fora do formato, recusada ou modelo que o provedor não tem não são guardados', async () => {
  const { app, conta, pedir } = await montar();
  let pedidos = provedorFalso({ status: 401 });
  const formato = await pedir('PUT', '/api/v1/conta/ia', { provedor: 'xai', modelo: 'grok-4.3', chave: 'sk-123456789012345678' });
  assert.equal(formato.statusCode, 400);
  assert.equal(formato.json().codigo, 'chave_invalida');
  assert.match(formato.json().erro, /xai-/);
  assert.equal(pedidos.length, 0);

  const recusada = await pedir('PUT', '/api/v1/conta/ia', { provedor: 'xai', modelo: 'grok-4.3', chave: CHAVE });
  assert.equal(recusada.statusCode, 400);
  assert.equal(recusada.json().codigo, 'chave_recusada');

  pedidos = provedorFalso({ modelos: ['grok-4.3'] });
  const modelo = await pedir('PUT', '/api/v1/conta/ia', { provedor: 'xai', modelo: 'grok-inventado', chave: CHAVE });
  assert.equal(modelo.json().codigo, 'modelo_invalido');

  const provedor = await pedir('PUT', '/api/v1/conta/ia', { provedor: 'inventada', modelo: 'x', chave: CHAVE });
  assert.equal(provedor.json().codigo, 'provedor_invalido');
  assert.equal(conta.ia_chave, null);
  await app.close();
});

test('conta: muda o nome; o e-mail só com a senha atual e sem repetir o de outra conta', async () => {
  const { app, conta, pedir } = await montar();
  const nome = await pedir('PATCH', '/api/v1/conta', { nome: '  Filipe   Oliveira ' });
  assert.equal(nome.statusCode, 200);
  assert.equal(conta.nome, 'Filipe Oliveira');

  const semSenha = await pedir('PATCH', '/api/v1/conta', { email: 'novo@exemplo.com' });
  assert.equal(semSenha.statusCode, 403);
  assert.equal(conta.email, 'filipe@exemplo.com');

  const errada = await pedir('PATCH', '/api/v1/conta', { email: 'novo@exemplo.com', senha_atual: 'errada' });
  assert.equal(errada.statusCode, 403);

  const repetido = await pedir('PATCH', '/api/v1/conta', { email: 'usado@exemplo.com', senha_atual: 'senha-certa' });
  assert.equal(repetido.statusCode, 409);
  assert.equal(repetido.json().codigo, 'email_em_uso');

  const certo = await pedir('PATCH', '/api/v1/conta', { email: ' Novo@Exemplo.com ', senha_atual: 'senha-certa' });
  assert.equal(certo.statusCode, 200);
  assert.equal(conta.email, 'novo@exemplo.com');

  // Mesmo e-mail de antes: não pede senha (nada muda).
  assert.equal((await pedir('PATCH', '/api/v1/conta', { email: 'novo@exemplo.com', nome: 'Filipe' })).statusCode, 200);
  await app.close();
});

test('conta: username sem @, minúsculo, único e removível', async () => {
  const { app, conta, pedir } = await montar();
  const ok = await pedir('PATCH', '/api/v1/conta', { username: ' @Filipe.O ' });
  assert.equal(ok.statusCode, 200);
  assert.equal(conta.username, 'filipe.o');
  assert.equal(ok.json().usuario.username, 'filipe.o');

  for (const ruim of ['ab', 'com espaço', 'joão', 'x'.repeat(31)]) {
    const r = await pedir('PATCH', '/api/v1/conta', { username: ruim });
    assert.equal(r.statusCode, 400, ruim);
    assert.equal(r.json().codigo, 'username_invalido');
  }
  assert.equal(conta.username, 'filipe.o');

  const repetido = await pedir('PATCH', '/api/v1/conta', { username: 'usado' });
  assert.equal(repetido.statusCode, 409);
  assert.equal(repetido.json().codigo, 'username_em_uso');

  assert.equal((await pedir('PATCH', '/api/v1/conta', { username: '' })).statusCode, 200);
  assert.equal(conta.username, null);
  await app.close();
});

test('conta: troca a senha só com a atual certa e a nova com 8 ou mais', async () => {
  const { app, conta, pedir } = await montar();
  const curta = await pedir('PUT', '/api/v1/conta/senha', { senha_atual: 'senha-certa', senha_nova: '1234567' });
  assert.equal(curta.statusCode, 400);
  assert.equal(curta.json().codigo, 'senha_curta');

  const errada = await pedir('PUT', '/api/v1/conta/senha', { senha_atual: 'errada', senha_nova: 'senha-nova-boa' });
  assert.equal(errada.statusCode, 403);
  assert.ok(await bcrypt.compare('senha-certa', conta.senha_hash), 'a senha não pode mudar');

  const igual = await pedir('PUT', '/api/v1/conta/senha', { senha_atual: 'senha-certa', senha_nova: 'senha-certa' });
  assert.equal(igual.json().codigo, 'senha_igual');

  const certa = await pedir('PUT', '/api/v1/conta/senha', { senha_atual: 'senha-certa', senha_nova: 'senha-nova-boa' });
  assert.equal(certa.statusCode, 204);
  assert.ok(await bcrypt.compare('senha-nova-boa', conta.senha_hash));
  assert.ok(!certa.body.includes('senha'));
  await app.close();
});

test('metas: cria, altera e apaga só as da própria conta', async () => {
  const { app, metas, pedir } = await montar();
  const criada = await pedir('POST', '/api/v1/metas', { contexto: 'pessoal', nome: '  Reserva   de emergência ', valor_alvo: 10000, prazo: '2027-12-31', user_id: 'outra' });
  assert.equal(criada.statusCode, 201);
  const meta = criada.json();
  assert.equal(meta.nome, 'Reserva de emergência');
  assert.equal(meta.user_id, undefined, 'a resposta não traz o dono');
  assert.equal(metas[0].user_id, 'u', 'o dono vem da sessão, nunca do corpo');

  const alterada = await pedir('PATCH', `/api/v1/metas/${meta.id}`, { valor_guardado: 2500 });
  assert.equal(alterada.statusCode, 200);
  assert.equal(alterada.json().valor_guardado, 2500);

  const lista = await pedir('GET', '/api/v1/metas?contexto=pessoal');
  assert.equal(lista.json().length, 1);
  assert.equal((await pedir('GET', '/api/v1/metas?contexto=empresa')).json().length, 0);

  // Meta de outra conta: some como se não existisse.
  metas.push({ id: '00000000-0000-4000-8000-999999999999', user_id: 'outra', contexto: 'pessoal', nome: 'Alheia', valor_alvo: 1, valor_guardado: 0 });
  assert.equal((await pedir('PATCH', '/api/v1/metas/00000000-0000-4000-8000-999999999999', { nome: 'Minha' })).statusCode, 404);
  assert.equal((await pedir('DELETE', '/api/v1/metas/00000000-0000-4000-8000-999999999999')).statusCode, 404);
  assert.equal(metas[1].nome, 'Alheia');

  assert.equal((await pedir('DELETE', `/api/v1/metas/${meta.id}`)).statusCode, 204);
  assert.equal(metas.filter(m => m.user_id === 'u').length, 0);
  await app.close();
});

test('metas: recusa valor, prazo e nome inválidos e passa do limite', async () => {
  const { app, metas, pedir } = await montar();
  const base = { contexto: 'pessoal', nome: 'Viagem', valor_alvo: 3000 };
  assert.equal((await pedir('POST', '/api/v1/metas', { ...base, valor_alvo: 0 })).statusCode, 400);
  assert.equal((await pedir('POST', '/api/v1/metas', { ...base, valor_guardado: -1 })).statusCode, 400);
  assert.equal((await pedir('POST', '/api/v1/metas', { ...base, prazo: '31/12/2027' })).statusCode, 400);
  assert.equal((await pedir('POST', '/api/v1/metas', { ...base, nome: '   ' })).statusCode, 400);
  assert.equal((await pedir('POST', '/api/v1/metas', { ...base, contexto: 'outro' })).statusCode, 400);
  assert.equal(metas.length, 0);

  for (let i = 0; i < 50; i++) metas.push({ id: `m${i}`, user_id: 'u', contexto: 'pessoal' });
  const demais = await pedir('POST', '/api/v1/metas', base);
  assert.equal(demais.statusCode, 409);
  assert.equal(demais.json().codigo, 'metas_demais');
  await app.close();
});

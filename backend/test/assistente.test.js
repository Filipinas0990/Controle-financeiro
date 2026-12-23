import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { rotasAssistente } from '../src/rotas/assistente.js';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { COOKIE_TESTE, sessoesFalsas } from './apoio.js';
import { cifrar } from '../src/cifra.js';

const CIFRA = 'ab'.repeat(32);   // CHAVE_CIFRA de teste

/* Rota do assistente com o Grok e o banco falsos. Rode com: cd api && node --test "test/*.test.js" */

const lanc = (descricao, valor) => ({ data: '2026-12-19', descricao, valor, tipo: 'saida', categoria: 'alimentacao', status: 'pago' });
const chamada = (id, lancamentos) => ({
  id, type: 'function',
  function: { name: 'propor_lancamentos', arguments: JSON.stringify({ lancamentos, aviso: '', substitui: '' }) },
});

/** Grok falso: devolve as tool_calls pedidas e guarda o último pedido. */
function grokFalso() {
  const estado = { resposta: [], pedido: null, chamadas: 0 };
  globalThis.fetch = async (url, opcoes) => {
    estado.chamadas++;
    estado.pedido = JSON.parse(opcoes.body);
    return new Response(JSON.stringify({ choices: [{ finish_reason: 'tool_calls', message: { content: '', tool_calls: estado.resposta } }], usage: { cost_in_usd_ticks: 1e7 } }), { status: 200 });
  };
  return estado;
}

/** Banco falso com o que o núcleo consulta; `gasto` = uso de IA do mês. */
function poolFalso({ gasto = 0, categorias = [], existentes = [], historico = [], conversaInicial = null } = {}) {
  let conversa = conversaInicial;
  const query = async (sql, p = []) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    // A IA da conta (xAI), com a chave cifrada como no banco de verdade (o id da conta é o dado autenticado).
    if (s.startsWith('select ia_chave, ia_provedor')) return { rows: [{ ia_chave: cifrar(CIFRA, 'xai-falsa', p[0]), ia_provedor: 'xai', ia_modelo: 'grok-4.3', ia_recursos: null }] };
    if (s.includes('from usuarios')) return { rows: [{ tipo: 'pessoal', nome: 'Filipe Oliveira' }] };
    if (s.includes('from categorias')) return { rows: categorias };
    if (s.includes('from uso_ia')) return { rows: [{ total: gasto }] };
    if (s.includes('from transacoes')) return { rows: existentes };
    if (s.startsWith('select id from conversas')) return { rows: conversa ? [conversa] : [] };
    if (s.startsWith('select * from ( select id, ordem, papel')) return { rows: historico };
    if (s.startsWith('insert into conversas')) { conversa = { id: randomUUID() }; return { rows: [] }; }
    if (s.startsWith('insert into mensagens')) return { rows: [{ id: randomUUID(), papel: p[2], texto: p[3], proposta: p[7] && JSON.parse(p[7]) }] };
    return { rows: [] };
  };
  return { query, connect: async () => ({ query, release() {} }) };
}

async function appSoDoAssistente(pool) {
  const app = Fastify({ logger: false });
  app.decorate('pool', pool);
  app.decorate('autenticar', async request => { request.user = { sub: 'u' }; });
  await app.register(async api => { await api.register(rotasAssistente, { config: { chaveCifra: CIFRA, xaiModelo: 'grok-4.3', limiteMensalUsd: 3 } }); }, { prefix: '/api/v1' });
  return app;
}

test('chamadas repetidas do Grok viram um item só', async () => {
  const grok = grokFalso();
  grok.resposta = [chamada('a', [lanc('Mercado', 45)]), chamada('b', [lanc('Mercado', 45)])];
  const app = await appSoDoAssistente(poolFalso());
  const r = await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'gastei 45 no mercado' } });
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().mensagens[1].proposta.itens.length, 1);
  await app.close();
});

test('as categorias mandadas à IA vêm do servidor (inclui as criadas da conta)', async () => {
  const grok = grokFalso();
  grok.resposta = [chamada('a', [lanc('Ração', 50)])];
  const app = await appSoDoAssistente(poolFalso({
    categorias: [{ tipo: 'saida', codigo: 'c-pet', propria: true, rotulo: 'Pet', escondida: false, criado_em: '2026-12-01' }],
  }));
  const r = await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'ração 50' } });
  assert.equal(r.statusCode, 201);
  const enumCategoria = grok.pedido.tools[0].function.parameters.properties.lancamentos.items.properties.categoria.enum;
  assert.ok(enumCategoria.includes('c-pet'));
  assert.match(grok.pedido.messages[0].content, /c-pet \(Pet\)/);
  await app.close();
});

test('conta no limite do mês: 429 limite_ia e a IA nem é chamada', async () => {
  const grok = grokFalso();
  const config = {
    duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false,
    chaveCifra: CIFRA, xaiModelo: 'grok-4.3', limiteMensalUsd: 3,
  };
  const app = await construirApp({ config, sessoes: sessoesFalsas(), pool: poolFalso({ gasto: 3.2 }), central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const token = COOKIE_TESTE;
  const r = await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'oi' }, cookies: { [COOKIE_SESSAO]: token } });
  assert.equal(r.statusCode, 429);
  assert.equal(r.json().codigo, 'limite_ia');
  assert.match(r.json().erro, /limite de uso da IA/);
  assert.equal(grok.chamadas, 0);
  await app.close();
});

test("repetidos já nascem desmarcados (num cartão de vários itens)", async () => {
  const grok = grokFalso();
  grok.resposta = [chamada("a", [lanc("Mercado", 45), lanc("Padaria", 12)])];
  const app = await appSoDoAssistente(poolFalso({ existentes: [{ tipo: "saida", data: "2026-12-19", valor: 45 }] }));
  const r = await app.inject({ method: "POST", url: "/api/v1/assistente/mensagens", payload: { texto: "fatura" } });
  const itens = r.json().mensagens[1].proposta.itens;
  assert.deepEqual(itens.map(i => [i.descricao, i.marcado, !!i.duplicado]), [["Mercado", false, true], ["Padaria", true, false]]);
  await app.close();
});

test('consultor: a IA chama duas ferramentas de leitura, recebe os resultados e responde', async () => {
  const respostas = [
    { content: '', tool_calls: [
      { id: 't1', type: 'function', function: { name: 'resumo_periodo', arguments: JSON.stringify({ de: '2026-12-01', ate: '2026-12-31' }) } },
      { id: 't2', type: 'function', function: { name: 'contas_pendentes', arguments: '{}' } },
    ] },
    { content: 'Em dezembro você gastou R$ 0,00 e não tem contas pendentes.', tool_calls: [] },
  ];
  const pedidos = [];
  globalThis.fetch = async (url, opcoes) => {
    pedidos.push(JSON.parse(opcoes.body));
    const r = respostas.shift();
    return new Response(JSON.stringify({ choices: [{ finish_reason: r.tool_calls.length ? 'tool_calls' : 'stop', message: r }], usage: {} }), { status: 200 });
  };
  const inseridas = [];
  const base = poolFalso();
  const pool = {
    connect: async () => {
      const c = await base.connect();
      return { ...c, query: async (s, p) => { if (/^\s*insert into mensagens/.test(s)) inseridas.push(p[2]); return c.query(s, p); } };
    },
    query: base.query,
  };
  const app = await appSoDoAssistente(pool);
  const r = await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'quanto gastei em dezembro?' } });
  assert.equal(r.statusCode, 201);
  assert.equal(pedidos.length, 2);
  const resultados = pedidos[1].messages.filter(m => m.role === 'tool');
  assert.deepEqual(resultados.map(m => m.tool_call_id), ['t1', 't2']);
  assert.ok(JSON.parse(resultados[0].content).periodo, resultados[0].content);
  assert.equal(r.json().mensagens[1].texto, 'Em dezembro você gastou R$ 0,00 e não tem contas pendentes.');
  assert.deepEqual(inseridas, ['usuario', 'assistente', 'ferramenta', 'ferramenta', 'assistente']);
  assert.doesNotMatch(pedidos[0].messages[0].content, /só ajuda a lançar|ainda não vê os lançamentos/);
  assert.ok(pedidos[0].tools.some(t => t.function.name === 'saldo_e_projecao'));
  await app.close();
});

test('consultas antigas voltam ao Grok resumidas (não o resultado inteiro, que fica velho e caro)', async () => {
  const grok = grokFalso();
  grok.resposta = [];
  const historico = [
    { id: 'm1', ordem: 1, papel: 'usuario', texto: 'quanto gastei?', anexos: [], chamadas: null, ferramenta_id: null, proposta: null },
    { id: 'm2', ordem: 2, papel: 'assistente', texto: '', anexos: [], chamadas: [{ id: 'c1', type: 'function', function: { name: 'buscar_lancamentos', arguments: '{}' } }], ferramenta_id: null, proposta: null },
    { id: 'm3', ordem: 3, papel: 'ferramenta', texto: JSON.stringify({ itens: 'x'.repeat(4000) }), anexos: [], chamadas: null, ferramenta_id: 'c1', proposta: null },
    { id: 'm4', ordem: 4, papel: 'assistente', texto: 'Você gastou R$ 10,00.', anexos: [], chamadas: null, ferramenta_id: null, proposta: null },
  ];
  globalThis.fetch = async (url, opcoes) => {
    grok.pedido = JSON.parse(opcoes.body);
    return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: 'ok', tool_calls: [] } }], usage: {} }), { status: 200 });
  };
  const app = await appSoDoAssistente(poolFalso({ historico, conversaInicial: { id: 'conv' } }));
  await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'e agora?' } });
  const antigo = grok.pedido.messages.find(m => m.role === 'tool' && m.tool_call_id === 'c1');
  assert.ok(antigo, 'o resultado antigo continua respondendo a chamada c1');
  assert.ok(antigo.content.length < 200, String(antigo.content.length));
  assert.match(grok.pedido.messages[0].content, /desatualizad/);
  await app.close();
});

test('na última rodada a IA não pode pedir mais consultas', async () => {
  const pedidos = [];
  const leituraCall = n => ({ id: `r${n}`, type: 'function', function: { name: 'contas_pendentes', arguments: '{}' } });
  globalThis.fetch = async (url, opcoes) => {
    const pedido = JSON.parse(opcoes.body);
    pedidos.push(pedido);
    const final = pedido.tool_choice === 'none';
    const msg = final ? { content: 'Resposta com o que já consultei.', tool_calls: [] } : { content: '', tool_calls: [leituraCall(pedidos.length)] };
    return new Response(JSON.stringify({ choices: [{ finish_reason: final ? 'stop' : 'tool_calls', message: msg }], usage: {} }), { status: 200 });
  };
  const app = await appSoDoAssistente(poolFalso());
  const r = await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'quanto devo?' } });
  assert.equal(pedidos.length, 4);
  assert.deepEqual(pedidos.map(p => p.tool_choice), ['auto', 'auto', 'auto', 'none']);
  assert.equal(r.json().mensagens[1].texto, 'Resposta com o que já consultei.');
  await app.close();
});

test('a IA é instruída a conversar como uma pessoa, não como um robô', async () => {
  const grok = grokFalso();
  grok.resposta = [];
  globalThis.fetch = async (url, opcoes) => {
    grok.pedido = JSON.parse(opcoes.body);
    return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: 'oi', tool_calls: [] } }], usage: {} }), { status: 200 });
  };
  const app = await appSoDoAssistente(poolFalso());
  await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'oi' } });
  const prompt = grok.pedido.messages[0].content;
  assert.match(prompt, /pessoa de verdade/);
  assert.match(prompt, /Jeito de falar/);
  assert.match(prompt, /Nunca invente valores/);          // o humano não pode inventar número
  assert.doesNotMatch(prompt, /curto, simpático e direto/);
  await app.close();
});

test("chama a pessoa pelo primeiro nome (só o primeiro nome vai para a IA) e usa emojis", async () => {
  let pedido;
  globalThis.fetch = async (url, opcoes) => {
    pedido = JSON.parse(opcoes.body);
    return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "oi", tool_calls: [] } }], usage: {} }), { status: 200 });
  };
  const app = await appSoDoAssistente(poolFalso());
  await app.inject({ method: "POST", url: "/api/v1/assistente/mensagens", payload: { texto: "oi" } });
  const prompt = pedido.messages[0].content;
  assert.match(prompt, /se chama Filipe\b/);
  assert.doesNotMatch(prompt, /Oliveira/);
  assert.match(prompt, /emojis/);
  await app.close();
});

test('com histórico longo e seco, um lembrete do jeito de falar vai logo antes da mensagem nova', async () => {
  let pedido;
  globalThis.fetch = async (url, opcoes) => {
    pedido = JSON.parse(opcoes.body);
    return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: 'oi', tool_calls: [] } }], usage: {} }), { status: 200 });
  };
  const historico = [
    { id: 'h1', ordem: 1, papel: 'usuario', texto: 'Quanto gastei esse mês?', anexos: [] },
    { id: 'h2', ordem: 2, papel: 'assistente', texto: 'Gastou R$ 1.031,30 esse mês.', anexos: [] },
  ];
  const app = await appSoDoAssistente(poolFalso({ historico, conversaInicial: { id: 'c1' } }));
  await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'E agora?' } });
  const msgs = pedido.messages;
  const lembrete = msgs.at(-2);
  assert.equal(msgs.at(-1).role, 'user');
  assert.equal(lembrete.role, 'system');
  assert.ok(msgs.indexOf(lembrete) > msgs.findIndex(m => m.content === 'Gastou R$ 1.031,30 esse mês.'));   // depois do histórico
  assert.match(lembrete.content, /Filipe/);
  assert.match(lembrete.content, /emoji/);
  assert.doesNotMatch(lembrete.content, /Oliveira/);
  await app.close();
});

test('lançamento e compromisso na mesma resposta viram um cartão só; só vão para a IA as ações que servem', async () => {
  const grok = grokFalso();
  grok.resposta = [
    chamada('a', [lanc('Academia', 80)]),
    { id: 'b', type: 'function', function: { name: 'propor_compromissos', arguments: JSON.stringify({
      compromissos: [{ titulo: 'Dentista', data: '2026-12-26', hora: '14:00', local: '', repetir: 'nao', lembrete: 0 }], substitui: '',
    }) } },
  ];
  const app = await appSoDoAssistente(poolFalso());
  const r = await app.inject({ method: 'POST', url: '/api/v1/assistente/mensagens', payload: { texto: 'paguei 80 na academia e dentista sexta 14h' } });
  assert.equal(r.statusCode, 201);
  const itens = r.json().mensagens[1].proposta.itens;
  assert.deepEqual(itens.map(i => [i.chave, i.acao ?? 'lancamento']), [[0, 'lancamento'], [1, 'compromisso']]);
  assert.equal(itens[1].hora, '14:00');
  const nomes = grok.pedido.tools.map(t => t.function.name);
  assert.ok(nomes.includes('propor_tarefas') && nomes.includes('propor_compromissos'));
  assert.ok(!nomes.includes('propor_metas'));   // nenhuma meta aceita número à mão nesta conta
  await app.close();
});

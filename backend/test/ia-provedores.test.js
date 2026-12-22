import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chamarIa, lerJson } from '../src/ia.js';
import { paraAnthropic, daAnthropic, custoAnthropic } from '../src/ia-anthropic.js';
import { listarModelos, modeloSugerido } from '../src/provedores-ia.js';
import { transcrever } from '../src/voz.js';

/* IA de qualquer provedor. Rode com: cd api && node --test "test/*.test.js" */

const ESQUEMA = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false };
const IMAGEM = 'data:image/png;base64,iVBORw0KGgo=';

const cfg = (provedor, modelo, recursos) => ({ ia: { provedor, chave: 'chave-de-teste-1234567890', modelo, recursos } });

/** Provedor chat/completions falso: guarda o último pedido e responde `resposta`. */
function compativelFalso(resposta = { choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }] }) {
  const estado = { url: null, pedido: null, auth: null };
  globalThis.fetch = async (url, opcoes) => {
    estado.url = String(url);
    estado.auth = opcoes.headers.Authorization;
    estado.pedido = JSON.parse(opcoes.body);
    return new Response(JSON.stringify(resposta), { status: 200 });
  };
  return estado;
}

test('paraAnthropic: system junto, imagem em base64, ferramentas e resultados no formato da Anthropic', () => {
  const params = paraAnthropic({
    temperature: 0.4,
    messages: [
      { role: 'system', content: 'Regras.' },
      { role: 'user', content: [{ type: 'text', text: 'Leia' }, { type: 'image_url', image_url: { url: IMAGEM, detail: 'high' } }] },
      { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'resumo', arguments: '{"mes":"2026-12"}' } }] },
      { role: 'tool', tool_call_id: 'c1', content: '{"total":10}' },
      { role: 'system', content: 'Lembrete de tom.' },
      { role: 'user', content: 'E agora?' },
    ],
    tools: [{ type: 'function', function: { name: 'resumo', description: 'Resumo do mês', parameters: { type: 'object', properties: {} } } }],
    tool_choice: 'none',
  }, { modelo: 'claude-opus-5-5', recursos: { esforco: true, estrutura: true } });

  assert.equal(params.model, 'claude-opus-5-5');
  assert.equal(params.system, 'Regras.\n\nLembrete de tom.');
  assert.equal(params.temperature, undefined, 'os modelos novos recusam temperatura');
  assert.deepEqual(params.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(params.fallbacks, 'default');
  assert.deepEqual(params.output_config, { effort: 'medium' });
  assert.deepEqual(params.tool_choice, { type: 'none' });
  assert.deepEqual(params.tools[0], { name: 'resumo', description: 'Resumo do mês', input_schema: { type: 'object', properties: {} } });

  assert.deepEqual(params.messages.map(m => m.role), ['user', 'assistant', 'user']);
  assert.deepEqual(params.messages[0].content[1], { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } });
  assert.deepEqual(params.messages[1].content, [{ type: 'tool_use', id: 'c1', name: 'resumo', input: { mes: '2026-12' } }]);
  // Resultado da ferramenta e a pergunta nova ficam na mesma mensagem do usuário, nessa ordem.
  assert.deepEqual(params.messages[2].content, [
    { type: 'tool_result', tool_use_id: 'c1', content: '{"total":10}' },
    { type: 'text', text: 'E agora?' },
  ]);
});

test('paraAnthropic: resposta anterior volta igual (com o raciocínio) e o esquema vai onde o modelo aceita', () => {
  const blocos = [{ type: 'thinking', thinking: '', signature: 'assinatura' }, { type: 'tool_use', id: 't1', name: 'x', input: {} }];
  const corpo = {
    messages: [
      { role: 'user', content: 'oi' },
      { role: 'assistant', content: null, tool_calls: [{ id: 't1', function: { name: 'x', arguments: '{}' } }], _blocos: blocos },
      { role: 'tool', tool_call_id: 't1', content: '{}' },
    ],
    response_format: { type: 'json_schema', json_schema: { name: 'x', strict: true, schema: ESQUEMA } },
  };
  const comEsquema = paraAnthropic(corpo, { modelo: 'claude-haiku-5-5', recursos: { estrutura: true } });
  assert.deepEqual(comEsquema.messages[1].content, blocos);
  assert.deepEqual(comEsquema.output_config, { format: { type: 'json_schema', schema: ESQUEMA } });
  assert.equal(comEsquema.system, undefined);

  const semEsquema = paraAnthropic(corpo, { modelo: 'claude-3-velho', recursos: { estrutura: false } });
  assert.equal(semEsquema.output_config, undefined, 'sem effort nem formato num modelo que não aceita');
  assert.match(semEsquema.system, /JSON Schema/);
});

test('daAnthropic: ferramentas viram tool_calls, guarda os blocos e calcula o custo', () => {
  const r = daAnthropic({
    stop_reason: 'tool_use',
    content: [{ type: 'text', text: 'Vou ver.' }, { type: 'tool_use', id: 't1', name: 'resumo', input: { mes: '2026-12' } }],
    usage: { input_tokens: 1_000_000, output_tokens: 100_000 },
  }, 'claude-opus-5-5');
  assert.equal(r.escolha.finish_reason, 'tool_calls');
  assert.equal(r.escolha.message.content, 'Vou ver.');
  assert.deepEqual(r.escolha.message.tool_calls, [{ id: 't1', type: 'function', function: { name: 'resumo', arguments: '{"mes":"2026-12"}' } }]);
  assert.equal(r.escolha.message._blocos.length, 2);
  assert.equal(r.custoUsd, 4 + 2);   // US$ 4 por milhão de entrada + US$ 20 por milhão de saída
  assert.equal(r.tokens, 1_100_000);

  assert.equal(custoAnthropic('claude-haiku-5-5', { input_tokens: 1_000_000, output_tokens: 0 }), 0.5, 'acima de 100 mil tokens o Haiku 5.5 custa mais');
  assert.equal(custoAnthropic('claude-haiku-5-5', { input_tokens: 50_000, output_tokens: 0 }), 0.005);
  assert.equal(custoAnthropic('modelo-desconhecido', { input_tokens: 1 }), null);
});

/** Resposta em stream (SSE) da Anthropic com um bloco de texto. */
function sseAnthropic(texto, { modelo = 'claude-haiku-5-5', parada = 'end_turn' } = {}) {
  const ev = (tipo, dados) => `event: ${tipo}\ndata: ${JSON.stringify({ type: tipo, ...dados })}\n\n`;
  return [
    ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: modelo, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 2000, output_tokens: 1 } } }),
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: texto } }),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', { delta: { stop_reason: parada, stop_sequence: null }, usage: { output_tokens: 100 } }),
    ev('message_stop', {}),
  ].join('');
}

test('chamarIa (Claude): pede pelo SDK com a chave da conta, fallback e formato; devolve no formato de sempre', async () => {
  const pedidos = [];
  globalThis.fetch = async (url, opcoes) => {
    const cabecalhos = new Headers(opcoes.headers);
    pedidos.push({ url: String(url), chave: cabecalhos.get('authorization'), beta: cabecalhos.get('anthropic-beta'), corpo: JSON.parse(opcoes.body) });
    return new Response(sseAnthropic('{"ok":true}'), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  const r = await chamarIa(cfg('anthropic', 'claude-haiku-5-5', { imagem: true, estrutura: true, esforco: true }), {
    temperature: 0,
    messages: [{ role: 'system', content: 'Leia o extrato.' }, { role: 'user', content: [{ type: 'text', text: 'extrato' }, { type: 'image_url', image_url: { url: IMAGEM } }] }],
    response_format: { type: 'json_schema', json_schema: { name: 'extrato', strict: true, schema: ESQUEMA } },
  }, { maxTokens: 32_000 });

  assert.equal(pedidos.length, 1);
  assert.match(pedidos[0].url, /^https:\/\/api\.anthropic\.com\/v1\/messages/);
  assert.equal(pedidos[0].chave, 'Bearer chave-de-teste-1234567890');
  assert.match(pedidos[0].beta, /server-side-fallback-2026-07-01/);
  const corpo = pedidos[0].corpo;
  assert.equal(corpo.stream, true);
  assert.equal(corpo.max_tokens, 32_000);
  assert.equal(corpo.fallbacks, 'default');
  assert.equal(corpo.system, 'Leia o extrato.');
  assert.deepEqual(corpo.output_config, { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA } });
  assert.equal(corpo.temperature, undefined);
  assert.equal(corpo.messages[0].content[1].type, 'image');

  assert.equal(r.escolha.finish_reason, 'stop');
  assert.deepEqual(lerJson(r.escolha.message.content), { ok: true });
  assert.equal(r.tokens, 2100);
  assert.ok(Math.abs(r.custoUsd - (2000 * 0.10 + 100 * 0.50) / 1e6) < 1e-12);
});

test('chamarIa (Claude): recusa e chave recusada viram mensagens em português', async () => {
  globalThis.fetch = async () => new Response(sseAnthropic('', { parada: 'refusal' }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  await assert.rejects(chamarIa(cfg('anthropic', 'claude-opus-5-5', {}), { messages: [{ role: 'user', content: 'x' }] }),
    e => e.codigo === 'ia_recusou');

  globalThis.fetch = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), { status: 401, headers: { 'content-type': 'application/json' } });
  await assert.rejects(chamarIa(cfg('anthropic', 'claude-opus-5-5', {}), { messages: [{ role: 'user', content: 'x' }] }),
    e => e.codigo === 'ia_chave' && /Anthropic/.test(e.message));
});

test('chamarIa (compatíveis): endereço de cada provedor; sem esquema, o JSON vai nas instruções', async () => {
  const corpo = {
    temperature: 0,
    messages: [{ role: 'system', content: 'Regras.' }, { role: 'assistant', content: 'x', _blocos: [{ type: 'text' }] }, { role: 'user', content: 'extrato' }],
    response_format: { type: 'json_schema', json_schema: { name: 'extrato', strict: true, schema: ESQUEMA } },
  };

  let f = compativelFalso();
  await chamarIa(cfg('gemini', 'gemini-2.5-flash', { imagem: true, estrutura: false }), corpo);
  assert.equal(f.url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(f.auth, 'Bearer chave-de-teste-1234567890');
  assert.equal(f.pedido.model, 'gemini-2.5-flash');
  assert.equal(f.pedido.response_format, undefined);
  assert.match(f.pedido.messages[0].content, /JSON Schema/);
  assert.ok(f.pedido.messages.every(m => !('_blocos' in m)), '_blocos é só do Claude');

  f = compativelFalso();
  await chamarIa(cfg('deepseek', 'deepseek-chat', { imagem: false, estrutura: false }), corpo);
  assert.equal(f.url, 'https://api.deepseek.com/chat/completions');
  assert.deepEqual(f.pedido.response_format, { type: 'json_object' });

  f = compativelFalso();
  await chamarIa(cfg('openai', 'gpt-5-mini', { imagem: true, estrutura: true }), corpo);
  assert.equal(f.pedido.response_format.type, 'json_schema');
  assert.equal(f.pedido.temperature, undefined, 'os modelos de raciocínio da OpenAI só aceitam a temperatura padrão');

  f = compativelFalso({ choices: [{ message: { content: '{}' } }], usage: { cost: 0.0123, total_tokens: 50 } });
  const r = await chamarIa(cfg('openrouter', 'google/gemini-2.5-flash', { imagem: true, estrutura: false }), corpo);
  assert.deepEqual(f.pedido.usage, { include: true });
  assert.equal(r.custoUsd, 0.0123);
});

test('chamarIa: modelo sem visão recusa imagem antes de gastar', async () => {
  const f = compativelFalso();
  f.url = null;
  await assert.rejects(chamarIa(cfg('deepseek', 'deepseek-chat', { imagem: false }), {
    messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: IMAGEM } }] }],
  }), e => e.codigo === 'ia_sem_imagem');
  assert.equal(f.url, null, 'não chamou o provedor');
});

test('lerJson: aceita bloco de código e texto em volta', () => {
  assert.deepEqual(lerJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(lerJson('Aqui está: {"a":{"b":2}} pronto.'), { a: { b: 2 } });
  assert.throws(() => lerJson('sem json'));
});

test('listarModelos: Claude pelo SDK, com o que cada modelo aceita', async () => {
  const urls = [];
  globalThis.fetch = async (url, opcoes) => {
    urls.push([String(url), new Headers(opcoes.headers).get('authorization')]);
    return new Response(JSON.stringify({
      data: [
        { type: 'model', id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', created_at: '2026-01-01T00:00:00Z',
          capabilities: { image_input: { supported: true }, structured_outputs: { supported: true }, effort: { supported: true, medium: { supported: true } } } },
        { type: 'model', id: 'claude-antigo', display_name: 'Antigo', created_at: '2024-01-01T00:00:00Z', capabilities: null },
      ],
      has_more: false, first_id: 'claude-opus-5-5', last_id: 'claude-antigo',
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const modelos = await listarModelos('anthropic', 'sk-ant-teste', null);
  assert.match(urls[0][0], /^https:\/\/api\.anthropic\.com\/v1\/models/);
  assert.equal(urls[0][1], 'Bearer sk-ant-teste');
  assert.deepEqual(modelos, [
    { id: 'claude-antigo', recursos: { imagem: true, estrutura: false, esforco: false } },
    { id: 'claude-opus-5-5', recursos: { imagem: true, estrutura: true, esforco: true } },
  ]);
  assert.equal(modeloSugerido('anthropic', modelos.map(m => m.id)), 'claude-opus-5-5');

  globalThis.fetch = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'x' } }), { status: 401, headers: { 'content-type': 'application/json' } });
  await assert.rejects(listarModelos('anthropic', 'sk-ant-errada', null), e => e.codigo === 'chave_recusada');
});

test('listarModelos: OpenRouter confere a chave em /key e diz quem lê imagem; Gemini sem "models/"', async () => {
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(String(url));
    if (String(url).endsWith('/key')) return new Response('{"data":{}}', { status: 200 });
    return new Response(JSON.stringify({ data: [
      { id: 'openai/gpt-5-mini', architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
      { id: 'deepseek/deepseek-chat', architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
      { id: 'black-forest-labs/flux', architecture: { input_modalities: ['text'], output_modalities: ['image'] } },
    ] }), { status: 200 });
  };
  const rota = await listarModelos('openrouter', 'sk-or-teste', null);
  assert.deepEqual(urls, ['https://openrouter.ai/api/v1/key', 'https://openrouter.ai/api/v1/models']);
  assert.deepEqual(rota.map(m => [m.id, m.recursos.imagem]), [['deepseek/deepseek-chat', false], ['openai/gpt-5-mini', true]]);

  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ id: 'models/gemini-2.5-flash' }, { id: 'models/text-embedding-004' }, { id: 'models/imagen-4' }] }), { status: 200 });
  assert.deepEqual((await listarModelos('gemini', 'AIza-teste', null)).map(m => m.id), ['gemini-2.5-flash']);
});

test('transcrever: só quem ouve áudio; OpenAI no endereço dela', async () => {
  await assert.rejects(transcrever(cfg('anthropic', 'claude-opus-5-5', {}), Buffer.from('x')), e => e.codigo === 'voz_sem_suporte' && /xAI/.test(e.message));
  let url = null;
  globalThis.fetch = async u => { url = String(u); return new Response('{"text":" gastei 10 "}', { status: 200 }); };
  const r = await transcrever(cfg('openai', 'gpt-5-mini', {}), Buffer.from('x'));
  assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
  assert.equal(r.texto, 'gastei 10');
  assert.equal(r.custoUsd, null);
});

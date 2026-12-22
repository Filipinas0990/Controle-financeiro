import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  montarArgsClaudeCli,
  ambienteClaudeCli,
  extrairCota,
  paraEntradaClaudeCli,
  lerStreamClaudeCli,
  daSaidaClaudeCli,
  chamarClaudeCli,
  verificarTokenClaudeCli,
} from '../src/ia-claude-cli.js';
import { listarModelos, modeloSugerido, provedoresPublicos } from '../src/provedores-ia.js';
import { iaDaConta } from '../src/chave-ia.js';
import { cifrar } from '../src/cifra.js';
import { registrarUso, tokensDoMes, salvarCotaIa } from '../src/uso-ia.js';
import { lerJson } from '../src/ia.js';

const TOKEN = `sk-ant-oat01-${'A1b2C3d4'.repeat(10)}`;
const CIFRA = 'ab'.repeat(32);
const IMAGEM = 'data:image/png;base64,iVBORw0KGgo=';
const ESQUEMA = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false };

test('provedor claude_cli é separado de anthropic e aparece como modo cli', async () => {
  const lista = provedoresPublicos();
  const api = lista.find(p => p.id === 'anthropic');
  const cli = lista.find(p => p.id === 'claude_cli');
  assert.ok(api && api.modo === 'chave' && api.custoConhecido === true);
  assert.ok(cli && cli.modo === 'cli' && cli.custoConhecido === false && cli.ouveAudio === false && cli.leImagem === true);
  assert.equal(cli.prefixo, 'sk-ant-oat');

  const modelos = await listarModelos('claude_cli', TOKEN, null);
  assert.deepEqual(modelos.map(m => m.id), ['haiku', 'opus', 'sonnet']);
  assert.equal(modeloSugerido('claude_cli', modelos.map(m => m.id)), 'sonnet');
});

test('montarArgsClaudeCli usa isolamento seguro e nunca usa --bare', () => {
  const args = montarArgsClaudeCli({ modelo: 'sonnet', systemPrompt: 'Regras', schema: ESQUEMA });
  assert.ok(args.includes('-p'));
  assert.ok(args.includes('--restricted'));
  assert.ok(args.includes('--strict-mcp-config'));
  assert.ok(args.includes('--disable-slash-commands'));
  assert.ok(args.includes('--no-session-persistence'));
  assert.ok(!args.includes('--bare'), '--bare desabilita OAuth');
  const idxTools = args.indexOf('--tools');
  assert.equal(args[idxTools + 1], '');
  assert.equal(args[args.indexOf('--model') + 1], 'sonnet');
  assert.equal(args[args.indexOf('--input-format') + 1], 'stream-json');
  assert.equal(args[args.indexOf('--output-format') + 1], 'stream-json');
  assert.deepEqual(JSON.parse(args[args.indexOf('--json-schema') + 1]), ESQUEMA);
});

test('ambienteClaudeCli isola o token e não vaza segredos do servidor', () => {
  const env = ambienteClaudeCli(TOKEN, '/tmp/cf-iso', {
    PATH: '/usr/bin',
    LANG: 'pt_BR.UTF-8',
    DATABASE_URL: 'postgres://segredo',
    JWT_SECRET: 'jwt-secreto',
    CHAVE_CIFRA: CIFRA,
    ANTHROPIC_API_KEY: 'sk-ant-api-vazado',
    TELEGRAM_BOT_TOKEN: 'bot-segredo',
  });
  assert.equal(env.CLAUDE_CODE_OAUTH_TOKEN, TOKEN);
  assert.equal(env.HOME, '/tmp/cf-iso');
  assert.equal(env.PATH, '/usr/bin');
  assert.equal(env.DATABASE_URL, undefined);
  assert.equal(env.JWT_SECRET, undefined);
  assert.equal(env.CHAVE_CIFRA, undefined);
  assert.equal(env.ANTHROPIC_API_KEY, undefined);
  assert.equal(env.TELEGRAM_BOT_TOKEN, undefined);
});

test('extrairCota normaliza unifiedWindows em usadoPct, restantePct e renovaEm', () => {
  const agora = new Date('2026-12-22T17:00:00.000Z');
  const cota = extrairCota({
    status: 'allowed',
    unifiedWindows: {
      five_hour: { utilization: 0.37, resetsAt: 1798000000 },
      seven_day: { utilization: 0.12, resetsAt: '2026-12-29T12:00:00.000Z' },
    },
  }, agora);
  assert.equal(cota.status, 'allowed');
  assert.equal(cota.atualizadoEm, '2026-12-22T17:00:00.000Z');
  assert.deepEqual(cota.janelas.five_hour, {
    usadoPct: 37,
    restantePct: 63,
    renovaEm: new Date(1798000000 * 1000).toISOString(),
  });
  assert.deepEqual(cota.janelas.seven_day, {
    usadoPct: 12,
    restantePct: 88,
    renovaEm: '2026-12-29T12:00:00.000Z',
  });
});

test('paraEntradaClaudeCli preserva imagens base64 no stream-json e histórico', () => {
  const entrada = paraEntradaClaudeCli({
    messages: [
      { role: 'system', content: 'Você é um assistente.' },
      { role: 'user', content: 'Oi' },
      { role: 'assistant', content: 'Olá!' },
      { role: 'user', content: [{ type: 'text', text: 'Leia esta nota' }, { type: 'image_url', image_url: { url: IMAGEM } }] },
    ],
    response_format: { type: 'json_schema', json_schema: { name: 'extrato', schema: ESQUEMA } },
  });
  assert.equal(entrada.modo, 'json');
  assert.equal(entrada.systemPrompt, 'Você é um assistente.');
  assert.deepEqual(entrada.schema, ESQUEMA);
  const payload = JSON.parse(entrada.entradaJson);
  assert.equal(payload.type, 'user');
  assert.match(payload.message.content[0].text, /Histórico recente/);
  assert.deepEqual(payload.message.content[2], {
    type: 'image',
    source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' },
  });
});

test('chamarClaudeCli: extrai structured_output (extrato), tokens e cota sem custoUsd', async () => {
  const stream = [
    JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', unifiedWindows: { five_hour: { utilization: 0.25, resetsAt: 1798000000 } } } }),
    JSON.stringify({ type: 'result', is_error: false, structured_output: { ok: true }, usage: { input_tokens: 1000, output_tokens: 250, cache_creation_input_tokens: 50, cache_read_input_tokens: 5000 } }),
  ].join('\n');

  const r = await chamarClaudeCli(
    { ia: { provedor: 'claude_cli', chave: TOKEN, modelo: 'sonnet' }, claudeCliBin: 'claude' },
    {
      messages: [{ role: 'system', content: 'Leia.' }, { role: 'user', content: 'extrato' }],
      response_format: { type: 'json_schema', json_schema: { name: 'extrato', schema: ESQUEMA } },
    },
    {
      textos: { demorou: 'demorou', falhou: 'falhou' },
      executar: async ({ token, args }) => {
        assert.equal(token, TOKEN);
        assert.ok(args.includes('--json-schema'));
        return { codigo: 0, stdout: stream, stderr: '' };
      },
    },
  );
  assert.equal(r.custoUsd, null);
  assert.equal(r.tokens, 1300);
  assert.deepEqual(lerJson(r.escolha.message.content), { ok: true });
  assert.equal(r.cota.janelas.five_hour.restantePct, 75);
});

test('daSaidaClaudeCli: emula tool_calls e ignora ferramentas desconhecidas', () => {
  const stream = [
    JSON.stringify({
      type: 'result',
      is_error: false,
      structured_output: {
        texto: 'Vou consultar seu mês.',
        chamadas: [
          { nome: 'resumo_periodo', argumentos_json: '{"de":"2026-12-01","ate":"2026-12-31"}' },
          { nome: 'ferramenta_inventada', argumentos_json: '{}' },
        ],
      },
      usage: { input_tokens: 400, output_tokens: 100 },
    }),
  ].join('\n');
  const parsed = lerStreamClaudeCli(stream);
  const r = daSaidaClaudeCli(parsed, 'tools', new Set(['resumo_periodo']));
  assert.equal(r.escolha.finish_reason, 'tool_calls');
  assert.equal(r.escolha.message.content, 'Vou consultar seu mês.');
  assert.equal(r.escolha.message.tool_calls.length, 1);
  assert.equal(r.escolha.message.tool_calls[0].function.name, 'resumo_periodo');
  assert.deepEqual(JSON.parse(r.escolha.message.tool_calls[0].function.arguments), { de: '2026-12-01', ate: '2026-12-31' });
});

test('chamarClaudeCli e verificarTokenClaudeCli tratam erros em português', async () => {
  const baseCfg = { ia: { provedor: 'claude_cli', chave: TOKEN, modelo: 'haiku' }, claudeCliBin: 'claude' };
  const textos = { demorou: 'Demorou demais', falhou: 'Falhou' };

  await assert.rejects(
    chamarClaudeCli(baseCfg, { messages: [{ role: 'user', content: 'oi' }] }, {
      textos,
      executar: async () => { throw Object.assign(new Error('nope'), { code: 'ENOENT' }); },
    }),
    e => e.statusCode === 503 && e.codigo === 'cli_indisponivel',
  );

  await assert.rejects(
    chamarClaudeCli(baseCfg, { messages: [{ role: 'user', content: 'oi' }] }, {
      textos,
      executar: async () => ({ codigo: 1, stdout: '', stderr: '401 invalid oauth token' }),
    }),
    e => e.statusCode === 502 && e.codigo === 'ia_chave',
  );

  await assert.rejects(
    chamarClaudeCli(baseCfg, { messages: [{ role: 'user', content: 'oi' }] }, {
      textos,
      executar: async () => ({ codigo: 1, stdout: '', stderr: 'usage limit reached' }),
    }),
    e => e.statusCode === 503 && e.codigo === 'ia_ocupada',
  );

  await assert.rejects(
    verificarTokenClaudeCli(TOKEN, {
      executar: async () => ({ codigo: 1, stdout: '', stderr: 'not logged in' }),
    }),
    e => e.statusCode === 400 && e.codigo === 'chave_recusada',
  );
});

test('iaDaConta: claude_cli ignora limite mensal em dólares (XAI_LIMITE_MENSAL_USD)', async () => {
  const consultas = [];
  const pool = {
    query: async sql => {
      consultas.push(sql);
      if (sql.includes('ia_chave')) {
        return { rows: [{ ia_chave: cifrar(CIFRA, TOKEN, 'u1'), ia_provedor: 'claude_cli', ia_modelo: 'sonnet', ia_recursos: null }] };
      }
      return { rows: [{ total: 999 }] };
    },
  };
  const cfg = await iaDaConta(pool, { chaveCifra: CIFRA, limiteMensalUsd: 1 }, 'u1');
  assert.equal(cfg.ia.provedor, 'claude_cli');
  assert.equal(cfg.ia.modelo, 'sonnet');
  assert.equal(consultas.some(q => q.includes('from uso_ia')), false, 'não deve consultar limite USD para claude_cli');
});

test('registrarUso, tokensDoMes e salvarCotaIa persistem tokens e cota sem exigir custoUsd', async () => {
  const chamadas = [];
  const pool = {
    query: async (sql, params) => {
      chamadas.push([sql, params]);
      if (sql.includes('sum(tokens)')) return { rows: [{ total: '12345' }] };
      return { rows: [] };
    },
  };
  await registrarUso(pool, 'u1', 'assistente', null, 1500);
  assert.equal(chamadas.length, 1);
  assert.match(chamadas[0][0], /tokens/);
  assert.deepEqual(chamadas[0][1], ['u1', 'assistente', null, 1500]);

  assert.equal(await tokensDoMes(pool, 'u1'), 12345);

  const cota = { status: 'allowed', atualizadoEm: '2026-12-22T17:00:00.000Z', janelas: { five_hour: { usadoPct: 20, restantePct: 80, renovaEm: null } } };
  await salvarCotaIa(pool, 'u1', cota);
  assert.match(chamadas.at(-1)[0], /update usuarios set ia_cota/);
  assert.deepEqual(JSON.parse(chamadas.at(-1)[1][0]), cota);
});

import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { erroHttp } from './util.js';

/* ------------------------------------------------------------------ *
 *  Claude CLI (token OAuth da assinatura via binário oficial `claude`)
 *
 *  Em vez de chamar api.anthropic.com com o token OAuth (o que a
 *  Anthropic bloqueia e proíbe nos Termos de Serviço), este adaptador
 *  invoca o binário oficial não modificado `claude` em modo headless,
 *  passando CLAUDE_CODE_OAUTH_TOKEN num ambiente isolado:
 *    - --tools ""                zero ferramentas built-in (sem Bash/Read/Edit)
 *    - --restricted              ignora settings locais e bloqueia execução
 *    - --strict-mcp-config       nenhum servidor MCP externo
 *    - --disable-slash-commands  nenhuma skill/comando
 *    - --no-session-persistence  não grava sessão no disco
 *    - NÃO usa --bare, pois --bare desabilita autenticação OAuth.
 *
 *  Imagens chegam em base64 pelo --input-format stream-json (sem gravar
 *  arquivos no disco). A saída vem em --output-format stream-json, o que
 *  também captura `rate_limit_event` para mostrar quanto ainda falta da
 *  cota da assinatura (janelas de 5h e 7 dias).
 * ------------------------------------------------------------------ */

const TEMPO_LIMITE_PING_MS = 30_000;
const JANELAS_CONHECIDAS = ['five_hour', 'seven_day', 'seven_day_sonnet', 'seven_day_opus'];

/** Argumentos fixos e seguros para o binário `claude`. */
export function montarArgsClaudeCli({ modelo, systemPrompt, schema }) {
  const args = [
    '-p',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--verbose',
    '--model', modelo,
    '--tools', '',
    '--restricted',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
  ];
  if (systemPrompt) args.push('--system-prompt', systemPrompt);
  if (schema) args.push('--json-schema', JSON.stringify(schema));
  return args;
}

/** Ambiente isolado: não vaza DATABASE_URL, JWT_SECRET, CHAVE_CIFRA nem ANTHROPIC_API_KEY. */
export function ambienteClaudeCli(token, homeTmp, baseEnv = process.env) {
  const env = {
    HOME: homeTmp,
    TMPDIR: homeTmp,
    TERM: 'dumb',
    CLAUDE_CODE_OAUTH_TOKEN: token,
  };
  for (const chave of ['PATH', 'LANG', 'LC_ALL']) {
    if (baseEnv[chave]) env[chave] = baseEnv[chave];
  }
  return env;
}

const pct = valor => {
  const n = Number(valor);
  if (!Number.isFinite(n)) return null;
  const inteiro = n <= 1 ? n * 100 : n;
  return Math.max(0, Math.min(100, Math.round(inteiro)));
};

const isoDe = valor => {
  if (valor == null) return null;
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    const ms = valor > 1e12 ? valor : valor * 1000;
    return new Date(ms).toISOString();
  }
  const d = new Date(String(valor));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/** Normaliza um `rate_limit_event` do CLI em { status, atualizadoEm, janelas }. */
export function extrairCota(rateLimitInfo, agora = new Date()) {
  if (!rateLimitInfo || typeof rateLimitInfo !== 'object') return null;
  const janelas = {};
  const unificadas = rateLimitInfo.unifiedWindows;
  if (unificadas && typeof unificadas === 'object') {
    for (const [nome, dados] of Object.entries(unificadas)) {
      if (!JANELAS_CONHECIDAS.includes(nome) && !dados?.utilization && dados?.utilization !== 0) continue;
      const usadoPct = pct(dados?.utilization ?? dados?.used_percentage);
      if (usadoPct == null) continue;
      janelas[nome] = {
        usadoPct,
        restantePct: 100 - usadoPct,
        renovaEm: isoDe(dados?.resetsAt ?? dados?.resets_at),
      };
    }
  } else if (rateLimitInfo.rateLimitType && (rateLimitInfo.utilization != null || rateLimitInfo.used_percentage != null)) {
    const usadoPct = pct(rateLimitInfo.utilization ?? rateLimitInfo.used_percentage);
    if (usadoPct != null) {
      janelas[rateLimitInfo.rateLimitType] = {
        usadoPct,
        restantePct: 100 - usadoPct,
        renovaEm: isoDe(rateLimitInfo.resetsAt ?? rateLimitInfo.resets_at),
      };
    }
  }
  if (!Object.keys(janelas).length) return null;
  return {
    status: String(rateLimitInfo.status || 'allowed'),
    atualizadoEm: agora.toISOString(),
    janelas,
  };
}

/** Soma de tokens consumidos no turno (evita inflar com cache_read). */
export function tokensDaResposta(uso) {
  if (!uso || typeof uso !== 'object') return 0;
  const entrada = Number(uso.input_tokens) || 0;
  const saida = Number(uso.output_tokens) || 0;
  const criacaoCache = Number(uso.cache_creation_input_tokens) || 0;
  return Math.max(0, Math.round(entrada + saida + criacaoCache));
}

const textoDe = conteudo => (Array.isArray(conteudo)
  ? conteudo.filter(p => p?.type === 'text').map(p => p.text).join('\n')
  : String(conteudo ?? ''));

function blocosDoUsuario(conteudo) {
  if (!Array.isArray(conteudo)) return [{ type: 'text', text: String(conteudo ?? '') || '…' }];
  const blocos = [];
  for (const parte of conteudo) {
    if (parte?.type === 'text' && parte.text) blocos.push({ type: 'text', text: parte.text });
    if (parte?.type === 'image_url') {
      const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(parte.image_url?.url ?? '');
      if (m) blocos.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
    }
  }
  return blocos.length ? blocos : [{ type: 'text', text: '…' }];
}

/** Esquema usado para emular tool calling no CLI (sem expor ferramentas do sistema). */
function esquemaComFerramentas() {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['texto', 'chamadas'],
    properties: {
      texto: {
        type: 'string',
        description: 'Mensagem em português para o usuário. Quando chamar ferramentas de leitura, pode ficar "".',
      },
      chamadas: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['nome', 'argumentos_json'],
          properties: {
            nome: { type: 'string' },
            argumentos_json: { type: 'string', description: 'Objeto JSON válido com os argumentos da ferramenta.' },
          },
        },
      },
    },
  };
}

function instrucoesFerramentas(tools, toolChoice) {
  if (toolChoice === 'none') {
    return 'Não chame nenhuma ferramenta nesta resposta: devolva "chamadas": [] e escreva a resposta completa em "texto".';
  }
  const lista = tools.map(t => {
    const f = t.function;
    return `- ${f.name}: ${f.description}\n  Parâmetros (JSON Schema): ${JSON.stringify(f.parameters)}`;
  }).join('\n');
  return [
    'Você não tem ferramentas nativas habilitadas. Para usar as ferramentas do app, preencha o campo "chamadas" no JSON de saída.',
    'Cada item de "chamadas" tem "nome" (exatamente um dos nomes abaixo) e "argumentos_json" (uma string JSON válida seguindo o esquema).',
    'Quando for responder normalmente ao usuário sem chamar ferramenta, devolva "chamadas": [] e a resposta em "texto".',
    'Quando chamar propor_lancamentos, escreva também uma frase curta e natural em "texto".',
    '',
    'Ferramentas disponíveis:',
    lista,
  ].join('\n');
}

/** Converte um pedido chat/completions em { systemPrompt, mensagemUsuario, schema, modo }. */
export function paraEntradaClaudeCli(corpo) {
  const sistema = [];
  const mensagens = corpo.messages ?? [];

  let ultimaUsuario = -1;
  for (let i = mensagens.length - 1; i >= 0; i--) {
    if (mensagens[i]?.role === 'user') { ultimaUsuario = i; break; }
  }

  const historico = [];
  for (let i = 0; i < mensagens.length; i++) {
    const m = mensagens[i];
    if (m.role === 'system') {
      const t = textoDe(m.content).trim();
      if (t) sistema.push(t);
    } else if (i === ultimaUsuario) {
      continue;
    } else if (m.role === 'user') {
      historico.push(`Usuário: ${textoDe(m.content).trim() || '(mensagem vazia)'}`);
    } else if (m.role === 'assistant') {
      const t = textoDe(m.content).trim();
      if (t) historico.push(`Assistente: ${t}`);
      for (const c of m.tool_calls ?? []) {
        historico.push(`Assistente [chamou ${c.function?.name} id=${c.id}]: ${c.function?.arguments ?? '{}'}`);
      }
    } else if (m.role === 'tool') {
      historico.push(`Resultado da ferramenta [${m.tool_call_id}]: ${String(m.content ?? '')}`);
    }
  }

  const blocos = ultimaUsuario >= 0 ? blocosDoUsuario(mensagens[ultimaUsuario].content) : [{ type: 'text', text: '(começo da conversa)' }];
  if (historico.length) {
    blocos.unshift({
      type: 'text',
      text: `Histórico recente da conversa:\n${historico.join('\n\n')}\n\n---\nNova mensagem do usuário:`,
    });
  }

  const temTools = Array.isArray(corpo.tools) && corpo.tools.length > 0;
  let schema = null;
  let modo = 'texto';
  if (temTools) {
    sistema.push(instrucoesFerramentas(corpo.tools, corpo.tool_choice));
    schema = esquemaComFerramentas();
    modo = corpo.tool_choice === 'none' ? 'tools_sem_chamada' : 'tools';
  } else if (corpo.response_format?.type === 'json_schema' && corpo.response_format.json_schema?.schema) {
    schema = corpo.response_format.json_schema.schema;
    modo = 'json';
  }

  return {
    systemPrompt: sistema.join('\n\n'),
    entradaJson: JSON.stringify({ type: 'user', message: { role: 'user', content: blocos } }),
    schema,
    modo,
  };
}

/** Lê linhas NDJSON do stdout do CLI (`--output-format stream-json`). */
export function lerStreamClaudeCli(stdout) {
  let resultado = null;
  let cota = null;
  let ultimoTexto = '';
  for (const linhaBruta of String(stdout ?? '').split('\n')) {
    const linha = linhaBruta.trim();
    if (!linha.startsWith('{')) continue;
    let ev;
    try { ev = JSON.parse(linha); } catch { continue; }
    if (ev?.type === 'rate_limit_event') {
      const nova = extrairCota(ev.rate_limit_info);
      if (nova) cota = nova;
    } else if (ev?.type === 'assistant' && Array.isArray(ev.message?.content)) {
      const t = ev.message.content.filter(b => b?.type === 'text').map(b => b.text).join('');
      if (t) ultimoTexto = t;
    } else if (ev?.type === 'result') {
      resultado = ev;
    }
  }
  return { resultado, cota, ultimoTexto };
}

/** Converte a saída do CLI no formato padrão de `chamarIa` + `cota`. */
export function daSaidaClaudeCli({ resultado, cota, ultimoTexto }, modo, nomesPermitidos = null) {
  const tokens = tokensDaResposta(resultado?.usage);
  const bruto = resultado?.structured_output ?? null;

  if (modo === 'tools' || modo === 'tools_sem_chamada') {
    let parsed = bruto;
    if (!parsed && typeof resultado?.result === 'string') {
      try { parsed = JSON.parse(resultado.result); } catch { parsed = { texto: resultado.result, chamadas: [] }; }
    }
    if (!parsed && ultimoTexto) parsed = { texto: ultimoTexto, chamadas: [] };
    const texto = String(parsed?.texto ?? resultado?.result ?? ultimoTexto ?? '').trim();
    const chamadasBrutas = modo === 'tools' && Array.isArray(parsed?.chamadas) ? parsed.chamadas : [];
    const chamadas = [];
    for (const c of chamadasBrutas) {
      const nome = String(c?.nome ?? '').trim();
      if (!nome || (nomesPermitidos && !nomesPermitidos.has(nome))) continue;
      let argsObj = {};
      if (typeof c?.argumentos_json === 'string') {
        try { argsObj = JSON.parse(c.argumentos_json || '{}') ?? {}; } catch { continue; }
      } else if (c?.argumentos_json && typeof c.argumentos_json === 'object') {
        argsObj = c.argumentos_json;
      }
      chamadas.push({
        id: `cli_${randomUUID()}`,
        type: 'function',
        function: { name: nome, arguments: JSON.stringify(argsObj) },
      });
    }
    return {
      escolha: {
        finish_reason: chamadas.length ? 'tool_calls' : 'stop',
        message: {
          content: texto,
          ...(chamadas.length && { tool_calls: chamadas }),
        },
      },
      custoUsd: null,
      tokens,
      cota,
    };
  }

  const content = modo === 'json' && bruto != null
    ? JSON.stringify(bruto)
    : String(resultado?.result ?? ultimoTexto ?? '');

  return {
    escolha: { finish_reason: 'stop', message: { content } },
    custoUsd: null,
    tokens,
    cota,
  };
}

function classificarErroCli(detalhe, t) {
  const txt = String(detalhe ?? '').toLowerCase();
  if (/unauth|invalid.*token|expired|not logged in|please run.*login|401|403|oauth|credential/.test(txt)) {
    return erroHttp(502, 'O token do Claude CLI foi recusado ou expirou. Gere outro com "claude setup-token" e atualize em Ajustes.', 'ia_chave');
  }
  if (/rate.?limit|usage.?limit|quota|too many requests|overloaded|429|529|reached your/.test(txt)) {
    return erroHttp(503, 'A cota da sua assinatura do Claude acabou por enquanto. Aguarde a renovação da janela.', 'ia_ocupada');
  }
  if (/model.*not.*found|unknown model|invalid model|404/.test(txt)) {
    return erroHttp(422, 'O modelo escolhido não está disponível na sua assinatura do Claude. Escolha outro em Ajustes.', 'ia_modelo');
  }
  return erroHttp(502, t.falhou, 'ia_indisponivel');
}

async function executarProcesso({ bin, args, entradaJson, token, tempoLimiteMs }) {
  const homeTmp = await mkdtemp(join(tmpdir(), 'cf-claude-'));
  try {
    return await new Promise((resolve, reject) => {
      const filho = spawn(bin, args, {
        cwd: homeTmp,
        env: ambienteClaudeCli(token, homeTmp),
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      let finalizado = false;

      const timer = setTimeout(() => {
        if (finalizado) return;
        finalizado = true;
        filho.kill('SIGKILL');
        const erro = new Error('timeout');
        erro.name = 'TimeoutError';
        reject(erro);
      }, tempoLimiteMs);

      filho.stdout.on('data', chunk => {
        stdout += chunk.toString('utf8');
        if (stdout.length > 20 * 1024 * 1024) {
          filho.kill('SIGKILL');
        }
      });
      filho.stderr.on('data', chunk => {
        if (stderr.length < 32_000) stderr += chunk.toString('utf8');
      });
      filho.on('error', erro => {
        if (finalizado) return;
        finalizado = true;
        clearTimeout(timer);
        reject(erro);
      });
      filho.on('close', codigo => {
        if (finalizado) return;
        finalizado = true;
        clearTimeout(timer);
        resolve({ codigo, stdout, stderr });
      });

      filho.stdin.end(`${entradaJson}\n`);
    });
  } finally {
    await rm(homeTmp, { recursive: true, force: true }).catch(() => {});
  }
}

/** Um pedido ao binário oficial do Claude Code CLI usando o token OAuth da conta. */
export async function chamarClaudeCli(cfg, corpo, { log, tempoLimiteMs = 150_000, textos: t, executar = executarProcesso }) {
  const { chave, modelo } = cfg.ia;
  const bin = cfg.claudeCliBin || 'claude';
  const { systemPrompt, entradaJson, schema, modo } = paraEntradaClaudeCli(corpo);
  const args = montarArgsClaudeCli({ modelo, systemPrompt, schema });
  const nomesPermitidos = Array.isArray(corpo.tools) && corpo.tools.length
    ? new Set(corpo.tools.map(tool => tool?.function?.name).filter(Boolean))
    : null;

  let saida;
  try {
    saida = await executar({ bin, args, entradaJson, token: chave, tempoLimiteMs });
  } catch (falha) {
    if (falha?.code === 'ENOENT') {
      log?.warn({ bin }, 'Binário do Claude CLI não encontrado');
      throw erroHttp(503, 'O Claude Code CLI não está instalado neste servidor.', 'cli_indisponivel');
    }
    if (falha?.name === 'TimeoutError') {
      log?.warn({ provedor: 'claude_cli', modelo }, 'Claude CLI demorou demais');
      throw erroHttp(502, t.demorou, 'ia_indisponivel');
    }
    log?.warn({ provedor: 'claude_cli', erro: falha?.code || falha?.name }, 'Falha ao iniciar o Claude CLI');
    throw erroHttp(502, t.falhou, 'ia_indisponivel');
  }

  const parsed = lerStreamClaudeCli(saida.stdout);
  if (saida.codigo !== 0 || parsed.resultado?.is_error) {
    const detalhe = parsed.resultado?.result || parsed.resultado?.error || saida.stderr || '';
    log?.warn({ provedor: 'claude_cli', codigo: saida.codigo, motivo: String(detalhe).slice(0, 300) }, 'Claude CLI recusou o pedido');
    throw classificarErroCli(detalhe, t);
  }

  return daSaidaClaudeCli(parsed, modo, nomesPermitidos);
}

/** Confere se o token OAuth funciona no binário oficial e já tenta capturar a cota inicial. */
export async function verificarTokenClaudeCli(token, { claudeCliBin = 'claude', log, executar = executarProcesso } = {}) {
  const args = montarArgsClaudeCli({ modelo: 'haiku', systemPrompt: 'Responda apenas: ok', schema: null });
  const entradaJson = JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'ok' }] } });
  let saida;
  try {
    saida = await executar({ bin: claudeCliBin, args, entradaJson, token, tempoLimiteMs: TEMPO_LIMITE_PING_MS });
  } catch (falha) {
    if (falha?.code === 'ENOENT') {
      throw erroHttp(503, 'O Claude Code CLI não está instalado neste servidor.', 'cli_indisponivel');
    }
    if (falha?.name === 'TimeoutError') {
      throw erroHttp(502, 'O Claude CLI demorou demais para validar o token. Tente de novo.', 'ia_indisponivel');
    }
    log?.warn({ provedor: 'claude_cli', erro: falha?.code || falha?.name }, 'Falha ao validar token do Claude CLI');
    throw erroHttp(502, 'Não deu para validar o token do Claude CLI agora.', 'ia_indisponivel');
  }

  const parsed = lerStreamClaudeCli(saida.stdout);
  if (saida.codigo !== 0 || parsed.resultado?.is_error) {
    const detalhe = parsed.resultado?.result || parsed.resultado?.error || saida.stderr || '';
    log?.warn({ provedor: 'claude_cli', codigo: saida.codigo, motivo: String(detalhe).slice(0, 300) }, 'Token do Claude CLI recusado');
    const txt = String(detalhe).toLowerCase();
    if (/rate.?limit|usage.?limit|quota|429|reached your/.test(txt)) {
      // Token válido, apenas com a cota esgotada no momento.
      return { cota: parsed.cota };
    }
    throw erroHttp(400, 'O Claude CLI recusou este token. Gere outro com "claude setup-token" e cole inteiro.', 'chave_recusada');
  }
  return { cota: parsed.cota };
}

import Anthropic from '@anthropic-ai/sdk';
import { erroHttp } from './util.js';

/* ------------------------------------------------------------------ *
 *  Claude (Anthropic), pelo SDK oficial
 *
 *  O resto do app monta os pedidos no formato chat/completions (o da
 *  OpenAI). Aqui eles viram Messages da Anthropic e a resposta volta
 *  no mesmo formato de antes ({ finish_reason, message }).
 *
 *  - As mensagens "system" viram o system do pedido.
 *  - Resultados de ferramenta (role tool) viram blocos tool_result.
 *  - A resposta guarda os blocos originais em message._blocos. Numa volta
 *    seguinte de ferramentas eles voltam sem mudar nada (o raciocínio do
 *    modelo precisa voltar igual).
 *  - Sem temperatura (os modelos novos recusam); effort só onde o modelo
 *    aceita (vem da lista de modelos, em ia_recursos).
 *  - Fallback do servidor ligado ("default"): se o modelo recusar por
 *    política, a Anthropic tenta o substituto que ela mesma define.
 * ------------------------------------------------------------------ */

const BETA_FALLBACK = 'server-side-fallback-2026-07-01';

// US$ por milhão de tokens (entrada, saída), preços de tabela da Anthropic.
const PRECOS = [
  [/^claude-(fable|mythos)-5-2/, 8, 40],
  [/^claude-(fable|mythos)-5(-1)?(?!-\d)/, 10, 50],
  [/^claude-opus-5-5/, 4, 20],
  [/^claude-opus-5(?!-\d)/, 5, 25],
  [/^claude-opus-4-[678]/, 5, 25],
  [/^claude-sonnet-5/, 2, 10],
  [/^claude-sonnet-4-6/, 3, 15],
  [/^claude-haiku-5-5/, 0.10, 0.50],
  [/^claude-haiku-4-5/, 1, 5],
];

/** Custo em dólares de uma resposta (null para modelo fora da tabela). */
export function custoAnthropic(modelo, uso) {
  const linha = PRECOS.find(([re]) => re.test(modelo));
  if (!linha || !uso) return null;
  let [, entrada, saida] = linha;
  const tokensEntrada = Number(uso.input_tokens) || 0;
  // Haiku 5.5: acima de 100 mil tokens de entrada, o preço sobe.
  if (/^claude-haiku-5-5/.test(modelo) && tokensEntrada > 100_000) [entrada, saida] = [0.5, 2.5];
  return (tokensEntrada * entrada + (Number(uso.output_tokens) || 0) * saida) / 1e6;
}

const textoDe = conteudo => (Array.isArray(conteudo)
  ? conteudo.filter(p => p?.type === 'text').map(p => p.text).join('\n')
  : String(conteudo ?? ''));

function lerArgumentos(texto) {
  try { return JSON.parse(texto || '{}') ?? {}; } catch { return {}; }
}

/** Conteúdo de uma mensagem do usuário (texto e imagens data:...;base64). */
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

export const instrucaoJson = esquema =>
  `Responda só com um objeto JSON válido, sem texto antes ou depois e sem bloco de código, seguindo este JSON Schema:\n${JSON.stringify(esquema)}`;

/**
 * Pedido chat/completions → parâmetros do Messages (beta, com fallback).
 * recursos: { estrutura, esforco } do modelo escolhido.
 */
export function paraAnthropic(corpo, { modelo, recursos = {}, maxTokens = 32_000, esforco = 'medium' }) {
  const sistema = [];
  const mensagens = [];
  const juntar = (role, blocos) => {
    const ultima = mensagens.at(-1);
    if (ultima?.role === role) ultima.content.push(...blocos);
    else mensagens.push({ role, content: [...blocos] });
  };

  for (const m of corpo.messages ?? []) {
    if (m.role === 'system') sistema.push(textoDe(m.content));
    else if (m.role === 'user') juntar('user', blocosDoUsuario(m.content));
    else if (m.role === 'tool') {
      juntar('user', [{ type: 'tool_result', tool_use_id: String(m.tool_call_id), content: String(m.content ?? '') }]);
    } else if (m.role === 'assistant') {
      // Resposta desta mesma conversa: volta exatamente como veio.
      if (Array.isArray(m._blocos) && m._blocos.length) { juntar('assistant', m._blocos); continue; }
      const blocos = [];
      const texto = textoDe(m.content).trim();
      if (texto) blocos.push({ type: 'text', text: texto });
      for (const c of m.tool_calls ?? []) {
        blocos.push({ type: 'tool_use', id: String(c.id), name: c.function?.name, input: lerArgumentos(c.function?.arguments) });
      }
      juntar('assistant', blocos.length ? blocos : [{ type: 'text', text: '…' }]);
    }
  }
  // A conversa começa sempre pelo usuário.
  if (mensagens[0]?.role !== 'user') mensagens.unshift({ role: 'user', content: [{ type: 'text', text: '(começo da conversa)' }] });

  const params = { model: modelo, max_tokens: maxTokens, messages: mensagens, betas: [BETA_FALLBACK], fallbacks: 'default' };

  if (Array.isArray(corpo.tools) && corpo.tools.length) {
    params.tools = corpo.tools.map(t => ({ name: t.function.name, description: t.function.description, input_schema: t.function.parameters }));
    params.tool_choice = { type: corpo.tool_choice === 'none' ? 'none' : 'auto' };
  }

  const saida = {};
  if (recursos.esforco) saida.effort = esforco;
  const esquema = corpo.response_format?.type === 'json_schema' ? corpo.response_format.json_schema?.schema : null;
  if (esquema && recursos.estrutura) saida.format = { type: 'json_schema', schema: esquema };
  else if (esquema) sistema.push(instrucaoJson(esquema));
  if (Object.keys(saida).length) params.output_config = saida;

  if (sistema.length) params.system = sistema.join('\n\n');
  return params;
}

const FIM = {
  end_turn: 'stop', stop_sequence: 'stop', pause_turn: 'stop',
  tool_use: 'tool_calls', max_tokens: 'length', model_context_window_exceeded: 'length', refusal: 'refusal',
};

/** Resposta do Messages → { escolha, custoUsd, tokens } no formato de antes. */
export function daAnthropic(resposta, modelo) {
  const blocos = Array.isArray(resposta?.content) ? resposta.content : [];
  const chamadas = blocos.filter(b => b.type === 'tool_use').map(b => ({
    id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) },
  }));
  return {
    escolha: {
      finish_reason: FIM[resposta?.stop_reason] ?? 'stop',
      message: {
        content: blocos.filter(b => b.type === 'text').map(b => b.text).join(''),
        ...(chamadas.length && { tool_calls: chamadas }),
        _blocos: blocos,
      },
    },
    custoUsd: custoAnthropic(modelo, resposta?.usage),
    tokens: (Number(resposta?.usage?.input_tokens) || 0) + (Number(resposta?.usage?.output_tokens) || 0),
  };
}

/** Um pedido ao Claude com a chave e o modelo da conta (cfg.ia). */
export async function chamarAnthropic(cfg, corpo, { log, tempoLimiteMs, textos: t, maxTokens }) {
  const { chave, modelo, recursos } = cfg.ia;
  const params = paraAnthropic(corpo, { modelo, recursos, maxTokens });
  const cliente = new Anthropic({ apiKey: chave, maxRetries: 1, timeout: tempoLimiteMs });

  let resposta;
  try {
    // Stream: respostas longas (extratos grandes) não esbarram no tempo de um pedido só.
    resposta = await cliente.beta.messages.stream(params, { signal: AbortSignal.timeout(tempoLimiteMs) }).finalMessage();
  } catch (falha) {
    const status = falha?.status;
    log?.warn({ status, provedor: 'anthropic', motivo: String(falha?.error?.error?.message ?? falha?.message ?? '').slice(0, 300) }, 'Anthropic recusou o pedido');
    if (status === 401 || status === 403) throw erroHttp(502, 'A chave da Anthropic foi recusada ou ficou sem crédito. Confira em platform.claude.com.', 'ia_chave');
    if (status === 404) throw erroHttp(422, `O modelo ${modelo} não está disponível na sua conta da Anthropic. Escolha outro em Ajustes.`, 'ia_modelo');
    if (status === 429 || status === 529) throw erroHttp(503, 'A IA está ocupada ou o crédito acabou. Tente de novo em alguns minutos.', 'ia_ocupada');
    if (status === 400 || status === 413 || status === 422) throw erroHttp(422, t.recusou, 'ia_recusou');
    if (!status) {
      throw erroHttp(502, /timeout|abort/i.test(String(falha?.name) + falha?.message)
        ? t.demorou
        : 'Não deu para falar com a IA agora. Tente de novo em instantes.', 'ia_indisponivel');
    }
    throw erroHttp(502, t.falhou, 'ia_indisponivel');
  }

  if (resposta?.stop_reason === 'refusal') throw erroHttp(422, t.recusou, 'ia_recusou');
  return daAnthropic(resposta, modelo);
}

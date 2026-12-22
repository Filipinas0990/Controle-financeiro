import Anthropic from '@anthropic-ai/sdk';
import { erroHttp } from './util.js';

/* ------------------------------------------------------------------ *
 *  Provedores de IA que uma conta pode escolher
 *
 *  Todos menos a Anthropic falam o formato "chat/completions" (o da
 *  OpenAI): muda só o endereço. A Anthropic (Claude) usa o SDK oficial
 *  (ia-anthropic.js). Os endereços são fixos aqui: a conta escolhe o
 *  provedor, nunca uma URL (o servidor não faz pedido para endereço
 *  que veio de fora).
 *
 *  Por provedor:
 *    estrutura  segue um JSON Schema (response_format json_schema)
 *    jsonObjeto aceita response_format json_object (quando não segue esquema)
 *    imagem     os modelos costumam ler imagem
 *    voz        transcreve áudio (voz.js)
 *    custo      a resposta traz o custo: 'xai' | 'openrouter' | 'tabela' (Anthropic)
 * ------------------------------------------------------------------ */

export const PROVEDORES = {
  xai: {
    nome: 'xAI (Grok)', base: 'https://api.x.ai/v1', painel: 'console.x.ai', prefixo: 'xai-',
    estrutura: true, imagem: true, voz: true, custo: 'xai', sugeridos: ['grok-4.3', 'grok-4', 'grok-3-mini'],
  },
  openai: {
    nome: 'OpenAI (ChatGPT)', base: 'https://api.openai.com/v1', painel: 'platform.openai.com/api-keys', prefixo: 'sk-',
    estrutura: true, imagem: true, voz: true, semTemperatura: true, sugeridos: ['gpt-5-mini', 'gpt-5', 'gpt-4.1-mini', 'gpt-4o-mini'],
  },
  anthropic: {
    nome: 'Anthropic (Claude)', painel: 'platform.claude.com', prefixo: 'sk-ant-',
    estrutura: true, imagem: true, custo: 'tabela', sugeridos: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
  },
  claude_cli: {
    nome: 'Claude CLI (token)', painel: 'claude setup-token', prefixo: 'sk-ant-oat',
    modo: 'cli', estrutura: true, imagem: true, sugeridos: ['sonnet', 'opus', 'haiku'],
  },
  gemini: {
    nome: 'Google (Gemini)', base: 'https://generativelanguage.googleapis.com/v1beta/openai', painel: 'aistudio.google.com/apikey', prefixo: 'AIza',
    estrutura: false, imagem: true, sugeridos: ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-pro'],
  },
  deepseek: {
    nome: 'DeepSeek', base: 'https://api.deepseek.com', painel: 'platform.deepseek.com/api_keys', prefixo: 'sk-',
    estrutura: false, jsonObjeto: true, imagem: false, sugeridos: ['deepseek-chat'],
  },
  openrouter: {
    nome: 'OpenRouter (centenas de modelos)', base: 'https://openrouter.ai/api/v1', painel: 'openrouter.ai/keys', prefixo: 'sk-or-',
    estrutura: false, imagem: true, custo: 'openrouter', sugeridos: ['google/gemini-2.5-flash', 'openai/gpt-5-mini', 'anthropic/claude-sonnet-5-5'],
  },
  groq: {
    nome: 'Groq', base: 'https://api.groq.com/openai/v1', painel: 'console.groq.com/keys', prefixo: 'gsk_',
    estrutura: false, jsonObjeto: true, imagem: true, voz: true, sugeridos: ['meta-llama/llama-4-scout-17b-16e-instruct', 'llama-3.3-70b-versatile'],
  },
  mistral: {
    nome: 'Mistral', base: 'https://api.mistral.ai/v1', painel: 'console.mistral.ai/api-keys', prefixo: '',
    estrutura: false, jsonObjeto: true, imagem: true, sugeridos: ['mistral-medium-latest', 'mistral-small-latest'],
  },
};

export const ID_PROVEDOR = /^[a-z][a-z0-9_]{1,20}$/;

const MODELOS_CLAUDE_CLI = [
  { id: 'haiku',  recursos: { imagem: true, estrutura: true, esforco: true } },
  { id: 'opus',   recursos: { imagem: true, estrutura: true, esforco: true } },
  { id: 'sonnet', recursos: { imagem: true, estrutura: true, esforco: true } },
];

/** O que o front mostra na escolha de provedor. */
export const provedoresPublicos = () => Object.entries(PROVEDORES).map(([id, p]) => ({
  id, nome: p.nome, painel: p.painel, prefixo: p.prefixo, modo: p.modo ?? 'chave',
  ouveAudio: !!p.voz, leImagem: p.imagem, custoConhecido: !!p.custo,
}));

/** Recursos de um modelo quando o provedor não diz nada sobre ele. */
export const recursosPadrao = provedor => ({
  imagem: !!PROVEDORES[provedor]?.imagem,
  estrutura: !!PROVEDORES[provedor]?.estrutura,
  esforco: false,
});

// Modelos que não conversam (embeddings, voz, imagem, moderação…): ficam fora da lista.
const NAO_CONVERSA = /(embed|tts|whisper|transcri|dall-e|imagen|image-gen|-image|veo|sora|lyria|moderation|audio|realtime|search|guard|ocr|rerank|babbage|davinci|\baqa\b|computer-use|native-audio|live)/i;

const recusada = p => erroHttp(400, `A ${p.nome} recusou esta chave. Confira se ela foi copiada inteira, em ${p.painel}.`, 'chave_recusada');
const indisponivel = p => erroHttp(502, `A ${p.nome} não respondeu agora. Tente de novo em instantes.`, 'ia_indisponivel');

async function pedirJson(url, chave, p, log) {
  let resposta;
  try {
    resposta = await fetch(url, {
      headers: chave ? { Authorization: `Bearer ${chave}` } : {},
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw indisponivel(p);
  }
  if ([400, 401, 403].includes(resposta.status)) throw recusada(p);
  if (!resposta.ok) {
    log?.warn({ status: resposta.status, provedor: p.nome }, 'Provedor de IA não listou os modelos');
    throw indisponivel(p);
  }
  return resposta.json().catch(() => null);
}

/**
 * Confere a chave e devolve os modelos de conversa do provedor:
 * [{ id, recursos: { imagem, estrutura, esforco } }], em ordem alfabética.
 * Listar modelos não tem custo em nenhum dos provedores.
 */
export async function listarModelos(provedor, chave, log) {
  const p = PROVEDORES[provedor];
  if (!p) throw erroHttp(400, 'Escolha uma IA da lista.', 'provedor_invalido');
  const padrao = recursosPadrao(provedor);
  let modelos;

  if (provedor === 'claude_cli') {
    return MODELOS_CLAUDE_CLI.map(m => ({ id: m.id, recursos: { ...m.recursos } }));
  }
  if (provedor === 'anthropic') {
    const cliente = new Anthropic({ apiKey: chave, maxRetries: 1, timeout: 15_000 });
    modelos = [];
    try {
      for await (const m of cliente.models.list({ limit: 100, lifecycle: ['active', 'deprecated'] })) {
        const cap = m.capabilities;
        modelos.push({
          id: m.id,
          recursos: cap ? {
            imagem: cap.image_input?.supported !== false,
            estrutura: !!cap.structured_outputs?.supported,
            esforco: !!cap.effort?.supported && !!cap.effort?.medium?.supported,
          } : { ...padrao, estrutura: false },
        });
      }
    } catch (falha) {
      if ([400, 401, 403].includes(falha?.status)) throw recusada(p);
      log?.warn({ status: falha?.status, provedor: p.nome }, 'Provedor de IA não listou os modelos');
      throw indisponivel(p);
    }
  } else {
    // O OpenRouter lista os modelos para qualquer um: a chave é conferida em /key.
    if (provedor === 'openrouter') await pedirJson(`${p.base}/key`, chave, p, log);
    const dados = await pedirJson(`${p.base}/models`, chave, p, log);
    modelos = (Array.isArray(dados?.data) ? dados.data : [])
      .filter(m => typeof m?.id === 'string')
      .filter(m => !m.architecture?.output_modalities || m.architecture.output_modalities.includes('text'))
      .map(m => {
        const recursos = { ...padrao };
        // OpenRouter e Mistral dizem se o modelo lê imagem.
        if (Array.isArray(m.architecture?.input_modalities)) recursos.imagem = m.architecture.input_modalities.includes('image');
        if (typeof m.capabilities?.vision === 'boolean') recursos.imagem = m.capabilities.vision;
        return { id: m.id.replace(/^models\//, ''), recursos };
      });
  }

  const vistos = new Set();
  return modelos
    .filter(m => m.id && !NAO_CONVERSA.test(m.id) && !vistos.has(m.id) && vistos.add(m.id))
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, 600);
}

/** O primeiro modelo sugerido que o provedor oferece (ou ''). */
export function modeloSugerido(provedor, ids, config = {}) {
  const sugeridos = provedor === 'xai' && config.xaiModelo
    ? [config.xaiModelo, ...PROVEDORES.xai.sugeridos]
    : PROVEDORES[provedor]?.sugeridos ?? [];
  return sugeridos.find(s => ids.includes(s)) ?? '';
}

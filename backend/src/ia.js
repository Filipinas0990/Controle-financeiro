import { erroHttp } from './util.js';
import { PROVEDORES, recursosPadrao } from './provedores-ia.js';
import { chamarAnthropic, instrucaoJson } from './ia-anthropic.js';
import { chamarClaudeCli } from './ia-claude-cli.js';

/* ------------------------------------------------------------------ *
 *  IA da conta: o que a leitura de extratos e o assistente dividem
 *
 *  - chamarIa: o pedido ao provedor da conta (xAI, OpenAI, Claude…), com
 *    tempo limite e erros em português
 *  - regrasDeLancamento / listaDeCategorias: as regras de leitura
 *  - limparLancamentos: confere cada item que a IA devolveu
 *
 *  O conteúdo enviado (texto, fotos, extrato) nunca vai para o log.
 * ------------------------------------------------------------------ */

export const MAX_LANCAMENTOS = 500;

/* Categorias que o app manda junto (vivem no front, em lib/categorias.js).
   O padrão do id é o mesmo da tabela limites: categorias criadas pela
   pessoa no futuro passam sem mudar nada aqui. */
const CATEGORIA = {
  type: 'object',
  required: ['id', 'rotulo'],
  additionalProperties: false,
  properties: {
    id:     { type: 'string', pattern: '^[a-z0-9_-]{1,40}$' },
    rotulo: { type: 'string', minLength: 1, maxLength: 60 },
  },
};
const LISTA_CATEGORIAS = { type: 'array', maxItems: 60, items: CATEGORIA };

export const CORPO_CATEGORIAS = {
  type: 'object',
  required: ['saida', 'entrada'],
  additionalProperties: false,
  properties: { saida: LISTA_CATEGORIAS, entrada: LISTA_CATEGORIAS },
};

/** Foto ou página de PDF já reduzida no navegador. */
export const IMAGEM = { type: 'string', maxLength: 4_000_000, pattern: '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' };

export const hojeNoBrasil = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export const diaDaSemanaNoBrasil = () => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date());

/** Regras de leitura de lançamentos, uma por linha (começam com "- "). */
export function regrasDeLancamento(hoje) {
  return [
    '- Um item por lançamento. Ignore saldos (anterior, do dia, final), totais, limites, juros previstos e linhas de resumo.',
    `- data: AAAA-MM-DD. Se a linha não tiver ano, deduza pelo período do documento; sem período, use o ano que não deixa a data no futuro (hoje é ${hoje}).`,
    '- valor: número positivo em reais, com ponto decimal (1.234,56 vira 1234.56).',
    '- tipo: "saida" para débito, compra, pagamento, tarifa, PIX ou TED enviado; "entrada" para crédito, PIX ou TED recebido, salário, rendimento, estorno.',
    '- Fatura de cartão: compras são "saida", estornos e créditos são "entrada", e o pagamento da fatura anterior não é lançamento (ignore).',
    '- descricao: o texto do lançamento, curto e legível, com o nome do estabelecimento ou da pessoa, sem códigos de autenticação. Mantenha parcelas ("Parcela 2/10").',
    '- categoria: o id que melhor combina, da lista do tipo do lançamento. Na dúvida, "".',
  ].join('\n');
}

export function listaDeCategorias(categorias) {
  const lista = cats => cats.map(c => `${c.id} (${c.rotulo})`).join(', ');
  return `Categorias de saída: ${lista(categorias.saida)}.\nCategorias de entrada: ${lista(categorias.entrada)}.`;
}

export const idsDeCategorias = categorias => [...new Set([...categorias.saida, ...categorias.entrada].map(c => c.id))];

/**
 * Confere cada item da IA: o que não fizer sentido fica de fora.
 * Com comStatus, cada item ganha status: data futura é sempre pendente;
 * hoje ou antes, pendente só se a IA disse que ainda não foi pago.
 */
export function limparLancamentos(itens, categorias, hoje, { comStatus = false } = {}) {
  const validas = { saida: new Set(categorias.saida.map(c => c.id)), entrada: new Set(categorias.entrada.map(c => c.id)) };
  const anoMax = Number(hoje.slice(0, 4)) + 2;
  const saida = [];
  for (const item of Array.isArray(itens) ? itens : []) {
    const tipo = item?.tipo === 'entrada' ? 'entrada' : item?.tipo === 'saida' ? 'saida' : null;
    const valor = Math.round(Math.abs(Number(item?.valor)) * 100) / 100;
    const descricao = String(item?.descricao ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const data = String(item?.data ?? '');
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
    const dataOk = m && Number(m[1]) >= 2000 && Number(m[1]) <= anoMax
      && !Number.isNaN(Date.parse(`${data}T12:00:00Z`))
      && new Date(`${data}T12:00:00Z`).getUTCDate() === Number(m[3]);
    if (!tipo || !(valor > 0) || valor > 9_999_999_999.99 || !descricao || !dataOk) continue;
    const categoria = validas[tipo].has(item.categoria) ? item.categoria : '';
    const limpo = { data, descricao, valor, tipo, categoria };
    if (comStatus) limpo.status = data > hoje || item?.status === 'pendente' ? 'pendente' : 'pago';
    saida.push(limpo);
    if (saida.length >= MAX_LANCAMENTOS) break;
  }
  return saida;
}

/* Mensagens padrão (as da leitura de extrato); o assistente troca algumas. */
const TEXTOS = {
  desligada: 'Para ler PDF, foto ou CSV, cadastre a chave da sua IA em Ajustes (no menu da sua conta).',
  demorou:   'A IA demorou demais para ler o extrato. Tente um arquivo menor.',
  recusou:   'A IA não conseguiu ler este arquivo. Tente outro formato (OFX, PDF ou uma foto mais nítida).',
  falhou:    'A IA falhou ao ler o extrato. Tente de novo em instantes.',
};

const temImagem = mensagens => (mensagens ?? []).some(m => Array.isArray(m.content) && m.content.some(p => p?.type === 'image_url'));

/**
 * Um pedido de IA com o provedor, o modelo e a chave da conta (cfg.ia,
 * montado por iaDaConta). `corpo` é um pedido chat/completions sem o
 * modelo (messages, tools, response_format…). Devolve a primeira escolha,
 * o custo em dólares (null se o provedor não informar) e os tokens.
 */
export async function chamarIa(cfg, corpo, { log, tempoLimiteMs = 150_000, textos = {}, maxTokens } = {}) {
  const t = { ...TEXTOS, ...textos };
  if (!cfg.ia?.chave) throw erroHttp(409, t.desligada, 'ia_sem_chave');
  const recursos = cfg.ia.recursos ?? recursosPadrao(cfg.ia.provedor);
  if (!recursos.imagem && temImagem(corpo.messages)) {
    throw erroHttp(422, 'O modelo de IA escolhido não lê imagens. Para fotos e PDF escaneado, escolha em Ajustes um modelo que leia imagens.', 'ia_sem_imagem');
  }
  const ia = { ...cfg, ia: { ...cfg.ia, recursos } };
  if (cfg.ia.provedor === 'claude_cli') return chamarClaudeCli(ia, corpo, { log, tempoLimiteMs, textos: t });
  if (cfg.ia.provedor === 'anthropic') return chamarAnthropic(ia, corpo, { log, tempoLimiteMs, textos: t, maxTokens });
  return chamarCompativel(ia, corpo, { log, tempoLimiteMs, textos: t });
}

/** Provedores no formato chat/completions (xAI, OpenAI, Gemini, DeepSeek, OpenRouter, Groq, Mistral). */
async function chamarCompativel(cfg, corpo, { log, tempoLimiteMs, textos: t }) {
  const { provedor, chave, modelo, recursos } = cfg.ia;
  const p = PROVEDORES[provedor];
  if (!p?.base) throw erroHttp(409, 'A IA cadastrada não existe mais. Escolha outra em Ajustes.', 'ia_sem_chave');

  // _blocos é só do Claude (ia-anthropic.js): os outros provedores não aceitam campos a mais.
  const messages = (corpo.messages ?? []).map(({ _blocos, ...m }) => m);
  const pedido = { model: modelo, ...corpo, messages };
  if (corpo.response_format?.type === 'json_schema' && !recursos.estrutura) {
    // Sem JSON Schema no provedor: o esquema vai nas instruções e a resposta é lida com lerJson.
    const instrucao = instrucaoJson(corpo.response_format.json_schema?.schema);
    pedido.messages = [{ role: 'system', content: instrucao }, ...messages];
    if (p.jsonObjeto) pedido.response_format = { type: 'json_object' };
    else delete pedido.response_format;
  }
  if (p.semTemperatura) delete pedido.temperature;   // os modelos de raciocínio da OpenAI só aceitam o padrão
  if (p.custo === 'openrouter') pedido.usage = { include: true };

  let resposta;
  try {
    resposta = await fetch(`${p.base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
      body: JSON.stringify(pedido),
      signal: AbortSignal.timeout(tempoLimiteMs),
    });
  } catch (falha) {
    log?.warn({ erro: falha.name, provedor }, 'Sem resposta do provedor de IA');
    throw erroHttp(502, falha.name === 'TimeoutError'
      ? t.demorou
      : 'Não deu para falar com a IA agora. Tente de novo em instantes.', 'ia_indisponivel');
  }

  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    // Guarda o motivo no log (sem o conteúdo enviado) para dar para investigar.
    const erro = Array.isArray(dados) ? dados[0]?.error : dados?.error;
    log?.warn({ status: resposta.status, provedor, motivo: String(erro?.message ?? erro ?? dados?.code ?? '').slice(0, 300) }, 'Provedor de IA recusou o pedido');
    if (resposta.status === 401 || resposta.status === 403) {
      throw erroHttp(502, `A chave da ${p.nome} foi recusada ou ficou sem crédito. Confira em ${p.painel}.`, 'ia_chave');
    }
    if (resposta.status === 404) {
      throw erroHttp(422, `O modelo ${modelo} não está disponível na ${p.nome}. Escolha outro em Ajustes.`, 'ia_modelo');
    }
    if (resposta.status === 402 || resposta.status === 429) {
      throw erroHttp(503, 'A IA está ocupada ou o crédito acabou. Tente de novo em alguns minutos.', 'ia_ocupada');
    }
    if (resposta.status === 400 || resposta.status === 413 || resposta.status === 422) {
      throw erroHttp(422, t.recusou, 'ia_recusou');
    }
    throw erroHttp(502, t.falhou, 'ia_indisponivel');
  }

  let custo = null;
  if (p.custo === 'xai') custo = Number(dados?.usage?.cost_in_usd_ticks) / 1e10;   // a xAI conta em "ticks": 10^10 por dólar
  if (p.custo === 'openrouter') custo = Number(dados?.usage?.cost);
  return {
    escolha:  dados?.choices?.[0],
    custoUsd: Number.isFinite(custo) ? custo : null,
    tokens:   Number(dados?.usage?.total_tokens) || 0,
  };
}

/** Lê o JSON de uma resposta (aceita bloco de código e texto em volta). Lança se não houver JSON. */
export function lerJson(texto) {
  const limpo = String(texto ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try {
    return JSON.parse(limpo);
  } catch {
    const inicio = limpo.indexOf('{');
    const fim = limpo.lastIndexOf('}');
    if (inicio < 0 || fim <= inicio) throw new SyntaxError('A resposta não tem JSON.');
    return JSON.parse(limpo.slice(inicio, fim + 1));
  }
}

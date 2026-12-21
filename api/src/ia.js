import { erroHttp } from './util.js';

/* ------------------------------------------------------------------ *
 *  IA (Grok, da xAI): o que a leitura de extratos e o assistente dividem
 *
 *  - chamarGrok: o pedido à xAI, com tempo limite e erros em português
 *  - regrasDeLancamento / listaDeCategorias: as regras de leitura
 *  - limparLancamentos: confere cada item que a IA devolveu
 *
 *  O conteúdo enviado (texto, fotos, extrato) nunca vai para o log.
 * ------------------------------------------------------------------ */

const URL_XAI = 'https://api.x.ai/v1/chat/completions';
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
  desligada: 'Para ler PDF, foto ou CSV, cadastre a sua chave da xAI em Configurações (no menu da sua conta).',
  demorou:   'A IA demorou demais para ler o extrato. Tente um arquivo menor.',
  recusou:   'A IA não conseguiu ler este arquivo. Tente outro formato (OFX, PDF ou uma foto mais nítida).',
  falhou:    'A IA falhou ao ler o extrato. Tente de novo em instantes.',
};

/**
 * Um pedido a /chat/completions. `corpo` é tudo menos o modelo
 * (messages, tools, response_format…). Devolve a primeira escolha, o custo
 * em dólares (null se a xAI não informar) e os tokens.
 */
export async function chamarGrok(config, corpo, { log, tempoLimiteMs = 150_000, textos = {} } = {}) {
  const t = { ...TEXTOS, ...textos };
  // xaiChave vem de iaDaConta (chave-ia.js): a da conta que pediu.
  if (!config.xaiChave) throw erroHttp(409, t.desligada, 'ia_sem_chave');

  let resposta;
  try {
    resposta = await fetch(URL_XAI, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.xaiChave}` },
      body: JSON.stringify({ model: config.xaiModelo, ...corpo }),
      signal: AbortSignal.timeout(tempoLimiteMs),
    });
  } catch (falha) {
    log?.warn({ erro: falha.name }, 'Sem resposta da xAI');
    throw erroHttp(502, falha.name === 'TimeoutError'
      ? t.demorou
      : 'Não deu para falar com a IA agora. Tente de novo em instantes.', 'ia_indisponivel');
  }

  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    // Guarda o motivo no log (sem o conteúdo enviado) para dar para investigar.
    log?.warn({ status: resposta.status, motivo: String(dados?.error?.message ?? dados?.error ?? dados?.code ?? '').slice(0, 300) }, 'xAI recusou o pedido');
    if (resposta.status === 401 || resposta.status === 403) {
      throw erroHttp(502, 'A chave da xAI foi recusada ou ficou sem crédito. Confira em console.x.ai.', 'ia_chave');
    }
    if (resposta.status === 429) {
      throw erroHttp(503, 'A IA está ocupada ou o crédito acabou. Tente de novo em alguns minutos.', 'ia_ocupada');
    }
    if (resposta.status === 400 || resposta.status === 413 || resposta.status === 422) {
      throw erroHttp(422, t.recusou, 'ia_recusou');
    }
    throw erroHttp(502, t.falhou, 'ia_indisponivel');
  }

  const custo = Number(dados?.usage?.cost_in_usd_ticks) / 1e10;   // a xAI conta em "ticks": 10^10 por dólar
  return {
    escolha:  dados?.choices?.[0],
    custoUsd: Number.isFinite(custo) ? custo : null,
    tokens:   Number(dados?.usage?.total_tokens) || 0,
  };
}

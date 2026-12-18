import { erroHttp } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/extratos/ler: lê um extrato com IA (Grok, da xAI)
 *
 *  O navegador já faz a parte pesada: tira o texto do PDF (ou desenha as
 *  páginas escaneadas como imagem) e diminui as fotos. Aqui chega só o
 *  texto e/ou as imagens; a resposta é a lista de lançamentos para a
 *  pessoa revisar. Nada é gravado: quem salva é a tela de revisão, pela
 *  rota normal de transações.
 *
 *  Arquivo OFX nem passa por aqui: é lido no navegador, sem custo.
 *  O conteúdo do extrato nunca vai para o log.
 * ------------------------------------------------------------------ */

const URL_XAI = 'https://api.x.ai/v1/chat/completions';
const TEMPO_LIMITE_MS = 150_000;
const MAX_TEXTO = 150_000;              // caracteres (~40 mil tokens)
const MAX_IMAGENS = 8;
const MAX_LANCAMENTOS = 500;

const CATEGORIA = {
  type: 'object',
  required: ['id', 'rotulo'],
  additionalProperties: false,
  properties: {
    id:     { type: 'string', pattern: '^[a-z_-]{1,40}$' },
    rotulo: { type: 'string', minLength: 1, maxLength: 60 },
  },
};
const LISTA_CATEGORIAS = { type: 'array', maxItems: 30, items: CATEGORIA };

const CORPO = {
  type: 'object',
  required: ['categorias'],
  additionalProperties: false,
  anyOf: [{ required: ['texto'] }, { required: ['imagens'] }],
  properties: {
    texto:   { type: 'string', minLength: 1, maxLength: MAX_TEXTO },
    imagens: {
      type: 'array', minItems: 1, maxItems: MAX_IMAGENS,
      items: { type: 'string', maxLength: 4_000_000, pattern: '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' },
    },
    categorias: {
      type: 'object',
      required: ['saida', 'entrada'],
      additionalProperties: false,
      properties: { saida: LISTA_CATEGORIAS, entrada: LISTA_CATEGORIAS },
    },
  },
};

const hojeNoBrasil = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

function instrucoes(categorias, hoje) {
  const lista = cats => cats.map(c => `${c.id} (${c.rotulo})`).join(', ');
  return `Você lê extratos bancários e faturas de cartão brasileiros e devolve os lançamentos.

Regras:
- Um item por lançamento. Ignore saldos (anterior, do dia, final), totais, limites, juros previstos e linhas de resumo.
- data: AAAA-MM-DD. Se a linha não tiver ano, deduza pelo período do documento; sem período, use o ano que não deixa a data no futuro (hoje é ${hoje}).
- valor: número positivo em reais, com ponto decimal (1.234,56 vira 1234.56).
- tipo: "saida" para débito, compra, pagamento, tarifa, PIX ou TED enviado; "entrada" para crédito, PIX ou TED recebido, salário, rendimento, estorno.
- Fatura de cartão: compras são "saida", estornos e créditos são "entrada", e o pagamento da fatura anterior não é lançamento (ignore).
- descricao: o texto do lançamento, curto e legível, com o nome do estabelecimento ou da pessoa, sem códigos de autenticação. Mantenha parcelas ("Parcela 2/10").
- categoria: o id que melhor combina, da lista do tipo do lançamento. Na dúvida, "".
- aviso: "" ou uma frase curta para o usuário se algo atrapalhou a leitura (arquivo ilegível, não parece extrato, páginas cortadas).

Categorias de saída: ${lista(categorias.saida)}.
Categorias de entrada: ${lista(categorias.entrada)}.`;
}

function esquema(categorias) {
  const ids = [...new Set([...categorias.saida, ...categorias.entrada].map(c => c.id))];
  return {
    type: 'object',
    additionalProperties: false,
    required: ['lancamentos', 'aviso'],
    properties: {
      aviso: { type: 'string' },
      lancamentos: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['data', 'descricao', 'valor', 'tipo', 'categoria'],
          properties: {
            data:      { type: 'string' },
            descricao: { type: 'string' },
            valor:     { type: 'number' },
            tipo:      { type: 'string', enum: ['entrada', 'saida'] },
            categoria: { type: 'string', enum: [...ids, ''] },
          },
        },
      },
    },
  };
}

/** Confere cada item da IA: o que não fizer sentido fica de fora. */
function limpar(itens, categorias, hoje) {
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
    saida.push({ data, descricao, valor, tipo, categoria });
    if (saida.length >= MAX_LANCAMENTOS) break;
  }
  return saida;
}

export async function rotasExtratos(app, { config }) {
  app.addHook('preHandler', app.autenticar);

  app.post('/extratos/ler', {
    bodyLimit: 12 * 1024 * 1024,
    config: { rateLimit: { max: 30, timeWindow: '1 hour' } },
    schema: { body: CORPO },
  }, async request => {
    if (!config.xaiChave) {
      throw erroHttp(503, 'A leitura com IA não está ligada no servidor (falta XAI_API_KEY no .env).', 'ia_desligada');
    }
    const { texto, imagens = [], categorias } = request.body;
    const hoje = hojeNoBrasil();

    const conteudo = [];
    if (texto) conteudo.push({ type: 'text', text: `Texto do extrato:\n\n${texto}` });
    if (imagens.length) {
      conteudo.push({ type: 'text', text: imagens.length > 1 ? `Páginas do extrato (${imagens.length} imagens, em ordem):` : 'Imagem do extrato:' });
      for (const url of imagens) conteudo.push({ type: 'image_url', image_url: { url, detail: 'high' } });
    }

    let resposta;
    try {
      resposta = await fetch(URL_XAI, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.xaiChave}` },
        body: JSON.stringify({
          model: config.xaiModelo,
          temperature: 0,
          messages: [
            { role: 'system', content: instrucoes(categorias, hoje) },
            { role: 'user', content: conteudo },
          ],
          response_format: { type: 'json_schema', json_schema: { name: 'extrato', strict: true, schema: esquema(categorias) } },
        }),
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
      });
    } catch (falha) {
      request.log.warn({ erro: falha.name }, 'Sem resposta da xAI');
      throw erroHttp(502, falha.name === 'TimeoutError'
        ? 'A IA demorou demais para ler o extrato. Tente um arquivo menor.'
        : 'Não deu para falar com a IA agora. Tente de novo em instantes.', 'ia_indisponivel');
    }

    const dados = await resposta.json().catch(() => null);
    if (!resposta.ok) {
      // Guarda o motivo no log (sem o conteúdo do extrato) para dar para investigar.
      request.log.warn({ status: resposta.status, motivo: String(dados?.error?.message ?? dados?.error ?? dados?.code ?? '').slice(0, 300) }, 'xAI recusou o pedido');
      if (resposta.status === 401 || resposta.status === 403) {
        throw erroHttp(502, 'A chave da xAI foi recusada ou ficou sem crédito. Confira em console.x.ai.', 'ia_chave');
      }
      if (resposta.status === 429) {
        throw erroHttp(503, 'A IA está ocupada ou o crédito acabou. Tente de novo em alguns minutos.', 'ia_ocupada');
      }
      if (resposta.status === 400 || resposta.status === 413 || resposta.status === 422) {
        throw erroHttp(422, 'A IA não conseguiu ler este arquivo. Tente outro formato (OFX, PDF ou uma foto mais nítida).', 'ia_recusou');
      }
      throw erroHttp(502, 'A IA falhou ao ler o extrato. Tente de novo em instantes.', 'ia_indisponivel');
    }

    const escolha = dados?.choices?.[0];
    if (escolha?.finish_reason === 'length') {
      throw erroHttp(422, 'O extrato é grande demais para ler de uma vez. Divida em partes menores (por mês, por exemplo).', 'extrato_grande');
    }
    let lido;
    try {
      lido = JSON.parse(escolha?.message?.content ?? '');
    } catch {
      request.log.warn({ finish: escolha?.finish_reason }, 'Resposta da xAI fora do formato');
      throw erroHttp(502, 'A IA respondeu fora do formato esperado. Tente de novo.', 'ia_formato');
    }

    const lancamentos = limpar(lido?.lancamentos, categorias, hoje);
    const custo = Number(dados?.usage?.cost_in_usd_ticks) / 1e10;   // a xAI conta em "ticks": 10^10 por dólar
    request.log.info({ modelo: config.xaiModelo, lancamentos: lancamentos.length, tokens: dados?.usage?.total_tokens, custoUsd: custo }, 'Extrato lido');
    return {
      lancamentos,
      aviso: String(lido?.aviso ?? '').trim().slice(0, 300),
      custoUsd: Number.isFinite(custo) ? custo : null,
    };
  });
}

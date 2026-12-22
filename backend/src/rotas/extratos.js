import { erroHttp } from '../util.js';
import {
  chamarIa, lerJson, hojeNoBrasil, regrasDeLancamento, listaDeCategorias, idsDeCategorias,
  limparLancamentos, CORPO_CATEGORIAS, IMAGEM,
} from '../ia.js';
import { registrarUso, salvarCotaIa } from '../uso-ia.js';
import { iaDaConta } from '../chave-ia.js';

/* ------------------------------------------------------------------ *
 *  POST /api/v1/extratos/leitura: lê um extrato com a IA da conta
 *
 *  O navegador já faz a parte pesada: tira o texto do PDF (ou desenha as
 *  páginas escaneadas como imagem) e diminui as fotos. Aqui chega só o
 *  texto e/ou as imagens; a resposta é a lista de lançamentos para a
 *  pessoa revisar. Nada é gravado: quem salva é a tela de revisão, pela
 *  rota normal de transações.
 *
 *  Arquivo OFX nem passa por aqui: é lido no navegador, sem custo.
 *  O conteúdo do extrato nunca vai para o log. O pedido à IA e as regras
 *  de leitura ficam em src/ia.js (o assistente usa os mesmos).
 * ------------------------------------------------------------------ */

const TEMPO_LIMITE_MS = 150_000;
const MAX_TEXTO = 150_000;              // caracteres (~40 mil tokens)
const MAX_IMAGENS = 8;

const CORPO = {
  type: 'object',
  required: ['categorias'],
  additionalProperties: false,
  anyOf: [{ required: ['texto'] }, { required: ['imagens'] }],
  properties: {
    texto:      { type: 'string', minLength: 1, maxLength: MAX_TEXTO },
    imagens:    { type: 'array', minItems: 1, maxItems: MAX_IMAGENS, items: IMAGEM },
    categorias: CORPO_CATEGORIAS,
  },
};

function instrucoes(categorias, hoje) {
  return `Você lê extratos bancários e faturas de cartão brasileiros e devolve os lançamentos.

Regras:
${regrasDeLancamento(hoje)}
- aviso: "" ou uma frase curta para o usuário se algo atrapalhou a leitura (arquivo ilegível, não parece extrato, páginas cortadas).

${listaDeCategorias(categorias)}`;
}

function esquema(categorias) {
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
            categoria: { type: 'string', enum: [...idsDeCategorias(categorias), ''] },
          },
        },
      },
    },
  };
}

export async function rotasExtratos(app, { config }) {
  app.addHook('onRequest', app.autenticar);

  app.post('/extratos/leitura', {
    bodyLimit: 12 * 1024 * 1024,
    config: { rateLimit: { max: 30, timeWindow: '1 hour' } },
    schema: { body: CORPO },
  }, async request => {
    const { texto, imagens = [], categorias } = request.body;
    const hoje = hojeNoBrasil();
    const ia = await iaDaConta(app.pool, config, request.user.sub);   // chave da própria conta + limite do mês

    const conteudo = [];
    if (texto) conteudo.push({ type: 'text', text: `Texto do extrato:\n\n${texto}` });
    if (imagens.length) {
      conteudo.push({ type: 'text', text: imagens.length > 1 ? `Páginas do extrato (${imagens.length} imagens, em ordem):` : 'Imagem do extrato:' });
      for (const url of imagens) conteudo.push({ type: 'image_url', image_url: { url, detail: 'high' } });
    }

    const { escolha, custoUsd, tokens, cota } = await chamarIa(ia, {
      temperature: 0,
      messages: [
        { role: 'system', content: instrucoes(categorias, hoje) },
        { role: 'user', content: conteudo },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'extrato', strict: true, schema: esquema(categorias) } },
    }, { log: request.log, tempoLimiteMs: TEMPO_LIMITE_MS, maxTokens: 32_000 });
    await registrarUso(app.pool, request.user.sub, 'extrato', custoUsd, tokens);
    if (cota) {
      await salvarCotaIa(app.pool, request.user.sub, cota)
        .catch(falha => request.log.warn({ erro: falha?.message }, 'Falha ao salvar cota da IA'));
    }

    if (escolha?.finish_reason === 'length') {
      throw erroHttp(422, 'O extrato é grande demais para ler de uma vez. Divida em partes menores (por mês, por exemplo).', 'extrato_grande');
    }
    let lido;
    try {
      lido = lerJson(escolha?.message?.content);
    } catch {
      request.log.warn({ finish: escolha?.finish_reason, provedor: ia.ia.provedor }, 'Resposta da IA fora do formato');
      throw erroHttp(502, 'A IA respondeu fora do formato esperado. Tente de novo.', 'ia_formato');
    }

    const lancamentos = limparLancamentos(lido?.lancamentos, categorias, hoje);
    request.log.info({ provedor: ia.ia.provedor, modelo: ia.ia.modelo, lancamentos: lancamentos.length, tokens, custoUsd }, 'Extrato lido');
    return {
      lancamentos,
      aviso: String(lido?.aviso ?? '').trim().slice(0, 300),
      custoUsd,
    };
  });
}

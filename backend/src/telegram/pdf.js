import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

/* ------------------------------------------------------------------ *
 *  Texto de um PDF no servidor (fatura ou extrato mandado pelo Telegram)
 *
 *  pdf.js (versão legacy, sem canvas): só o texto. Página escaneada não é
 *  desenhada como imagem (no app, o navegador faz isso). No máximo 2 PDFs
 *  lidos ao mesmo tempo por réplica, para várias pessoas mandando faturas
 *  juntas não esgotarem a memória do servidor. O PDF fica só na memória.
 *
 *  A montagem das linhas repete a de src/lib/pdf.js (a tela), de propósito:
 *  o mesmo texto chega à IA pelas duas portas.
 * ------------------------------------------------------------------ */

const require = createRequire(import.meta.url);
const MAX_SIMULTANEOS = 2;
const MIN_LETRAS = 10;

export class SenhaPdf extends Error {
  constructor(errada) {
    super(errada ? 'Senha incorreta.' : 'Este PDF tem senha.');
    this.name = 'SenhaPdf';
    this.errada = errada;
  }
}

export class PdfSemTexto extends Error {
  constructor() {
    super('Este PDF não tem texto (parece escaneado).');
    this.name = 'PdfSemTexto';
  }
}

let pdfjs = null;
async function carregar() {
  if (!pdfjs) {
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')).href;
  }
  return pdfjs;
}

/* Fila simples: no máximo MAX_SIMULTANEOS ao mesmo tempo. */
let ativos = 0;
const esperando = [];
async function naFila(fn) {
  if (ativos >= MAX_SIMULTANEOS) await new Promise(r => esperando.push(r));
  ativos++;
  try {
    return await fn();
  } finally {
    ativos--;
    esperando.shift()?.();
  }
}

/** Junta os pedaços de texto da página em linhas, na ordem de leitura. */
function linhasDaPagina(itens) {
  const pedacos = itens
    .filter(i => i.str?.trim())
    .map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], fim: i.transform[4] + i.width, altura: Math.abs(i.transform[3]) || 10 }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const linhas = [];
  for (const p of pedacos) {
    const linha = linhas.at(-1);
    if (linha && Math.abs(linha.y - p.y) <= Math.max(2, p.altura * 0.4)) linha.pedacos.push(p);
    else linhas.push({ y: p.y, pedacos: [p] });
  }
  return linhas.map(({ pedacos: lista }) => {
    lista.sort((a, b) => a.x - b.x);
    let texto = '';
    let fimAnterior = null;
    for (const p of lista) {
      if (fimAnterior != null) {
        const vao = p.x - fimAnterior;
        texto += vao > p.altura * 1.5 ? '   ' : vao > p.altura * 0.15 ? ' ' : '';
      }
      texto += p.str;
      fimAnterior = p.fim;
    }
    return texto.trim();
  });
}

/** { texto, paginas } do PDF. Lança SenhaPdf (com .errada) ou PdfSemTexto. */
export function textoDoPdf(buffer, senha) {
  return naFila(async () => {
    const { getDocument, PasswordResponses } = await carregar();
    const tarefa = getDocument({
      data: new Uint8Array(buffer), password: senha || undefined,
      useWasm: false, isEvalSupported: false, disableFontFace: true, verbosity: 0,
    });
    let doc;
    try {
      doc = await tarefa.promise;
    } catch (falha) {
      await tarefa.destroy();
      if (falha?.name === 'PasswordException') throw new SenhaPdf(falha.code === PasswordResponses.INCORRECT_PASSWORD);
      throw new Error('Não deu para abrir este PDF. Confira se o arquivo não está corrompido.');
    }
    try {
      const partes = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const pagina = await doc.getPage(n);
        const linhas = linhasDaPagina((await pagina.getTextContent()).items);
        if (linhas.length) partes.push(`--- Página ${n} ---\n${linhas.join('\n')}`);
      }
      const texto = partes.join('\n\n');
      if (texto.replace(/---[^\n]*---/g, '').replace(/\s/g, '').length < MIN_LETRAS) throw new PdfSemTexto();
      return { texto, paginas: doc.numPages };
    } finally {
      await tarefa.destroy();
    }
  });
}

import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import urlWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

/* ------------------------------------------------------------------ *
 *  PDF do extrato → texto (e imagens das páginas escaneadas)
 *
 *  Este módulo só é baixado quando alguém importa um PDF (import()
 *  dinâmico em extrato.js): o app continua leve para quem não usa.
 *  O PDF não sai do navegador; só o texto (ou a imagem da página, quando
 *  ela é escaneada e não tem texto) vai para a leitura com IA.
 * ------------------------------------------------------------------ */

pdfjs.GlobalWorkerOptions.workerSrc = urlWorker;

/** Página com menos letras que isso é tratada como escaneada (vira imagem). */
const MIN_LETRAS = 40;

export class SenhaPdf extends Error {
  constructor(errada) {
    super(errada ? 'Senha incorreta.' : 'Este PDF tem senha.');
    this.name = 'SenhaPdf';
    this.errada = errada;
  }
}

async function abrir(bytes, senha) {
  // O pdf.js toma posse do buffer que recebe: manda uma cópia, para dar
  // para tentar de novo com outra senha.
  const tarefa = pdfjs.getDocument({ data: bytes.slice(), password: senha || undefined, useWasm: false });
  try {
    return { doc: await tarefa.promise, tarefa };
  } catch (falha) {
    tarefa.destroy();
    if (falha?.name === 'PasswordException') {
      throw new SenhaPdf(falha.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD);
    }
    console.warn('pdf.js não abriu o arquivo:', falha);
    throw new Error('Não deu para abrir este PDF. Confira se o arquivo não está corrompido.');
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
        // Vão grande = outra coluna da tabela (data | histórico | valor).
        texto += vao > p.altura * 1.5 ? '   ' : vao > p.altura * 0.15 ? ' ' : '';
      }
      texto += p.str;
      fimAnterior = p.fim;
    }
    return texto.trim();
  });
}

async function paginaComoImagem(pagina) {
  const base = pagina.getViewport({ scale: 1 });
  const viewport = pagina.getViewport({ scale: Math.min(2.5, 1600 / base.width) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await pagina.render({ canvas, viewport, background: '#ffffff' }).promise;
  const url = canvas.toDataURL('image/jpeg', 0.82);
  canvas.width = canvas.height = 0;   // libera a memória do canvas na hora
  return url;
}

/**
 * { texto, imagens, paginas }: texto das páginas que têm texto e imagem
 * (JPEG em data URL) das que não têm. Lança SenhaPdf se pedir senha.
 */
export async function extrairPdf(bytes, { senha, maxImagens }) {
  const { doc, tarefa } = await abrir(bytes, senha);
  try {
    const partes = [];
    const escaneadas = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      const linhas = linhasDaPagina((await pagina.getTextContent()).items);
      if (linhas.join('').replace(/\s/g, '').length >= MIN_LETRAS) partes.push(`--- Página ${n} ---\n${linhas.join('\n')}`);
      else escaneadas.push(pagina);
    }
    if (escaneadas.length > maxImagens) {
      throw new Error(`Este PDF tem ${escaneadas.length} páginas escaneadas (sem texto). Envie até ${maxImagens} por vez.`);
    }
    const imagens = [];
    for (const pagina of escaneadas) imagens.push(await paginaComoImagem(pagina));
    return { texto: partes.join('\n\n'), imagens, paginas: doc.numPages };
  } finally {
    tarefa.destroy();   // fecha o documento e o worker
  }
}

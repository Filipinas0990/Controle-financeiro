import { api } from './api.js';
import { estado } from './estado.js';
import { categoriasDe, sugerirCategoria } from './categorias.js';
import { pareceOfx, lerOfx } from './ofx.js';

/* ------------------------------------------------------------------ *
 *  Importação de extrato: arquivo(s) → lançamentos para revisar
 *
 *  OFX: lido aqui mesmo, sem IA e sem custo.
 *  PDF, foto, CSV: o navegador prepara (texto do PDF, foto reduzida) e a
 *  API pede à IA da conta para ler (POST /api/v1/extratos/leitura).
 *  Nada é salvo aqui: quem salva é a tela de revisão.
 * ------------------------------------------------------------------ */

export const MAX_IMAGENS = 8;
const MAX_TEXTO = 150_000;
const MAX_ARQUIVO = 25 * 1024 * 1024;

export const ACEITOS = '.ofx,.qfx,.pdf,.csv,.txt,image/*';

export function tipoDoArquivo(arquivo) {
  const nome = arquivo.name.toLowerCase();
  if (/\.(ofx|qfx)$/.test(nome)) return 'ofx';
  if (nome.endsWith('.pdf') || arquivo.type === 'application/pdf') return 'pdf';
  if (arquivo.type.startsWith('image/')) return 'imagem';
  if (/\.(csv|txt|tsv)$/.test(nome) || arquivo.type.startsWith('text/')) return 'texto';
  return null;
}

/** Vai precisar da IA? (para a tela avisar quanto tempo pode levar) */
export const usaIa = arquivos => !(arquivos.length === 1 && tipoDoArquivo(arquivos[0]) === 'ofx');

/** Texto do arquivo: UTF-8 ou, se não for, Windows-1252 (o padrão dos bancos antigos). */
export async function lerTexto(arquivo) {
  const bytes = await arquivo.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Foto ou print → JPEG de no máximo ~4 megapixels (legível e leve para enviar). */
export async function reduzirImagem(arquivo) {
  let fonte;
  try {
    fonte = await createImageBitmap(arquivo);
  } catch {
    throw new Error(`Não deu para abrir a imagem "${arquivo.name}". Use JPG ou PNG.`);
  }
  const escala = Math.min(1, 1600 / fonte.width, Math.sqrt(4_000_000 / (fonte.width * fonte.height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(fonte.width * escala));
  canvas.height = Math.max(1, Math.round(fonte.height * escala));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';   // PNG com transparência viraria fundo preto no JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
  fonte.close();
  const url = canvas.toDataURL('image/jpeg', 0.85);
  canvas.width = canvas.height = 0;
  return url;
}

/** As categorias do espaço, no formato que a API repassa à IA. */
export function categoriasParaIa(contexto) {
  return {
    saida:   categoriasDe(contexto, 'saida').map(({ id, rotulo }) => ({ id, rotulo })),
    entrada: categoriasDe(contexto, 'entrada').map(({ id, rotulo }) => ({ id, rotulo })),
  };
}

async function lerComIa({ texto, imagens }, contexto) {
  if (estado.demo) throw new Error('Na demonstração dá para importar só arquivos OFX. Entre na sua conta para ler PDF e fotos.');
  if (texto && texto.length > MAX_TEXTO) throw new Error('O extrato é grande demais para ler de uma vez. Divida em partes menores (por mês, por exemplo).');
  const corpo = { categorias: categoriasParaIa(contexto) };
  if (texto?.trim()) corpo.texto = texto;
  if (imagens?.length) corpo.imagens = imagens;
  if (!corpo.texto && !corpo.imagens) throw new Error('Não encontrei nada para ler neste arquivo.');
  return api('/extratos/leitura', { metodo: 'POST', corpo });
}

/**
 * Lê o(s) arquivo(s) escolhido(s).
 * Devolve { origem: 'ofx' | 'ia', lancamentos, aviso, custoUsd }.
 * Para PDF com senha, lança o erro SenhaPdf (de lib/pdf.js): chame de novo com { senha }.
 */
export async function lerExtrato(arquivos, { contexto, senha } = {}) {
  if (!arquivos.length) throw new Error('Escolha um arquivo.');
  const tipos = arquivos.map(tipoDoArquivo);
  if (tipos.some(t => !t)) throw new Error('Formato não aceito. Use OFX, PDF, CSV ou foto (JPG, PNG).');
  if (arquivos.some(a => a.size > MAX_ARQUIVO)) throw new Error('Arquivo grande demais (máximo 25 MB).');

  let resultado;
  if (tipos.every(t => t === 'imagem')) {
    if (arquivos.length > MAX_IMAGENS) throw new Error(`Envie até ${MAX_IMAGENS} imagens por vez.`);
    const imagens = [];
    for (const arquivo of arquivos) imagens.push(await reduzirImagem(arquivo));
    resultado = { origem: 'ia', ...(await lerComIa({ imagens }, contexto)) };
  } else if (arquivos.length > 1) {
    throw new Error('Escolha um arquivo por vez (várias imagens juntas podem).');
  } else if (tipos[0] === 'pdf') {
    const { extrairPdf } = await import('./pdf.js');
    const bytes = new Uint8Array(await arquivos[0].arrayBuffer());
    const { texto, imagens } = await extrairPdf(bytes, { senha, maxImagens: MAX_IMAGENS });
    resultado = { origem: 'ia', ...(await lerComIa({ texto, imagens }, contexto)) };
  } else {
    const texto = await lerTexto(arquivos[0]);
    if (tipos[0] === 'ofx' || pareceOfx(texto)) {
      const lancamentos = lerOfx(texto);
      if (!lancamentos.length) throw new Error('Não encontrei lançamentos neste OFX.');
      resultado = { origem: 'ofx', lancamentos, aviso: '', custoUsd: 0 };
    } else {
      resultado = { origem: 'ia', ...(await lerComIa({ texto }, contexto)) };
    }
  }

  // Onde a IA (ou o OFX) não deu categoria, tenta pelas palavras da descrição.
  const lancamentos = resultado.lancamentos.map(l => ({
    ...l,
    categoria: l.categoria || sugerirCategoria(l.descricao, contexto, l.tipo) || '',
  }));
  return { ...resultado, lancamentos };
}

/** Já existe um lançamento igual (mesmo dia, valor e tipo) no espaço aberto? */
export function jaLancado(l, contexto) {
  return estado.transacoes.some(t =>
    t.contexto === contexto && t.tipo === l.tipo && t.dataEf === l.data && Math.abs(Number(t.valor) - l.valor) < 0.005);
}

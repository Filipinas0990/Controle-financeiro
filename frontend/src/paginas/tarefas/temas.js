import { diasEntre, hojeIso } from '../../lib/datas.js';

/* ------------------------------------------------------------------ *
 *  Temas visuais dos quadros (estilo Trello) e ajudantes de etiqueta
 *  e prazo. O fundo escolhido fica salvo no navegador por quadro.
 * ------------------------------------------------------------------ */

export const TEMAS = [
  {
    id: 'azul',
    nome: 'Azul Kelmor',
    claro: false,
    amostra: 'linear-gradient(135deg, #003b9c 0%, #0047ba 50%, #1d6fe8 100%)',
    quadro: 'bg-linear-135 from-[#00348c] via-[#0047ba] to-[#1a68df]',
    brilho: 'radial-gradient(circle at 82% 8%, rgb(147 197 253 / 0.28), transparent 44%), radial-gradient(circle at 12% 92%, rgb(13 30 61 / 0.28), transparent 46%)',
    barra: 'bg-black/14 border-white/14',
    coluna: 'bg-[#edf1f7]/96 border-white/60 shadow-[0_2px_10px_rgb(13_30_61/0.16)]',
    colunaAlvo: 'ring-2 ring-white/90 bg-[#e4ecfb]',
    novaColuna: 'bg-white/18 text-white hover:bg-white/26 border-white/25',
    rolagem: 'rolagem-quadro',
  },
  {
    id: 'oceano',
    nome: 'Céu',
    claro: false,
    amostra: 'linear-gradient(135deg, #0284c7 0%, #0ea5e9 55%, #38bdf8 100%)',
    quadro: 'bg-linear-135 from-[#0369a1] via-[#0284c7] to-[#0ea5e9]',
    brilho: 'radial-gradient(circle at 85% 10%, rgb(224 242 254 / 0.30), transparent 42%), radial-gradient(circle at 10% 90%, rgb(12 74 110 / 0.25), transparent 45%)',
    barra: 'bg-black/12 border-white/16',
    coluna: 'bg-[#eff4f9]/96 border-white/60 shadow-[0_2px_10px_rgb(12_74_110/0.16)]',
    colunaAlvo: 'ring-2 ring-white/90 bg-[#e0f2fe]',
    novaColuna: 'bg-white/20 text-white hover:bg-white/28 border-white/25',
    rolagem: 'rolagem-quadro',
  },
  {
    id: 'esmeralda',
    nome: 'Esmeralda',
    claro: false,
    amostra: 'linear-gradient(135deg, #065f46 0%, #0d9488 100%)',
    quadro: 'bg-linear-135 from-[#065f46] via-[#0f766e] to-[#0d9488]',
    brilho: 'radial-gradient(circle at 82% 8%, rgb(153 246 228 / 0.24), transparent 42%), radial-gradient(circle at 12% 92%, rgb(6 78 59 / 0.30), transparent 46%)',
    barra: 'bg-black/14 border-white/14',
    coluna: 'bg-[#eff3f2]/96 border-white/60 shadow-[0_2px_10px_rgb(6_78_59/0.18)]',
    colunaAlvo: 'ring-2 ring-white/90 bg-[#e6f7f4]',
    novaColuna: 'bg-white/18 text-white hover:bg-white/26 border-white/25',
    rolagem: 'rolagem-quadro',
  },
  {
    id: 'lavanda',
    nome: 'Lavanda',
    claro: false,
    amostra: 'linear-gradient(135deg, #4338ca 0%, #7c3aed 100%)',
    quadro: 'bg-linear-135 from-[#3730a3] via-[#5b3fc4] to-[#7c3aed]',
    brilho: 'radial-gradient(circle at 84% 12%, rgb(221 214 254 / 0.26), transparent 42%), radial-gradient(circle at 10% 90%, rgb(46 16 101 / 0.28), transparent 48%)',
    barra: 'bg-black/14 border-white/14',
    coluna: 'bg-[#f2f1f8]/96 border-white/60 shadow-[0_2px_10px_rgb(46_16_101/0.18)]',
    colunaAlvo: 'ring-2 ring-white/90 bg-[#efeafd]',
    novaColuna: 'bg-white/18 text-white hover:bg-white/26 border-white/25',
    rolagem: 'rolagem-quadro',
  },
  {
    id: 'ardosia',
    nome: 'Noite',
    claro: false,
    amostra: 'linear-gradient(135deg, #0d1e3d 0%, #1e293b 60%, #334155 100%)',
    quadro: 'bg-linear-135 from-[#0d1e3d] via-[#172540] to-[#26354d]',
    brilho: 'radial-gradient(circle at 80% 10%, rgb(96 165 250 / 0.18), transparent 42%), radial-gradient(circle at 15% 88%, rgb(0 71 186 / 0.24), transparent 45%)',
    barra: 'bg-white/6 border-white/10',
    coluna: 'bg-[#eff3f8]/97 border-white/50 shadow-[0_4px_14px_rgb(0_0_0/0.24)]',
    colunaAlvo: 'ring-2 ring-celeste bg-[#e4ecfb]',
    novaColuna: 'bg-white/12 text-white hover:bg-white/20 border-white/18',
    rolagem: 'rolagem-quadro',
  },
  {
    id: 'claro',
    nome: 'Claro',
    claro: true,
    amostra: 'linear-gradient(135deg, #e5ebf3 0%, #f1f5fa 100%)',
    quadro: 'bg-linear-135 from-[#e6ecf4] via-[#ebf0f7] to-[#e2e9f3] border border-borda',
    brilho: 'radial-gradient(circle at 88% 8%, rgb(0 71 186 / 0.06), transparent 40%)',
    barra: 'bg-white/75 border-borda',
    coluna: 'bg-[#f8fafc] border-borda shadow-[0_2px_8px_rgb(13_30_61/0.06)]',
    colunaAlvo: 'ring-2 ring-marca-600/60 bg-marca-50',
    novaColuna: 'bg-white/75 text-texto-2 hover:bg-white hover:text-marca-700 border-borda-forte',
    rolagem: 'rolagem-quadro-claro',
  },
];

export const TEMA_PADRAO = TEMAS[0];

export const obterTema = (temaId) => TEMAS.find(t => t.id === temaId) ?? TEMA_PADRAO;

const chaveTema = (quadroId) => `cf_quadro_tema:${quadroId}`;

export function lerTemaQuadro(quadroId) {
  if (!quadroId) return TEMA_PADRAO.id;
  try {
    const salvo = localStorage.getItem(chaveTema(quadroId));
    return TEMAS.some(t => t.id === salvo) ? salvo : TEMA_PADRAO.id;
  } catch {
    return TEMA_PADRAO.id;
  }
}

export function salvarTemaQuadro(quadroId, temaId) {
  if (!quadroId) return;
  try {
    localStorage.setItem(chaveTema(quadroId), temaId);
  } catch { /* sem armazenamento */ }
}

/** Nomes amigáveis das 8 cores da paleta (P em backend/src/compartilhado/categorias-prontas.js). */
export const NOMES_ETIQUETA = {
  '#0047ba': 'Azul',
  '#ec7a3c': 'Laranja',
  '#38bdf8': 'Celeste',
  '#e0a100': 'Amarelo',
  '#7a5ce6': 'Violeta',
  '#9f1239': 'Vinho',
  '#a8561c': 'Marrom',
  '#e0609a': 'Rosa',
};

export const nomeEtiqueta = (cor) => NOMES_ETIQUETA[cor?.toLowerCase?.()] ?? 'Etiqueta';

/* Acentos visuais discretos por coluna (topo e pontinho do cabeçalho). */
const ACENTOS_COLUNA = [
  { faixa: 'bg-marca-600',   ponto: 'bg-marca-600',   iconeFundo: 'bg-marca-50 text-marca-600',     icone: 'tarefas' },
  { faixa: 'bg-laranja-600', ponto: 'bg-laranja-600', iconeFundo: 'bg-laranja-100 text-laranja-700', icone: 'relogio' },
  { faixa: 'bg-violeta-600', ponto: 'bg-violeta-600', iconeFundo: 'bg-violeta-100 text-violeta-700', icone: 'brilho' },
  { faixa: 'bg-azul-600',    ponto: 'bg-azul-600',    iconeFundo: 'bg-azul-100 text-azul-700',       icone: 'etiqueta' },
];
const ACENTO_FEITO = { faixa: 'bg-verde-600', ponto: 'bg-verde-600', iconeFundo: 'bg-verde-100 text-verde-700', icone: 'check' };

export function acentoColuna(indice, ultima = false, total = 1) {
  if (ultima && total >= 2) return ACENTO_FEITO;
  return ACENTOS_COLUNA[indice % ACENTOS_COLUNA.length];
}

export const fmtPrazo = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * Classificação visual do prazo do cartão (usada no quadro e no modal).
 * Na última coluna (costuma ser "Feito"), o prazo aparece como concluído.
 */
export function statusPrazo(iso, ultimaColuna = false) {
  if (!iso) return null;
  const dif = diasEntre(hojeIso(), iso);
  if (ultimaColuna) {
    return {
      tom: 'feito',
      curto: fmtPrazo(iso),
      detalhe: 'Concluído',
      icone: 'check',
      classe: 'bg-verde-100 text-verde-700',
    };
  }
  if (dif < 0) {
    const dias = -dif;
    return {
      tom: 'atrasado',
      curto: fmtPrazo(iso),
      detalhe: dias === 1 ? 'Atrasado há 1 dia' : `Atrasado há ${dias} dias`,
      icone: 'relogio',
      classe: 'bg-vermelho-100 text-vermelho-700',
    };
  }
  if (dif === 0) {
    return {
      tom: 'hoje',
      curto: 'Hoje',
      detalhe: 'Vence hoje',
      icone: 'relogio',
      classe: 'bg-amarelo-100 text-amarelo-700',
    };
  }
  if (dif === 1) {
    return {
      tom: 'hoje',
      curto: 'Amanhã',
      detalhe: 'Vence amanhã',
      icone: 'relogio',
      classe: 'bg-amarelo-100 text-amarelo-700',
    };
  }
  return {
    tom: 'futuro',
    curto: fmtPrazo(iso),
    detalhe: `Vence em ${dif} dias`,
    icone: 'calendario',
    classe: 'bg-superficie-2 text-texto-2',
  };
}

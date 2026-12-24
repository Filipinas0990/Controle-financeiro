/* ------------------------------------------------------------------ *
 *  Classes Tailwind reaproveitadas
 *
 *  Peças que aparecem em muitas telas (botão, card, campo…). Cada
 *  função devolve a lista de classes já sem conflito: nunca juntamos
 *  duas classes que mexem na mesma propriedade (h-10 com h-8, por
 *  exemplo), porque no Tailwind quem ganha é a ordem do CSS gerado,
 *  não a ordem em que as classes aparecem no className.
 * ------------------------------------------------------------------ */

/** Junta classes, ignorando valores falsos: cx('a', cond && 'b'). */
export const cx = (...classes) => classes.filter(Boolean).join(' ');

/* Botões --------------------------------------------------------------- */

const BTN = 'inline-flex items-center justify-center whitespace-nowrap border font-semibold no-underline cursor-pointer '
  + 'transition-[background-color,border-color,color,transform] duration-150 not-disabled:active:translate-y-px '
  + 'disabled:opacity-60 disabled:cursor-progress [&>span]:inline-flex';

const BTN_VARIANTE = {
  primario:   'bg-marca-700 border-transparent text-sobre-marca not-disabled:hover:bg-marca-800',
  marca:      'bg-marca-600 border-transparent text-sobre-marca shadow-xs not-disabled:hover:bg-marca-800',
  secundario: 'bg-superficie border-borda-forte text-texto not-disabled:hover:bg-superficie-2',
  fantasma:   'bg-transparent border-transparent text-texto-2 not-disabled:hover:bg-superficie-2 not-disabled:hover:text-texto',
  perigo:     'bg-vermelho-600 border-transparent text-superficie not-disabled:hover:bg-vermelho-700',
  claro:      'bg-superficie border-marca-700/20 text-marca-700 hover:border-marca-600',
  contorno:   'bg-superficie border-marca-600 text-marca-700 not-disabled:hover:bg-marca-50',
};

const BTN_TAMANHO = {
  md:     'h-11 px-4 gap-2 rounded-lg text-md [&_svg]:size-4.25',
  grande: 'h-11.5 px-5 gap-2 rounded-xl text-md [&_svg]:size-4.25',
  sm:     'h-9 px-3 gap-1.5 rounded-lg text-xs [&_svg]:size-3.75',
};

/** btn('primario', { tamanho: 'grande', bloco: true }) */
export const btn = (variante = 'secundario', { tamanho = 'md', bloco = false } = {}) =>
  cx(BTN, BTN_VARIANTE[variante], BTN_TAMANHO[tamanho], bloco && 'w-full');

/* Botão só com ícone ----------------------------------------------------- */

const ICONE_BTN = 'relative inline-grid place-items-center shrink-0 bg-transparent cursor-pointer no-underline '
  + 'transition-colors duration-150 disabled:opacity-50 disabled:cursor-progress';

const ICONE_BTN_VARIANTE = {
  padrao:    'text-texto-2 hover:bg-superficie-2 hover:text-texto',
  perigo:    'text-texto-2 hover:bg-vermelho-100 hover:text-vermelho-700',
  confirmar: 'text-marca-700 hover:bg-marca-100 hover:text-marca-800',
};

const ICONE_BTN_TAMANHO = {
  md: 'size-9.5 rounded-lg',
  sm: 'size-8 rounded-md [&_svg]:size-4',
};

export const iconeBtn = (variante = 'padrao', { tamanho = 'md' } = {}) =>
  cx(ICONE_BTN, ICONE_BTN_VARIANTE[variante], ICONE_BTN_TAMANHO[tamanho]);

/** Título de página (h1): Fraunces 38px, peso 400. */
export const tituloPagina = 'font-titulo text-pagina font-normal leading-[1.1] tracking-[-0.015em]';

/** Link de texto com seta: "Ver todas →" */
export const linkSeta = 'inline-flex items-center gap-1.5 text-sm font-bold text-marca-700 no-underline whitespace-nowrap cursor-pointer '
  + '[&_svg]:size-3.75 [&_svg]:transition-transform [&_svg]:duration-150 hover:[&_svg]:translate-x-0.5';

/* Cards ------------------------------------------------------------------ */

const CARD = 'min-w-0 flex flex-col border rounded-2xl shadow-card print:break-inside-avoid print:shadow-none';

// No celular o card perde 4px de cada lado: sobra mais largura para gráfico e texto.
const CARD_VARIANTE = {
  padrao:     'relevo gap-4 p-5 sm:p-6 bg-superficie border-borda',
  lista:      'relevo gap-0 p-0 bg-superficie border-borda',
  categorias: 'relevo gap-4.5 p-5 sm:p-6 bg-superficie border-borda',
  futuro:     'gap-4 p-5 sm:p-6 bg-linear-135 from-marca-100 to-superficie border-marca-600/18',
};

export const card = (variante = 'padrao') => cx(CARD, CARD_VARIANTE[variante]);
export const cardTopo   = 'flex justify-between items-start gap-4';
export const cardTitulo = 'text-lg font-bold tracking-snug';
export const cardSub    = 'text-xs text-texto-2 mt-1';
export const cardMeio   = 'flex justify-between items-center gap-3 flex-wrap';
export const cardNota   = 'text-2xs text-texto-2';

/** Grades de cards */
export const grade = {
  fluxo:  'grid gap-4 grid-cols-1 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]',
  metade: 'grid gap-4 grid-cols-1 lg:grid-cols-2',
};

/** Linha de KPIs: 4 (ou 3) no desktop, 2 no tablet, 1 no celular. */
export const kpis = (colunas = 4) =>
  cx('grid gap-4 grid-cols-1 sm:grid-cols-2', colunas === 3 ? '2xl:grid-cols-3' : '2xl:grid-cols-4');

/* Formulários ------------------------------------------------------------- */

export const campo       = 'flex flex-col gap-1.5';
export const campoRotulo = 'text-xs font-semibold text-texto-2 [&_small]:font-medium [&_small]:text-texto-3 [&_small]:text-[length:inherit]';
export const campos2     = 'grid gap-3 grid-cols-1 sm:grid-cols-2';
export const erro        = 'text-vermelho-600 text-sm min-h-[1.15em] empty:min-h-0';

const FOCO = 'focus:outline-none focus:border-marca-600 focus:ring-3 focus:ring-marca-600/18';

/** Em tela de toque, campo com letra menor que 16px faz o iPhone dar zoom ao tocar nele. */
const TOQUE_16 = 'sem-hover:text-[16px]';

const INPUT = 'border border-borda-forte rounded-lg bg-superficie text-base transition-[border-color,box-shadow] duration-150 placeholder:text-texto-3 '
  + `[&::-webkit-date-and-time-value]:text-left ${TOQUE_16} ${FOCO}`;   // data alinhada à esquerda no iPhone

const INPUT_TIPO = {
  padrao: 'block h-11 w-full px-3.5',
  moeda:  'block h-11 w-full pl-10.5 pr-3.5 tabular-nums',
  mini:   'inline-block h-9 w-18 px-2 text-center',
};

export const campoInput = (tipo = 'padrao') => cx(INPUT, INPUT_TIPO[tipo]);

/** "R$" dentro do campo de valor */
export const campoMoeda       = 'relative block';
export const campoMoedaPrefixo = 'absolute left-3.5 top-1/2 -translate-y-1/2 text-texto-3 font-semibold text-md pointer-events-none';

/** <select> com a setinha desenhada por nós (componente Seletor). */
const SELECT = `appearance-none border rounded-lg bg-superficie cursor-pointer pr-8.5 ${TOQUE_16} ${FOCO}`;

const SELECT_TAMANHO = {
  md:    'h-9 pl-3 text-sm border-borda',
  sm:    'h-8.5 pl-3 text-xs border-borda',
  campo: 'h-11 w-full pl-3.5 text-base border-borda-forte',
};

export const seletor = (tamanho = 'md') => cx(SELECT, SELECT_TAMANHO[tamanho]);

/** Caixa de busca com lupa */
export const busca = `h-9 w-full sm:w-52.5 pl-8.5 pr-3 border border-borda rounded-lg bg-fundo-2 text-sm placeholder:text-texto-3 ${TOQUE_16} ${FOCO}`;

/* Textos ----------------------------------------------------------------- */

/** Rótulo pequeno em caixa alta acima de títulos. */
export const eyebrow = (variante = 'padrao') => cx(
  'inline-flex items-center text-2xs font-bold tracking-widest uppercase',
  variante === 'icone'
    ? 'gap-2.5 text-marca-700'
    : cx(
      "gap-2 before:content-[''] before:size-1.5 before:rounded-full",
      variante === 'claro' ? 'text-celeste-clara before:bg-celeste-clara' : 'text-marca-700 before:bg-marca-600',
    ),
);

/** Títulos de seção pequenos ("HISTÓRICO") */
export const rotuloSecao = 'text-2xs font-bold tracking-wider uppercase text-texto-3 mb-1.5';

/** Texto só para leitores de tela */
export const sr = 'sr-only';

/* Tabelas ---------------------------------------------------------------- */

/** No celular a rolagem lateral vai até a borda do card (que tem p-5 nessa largura). */
export const tabelaWrap = 'relative overflow-x-auto print:mx-0 print:overflow-visible -mx-5 sm:mx-0';

/**
 * A primeira coluna (mês, categoria…) fica parada enquanto o resto rola para o lado.
 * No celular o recuo de 20px do card vai para dentro da primeira e da última célula:
 * assim a coluna parada cobre até a borda e nada aparece à esquerda dela.
 */
const COLUNA_FIXA = '[&_th:first-child]:sticky [&_th:first-child]:left-0 [&_th:first-child]:z-1 max-lg:[&_th:first-child]:bg-superficie '
  + '[&_td:first-child]:sticky [&_td:first-child]:left-0 [&_td:first-child]:z-1 max-lg:[&_td:first-child]:bg-superficie [&_td:first-child]:whitespace-nowrap '
  + 'max-sm:[&_th:first-child]:pl-5 max-sm:[&_td:first-child]:pl-5 max-sm:[&_th:last-child]:pr-5 max-sm:[&_td:last-child]:pr-5 ';

export const tabela = `w-full border-collapse text-sm ${COLUNA_FIXA}`
  + '[&_th]:text-left [&_th]:px-2.5 [&_th]:py-2 [&_th]:border-b [&_th]:border-borda [&_th]:whitespace-nowrap '
  + '[&_th]:text-2xs [&_th]:font-bold [&_th]:tracking-wider [&_th]:uppercase [&_th]:text-texto-3 '
  + '[&_td]:p-2.5 [&_td]:border-b [&_td]:border-borda [&_td]:tabular-nums '
  + '[&_th:not(:first-child)]:text-right [&_td:not(:first-child)]:text-right '
  + '[&_tr:last-child_td]:border-b-0 [&_td_small]:text-texto-3';

/** Valor negativo em tabelas */
export const neg = 'text-vermelho-600';

/* Selos ------------------------------------------------------------------ */

const SELO_TOM = {
  bom:      'bg-marca-100 text-marca-800',
  atencao:  'bg-amarelo-100 text-amarelo-700',
  critico:  'bg-vermelho-100 text-vermelho-700',
  neutro:   'bg-superficie-2 text-texto-2',
  destaque: 'bg-white/12 text-white',     // sobre o card verde-escuro
};

/** Pílula de variação ("↑ 12%") */
export const delta = (tom = 'neutro') =>
  cx('self-start px-2.25 py-0.75 rounded-full text-2xs font-bold [&_small]:font-medium [&_small]:opacity-80 [&_small]:text-[length:inherit]', SELO_TOM[tom]);

/** Selo de saúde (regra 50-30-20) */
export const seloSaude = (tom = 'bom') =>
  cx('self-start inline-flex items-center gap-1.75 px-2.75 py-1.25 rounded-full text-xs font-bold [&_svg]:size-3.75', SELO_TOM[tom]);

/** Quadradinho com ícone ao lado de títulos */
export const seloIcone = (suave = false) => cx(
  'inline-grid place-items-center shrink-0 rounded-chip [&_svg]:size-4.25',
  suave ? 'size-9 bg-superficie-2 text-texto-2' : 'size-7.5 bg-superficie text-marca-700 ring-1 ring-marca-600/15',
);

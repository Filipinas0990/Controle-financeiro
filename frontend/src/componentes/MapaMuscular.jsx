import { GRUPOS } from '../../../backend/src/compartilhado/treinos.js';
import { cx } from '../estilos/classes.js';

/* ------------------------------------------------------------------ *
 *  Mapa do corpo: frente e costas, com os 16 músculos de Treinos
 *
 *  Desenho próprio, simples (não é anatomia de verdade): cada músculo é
 *  uma ou mais formas. O lado esquerdo é desenhado e espelhado.
 *  Cores: principal (laranja), auxiliar (laranja claro) e marcado (para
 *  filtro, dor ou região a poupar). Com `aoTocar`, cada músculo vira botão.
 * ------------------------------------------------------------------ */

// [músculo, caminho, espelhar?]
const FRENTE = [
  ['pescoco', 'M54 30 Q60 34 66 30 L67 40 Q60 43 53 40 Z', false],
  ['trapezio', 'M53 40 Q46 42 39 47 Q46 49.5 52.5 47.5 Z', true],
  ['ombros', 'M38 47 Q28 48 25 58 Q24 66 27 71 Q31 62 39 57 Q42 51 38 47 Z', true],
  ['peito', 'M41 52 Q50 49 58.5 51 L58.5 72 Q50 76 42 72 Q37 63 41 52 Z', true],
  ['biceps', 'M27 73 Q24 82 24 92 Q27 96 31 93 Q35 83 34 73 Q30 69 27 73 Z', true],
  ['antebraco', 'M24 96 Q20 108 19 122 Q22 126 25 124 Q31 110 32 96 Q28 93 24 96 Z', true],
  ['abdomen', 'M48 77 Q60 80 72 77 L71 112 Q60 118 49 112 Z', false],
  ['abdomen', 'M41 75 Q45 76 47 78 L48 112 Q43 109 41 101 Q39 88 41 75 Z', true],
  ['abdutores', 'M40 104 Q42 110 46 116 Q44 122 41 124 Q37 116 40 104 Z', true],
  ['quadriceps', 'M42 124 Q50 122 55 130 Q56 152 52 176 Q46 180 42 175 Q36 150 42 124 Z', true],
  ['adutores', 'M55.5 131 Q59.5 134 59.5 142 Q58.5 156 55.5 168 Q54.5 150 55.5 131 Z', true],
  ['panturrilha', 'M42 192 Q39 206 42 226 Q45 230 48 226 Q51 208 50 192 Q46 188 42 192 Z', true],
];

const COSTAS = [
  ['pescoco', 'M54 30 Q60 33 66 30 L66 37 Q60 39 54 37 Z', false],
  ['trapezio', 'M53 37 Q60 40 67 37 Q72 42 80 46 Q70 52 60 70 Q50 52 40 46 Q48 42 53 37 Z', false],
  ['ombros', 'M38 47 Q28 48 25 58 Q24 66 27 71 Q31 62 39 57 Q42 51 38 47 Z', true],
  ['costas', 'M41 56 Q48 58 57.5 69 L58 96 Q50 100 44 95 Q37 78 41 56 Z', true],
  ['triceps', 'M27 72 Q23 82 24 93 Q28 96 32 92 Q35 82 34 72 Q30 68 27 72 Z', true],
  ['antebraco', 'M24 96 Q20 108 19 122 Q22 126 25 124 Q31 110 32 96 Q28 93 24 96 Z', true],
  ['lombar', 'M50 99 Q60 103 70 99 L70 112 Q60 116 50 112 Z', false],
  ['abdutores', 'M41 106 Q47 104 52.5 108 L51 116.5 Q45 118.5 40 115 Z', true],
  ['gluteos', 'M41 117.5 Q50 114.5 59.5 119 L59.5 138 Q50 144 42 139 Q37 128 41 117.5 Z', true],
  ['posterior', 'M42 143 Q50 147 55.5 145 Q57 162 53 180 Q47 184 43 180 Q38 162 42 143 Z', true],
  ['adutores', 'M56.5 146 Q59.5 150 59.5 158 L56.5 170 Q55.5 158 56.5 146 Z', true],
  ['panturrilha', 'M41 191 Q36 203 40 219 Q45 225 49 219 Q53 203 49 191 Q45 187 41 191 Z', true],
];

// Partes sem músculo (cabeça, mãos, joelhos, pés e quadril), só para dar a forma.
const NEUTRAS = [
  ['elipse', 60, 17, 11, 14, false],
  ['elipse', 19.5, 132, 4.5, 7, true],
  ['elipse', 47.5, 184.5, 5, 4.5, true],
  ['elipse', 45.5, 236, 5.5, 8, true],
];
const QUADRIL_FRENTE = 'M49 115 Q60 121 71 115 L69 128 Q60 133 51 128 Z';

/** Músculos que só aparecem de costas (a miniatura escolhe o lado por eles). */
const SO_COSTAS = new Set(['costas', 'triceps', 'lombar', 'gluteos', 'posterior']);

const ESPELHO = 'translate(120 0) scale(-1 1)';

const TOM_MARCADO = {
  marca:    'fill-marca-600',
  vermelho: 'fill-vermelho-600',
  verde:    'fill-verde-600',
};

function Figura({ formas, frente, cor, aoTocar, rotulo, classe }) {
  const desenho = (m, d, chave) => {
    const tocavel = !!aoTocar;
    return (
      <path key={chave} d={d} className={cx(cor(m), 'stroke-superficie [stroke-width:0.6]', tocavel && 'cursor-pointer transition-[fill] duration-150 hover:opacity-85')}
            onClick={tocavel ? () => aoTocar(m) : undefined}>
        <title>{GRUPOS[m]}</title>
      </path>
    );
  };
  return (
    <svg viewBox="0 0 120 250" className={classe} role="img" aria-label={rotulo}>
      <g className="fill-[#e8ecf2]">
        {NEUTRAS.map(([, cx0, cy, rx, ry, espelhar], i) => (
          // eslint-disable-next-line react/no-array-index-key -- formas fixas
          <g key={i}>
            <ellipse cx={cx0} cy={cy} rx={rx} ry={ry} />
            {espelhar && <ellipse cx={cx0} cy={cy} rx={rx} ry={ry} transform={ESPELHO} />}
          </g>
        ))}
        {frente && <path d={QUADRIL_FRENTE} />}
      </g>
      {formas.map(([m, d, espelhar], i) => (
        // eslint-disable-next-line react/no-array-index-key -- formas fixas
        <g key={i}>
          {desenho(m, d, 'e')}
          {espelhar && <g transform={ESPELHO}>{desenho(m, d, 'd')}</g>}
        </g>
      ))}
    </svg>
  );
}

/**
 * <MapaMuscular principal={['peito']} auxiliar={['triceps']} />
 * marcados: músculos destacados com `tomMarcado` (filtro, dor, poupar).
 * vista: 'ambas' | 'frente' | 'costas' | 'auto' (auto: o lado do principal).
 */
export function MapaMuscular({
  principal = [], auxiliar = [], marcados = [], tomMarcado = 'marca', aoTocar, vista = 'ambas', className = '', legendas = true,
}) {
  const p = new Set(principal);
  const a = new Set(auxiliar);
  const mk = new Set(marcados);
  const cor = m => (mk.has(m) ? TOM_MARCADO[tomMarcado]
    : p.has(m) ? 'fill-laranja-600'
      : a.has(m) ? 'fill-laranja-600/40'
        : 'fill-[#d5dce6]');

  let lados = vista === 'ambas' ? ['frente', 'costas'] : [vista];
  if (vista === 'auto') lados = [[...p][0] && SO_COSTAS.has([...p][0]) ? 'costas' : 'frente'];

  const resumo = [...p].map(m => GRUPOS[m]).join(', ') || 'nenhum músculo';
  return (
    <div className={cx('flex items-start justify-center gap-3', className)}>
      {lados.map(lado => (
        <figure key={lado} className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <Figura formas={lado === 'frente' ? FRENTE : COSTAS} frente={lado === 'frente'} cor={cor} aoTocar={aoTocar}
                  rotulo={`Corpo de ${lado}: ${resumo}`} classe="block h-auto w-full max-w-36" />
          {legendas && lados.length > 1 && <figcaption className="text-2xs font-semibold uppercase tracking-wider text-texto-3">{lado === 'frente' ? 'Frente' : 'Costas'}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

/** Legenda das cores (principal, auxiliar, sem trabalho). */
export function LegendaMapa({ marcado }) {
  const item = (classe, texto) => (
    <span className="inline-flex items-center gap-1.5"><span className={cx('size-2.5 rounded-full', classe)} />{texto}</span>
  );
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-2">
      {marcado ? item(marcado.classe, marcado.texto) : <>
        {item('bg-laranja-600', 'Principal')}
        {item('bg-laranja-600/40', 'Auxiliar')}
      </>}
      {item('bg-[#d5dce6]', 'Sem trabalho')}
    </div>
  );
}

/** Miniatura de um exercício (lado escolhido pelo músculo principal). */
export function MiniaturaMusculo({ grupo, auxiliares = [], className = '' }) {
  return (
    <span className={cx('grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-superficie-2', className)} aria-hidden="true">
      <MapaMuscular principal={[grupo]} auxiliar={auxiliares} vista="auto" legendas={false} className="h-11 w-6 [&_figure]:gap-0" />
    </span>
  );
}

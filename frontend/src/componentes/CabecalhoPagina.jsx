import { cx, eyebrow, tituloPagina } from '../estilos/classes.js';

/** Título da página. `acoes`: botões à direita (registrar lançamento fica no topo do app). */
export function CabecalhoPagina({ eyebrow: rotulo, titulo, sub, acoes }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <p className={eyebrow()}>{rotulo}</p>
        <h1 className={cx('mt-2.5 mb-2', tituloPagina)}>{titulo}</h1>
        <p className="text-base text-texto-2">{sub}</p>
      </div>
      {acoes && <div className="flex flex-wrap gap-2.5 print:hidden">{acoes}</div>}
    </header>
  );
}

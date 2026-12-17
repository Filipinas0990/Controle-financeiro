import { cx } from '../estilos/classes.js';

/** Pílula de filtro (Todas, Receitas, 6 meses…), com a contagem opcional ao lado. */
export function Filtro({ ativo, rotulo, conta, ...props }) {
  return (
    <button
      className={cx(
        'inline-flex h-8.5 items-center gap-1.75 rounded-full border px-3 text-sm font-semibold cursor-pointer transition-[background-color,border-color,color] duration-150',
        ativo ? 'border-verde-800 bg-verde-800 text-white' : 'border-borda bg-superficie text-texto-2 hover:border-borda-forte hover:text-texto',
      )}
      aria-pressed={ativo}
      {...props}
    >
      {rotulo}
      {conta != null && (
        <span className={cx('rounded-full px-1.75 py-px text-2xs', ativo ? 'bg-white/16 text-white' : 'bg-superficie-2 text-texto-2')}>{conta}</span>
      )}
    </button>
  );
}

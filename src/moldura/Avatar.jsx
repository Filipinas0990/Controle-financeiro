import { useEstado } from '../hooks/useEstado.js';
import { cx } from '../estilos/classes.js';

export const nomeDoUsuario = u => u?.nome || u?.email || 'Visitante';

/** Inicial do nome dentro de um círculo. Vira botão (maior, no topo) quando recebe onClick. */
export function Avatar({ tamanho = 'md', destaque = false, className = '', ...props }) {
  const { usuario } = useEstado();
  const inicial = (nomeDoUsuario(usuario).trim()[0] || '?').toUpperCase();
  const cor = destaque
    ? 'bg-white text-verde-700 shadow-[0_1px_2px_rgb(23_32_27/0.08)]'
    : 'bg-verde-100 text-verde-700';
  const base = cx('grid shrink-0 place-items-center rounded-full font-bold', cor);
  if (props.onClick) {
    return (
      <button
        className={cx(base, 'size-11 text-base cursor-pointer transition-shadow duration-150 hover:shadow-[0_0_0_3px_var(--color-verde-100),0_0_0_4px_rgb(35_129_90/0.25)]', className)}
        {...props}
      >
        {inicial}
      </button>
    );
  }
  const medida = tamanho === 'sm' ? 'size-9 text-sm' : 'size-10 text-base';
  return <span className={cx(base, medida, className)}>{inicial}</span>;
}

import { useEstado } from '../hooks/useEstado.js';
import { cx } from '../estilos/classes.js';

export const nomeDoUsuario = u => u?.nome || u?.email || 'Visitante';

/** Inicial do nome dentro de um círculo. Vira botão (maior, no topo) quando recebe onClick. */
export function Avatar({ tamanho = 'md', destaque = false, className = '', ...props }) {
  const { usuario } = useEstado();
  const inicial = (nomeDoUsuario(usuario).trim()[0] || '?').toUpperCase();
  const cor = destaque
    ? 'bg-superficie text-marca-700 shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
    : 'bg-marca-100 text-marca-700';
  const base = cx('grid shrink-0 place-items-center rounded-full font-bold', cor);
  if (props.onClick) {
    return (
      <button
        className={cx(base, 'size-11 text-base cursor-pointer transition-shadow duration-150 hover:shadow-[0_0_0_3px_var(--color-marca-100),0_0_0_4px_var(--color-marca-600)]', className)}
        {...props}
      >
        {inicial}
      </button>
    );
  }
  const medida = tamanho === 'sm' ? 'size-9 text-sm' : 'size-10 text-base';
  return <span className={cx(base, medida, className)}>{inicial}</span>;
}

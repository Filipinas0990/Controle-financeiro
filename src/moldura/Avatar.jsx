import { useEstado } from '../hooks/useEstado.js';
import { cx } from '../estilos/classes.js';

export const nomeDoUsuario = u => u?.nome || u?.email || 'Visitante';

/** Inicial do nome dentro de um círculo. Vira botão (maior, no topo) quando recebe onClick. */
export function Avatar(props) {
  const { usuario } = useEstado();
  const inicial = (nomeDoUsuario(usuario).trim()[0] || '?').toUpperCase();
  const base = 'grid shrink-0 place-items-center rounded-full bg-verde-100 text-base font-bold text-verde-700';
  return props.onClick
    ? (
      <button
        className={cx(base, 'size-11 cursor-pointer transition-shadow duration-150 hover:shadow-[0_0_0_3px_var(--color-verde-100),0_0_0_4px_rgb(35_129_90/0.25)]')}
        {...props}
      >
        {inicial}
      </button>
    )
    : <span className={cx(base, 'size-10')}>{inicial}</span>;
}

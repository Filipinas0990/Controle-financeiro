import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/**
 * Bolinha na cor da categoria com o ícone dela em branco.
 * cat: { cor, icone } (vem de infoCategoria ou de usoDosLimites).
 * pequeno: 32px em vez de 36px. Só enfeite: o nome da categoria sempre aparece ao lado.
 */
export function IconeCategoria({ cat, pequeno = false }) {
  return (
    <span
      className={cx(
        'grid shrink-0 place-items-center rounded-full text-white',
        pequeno ? 'size-8 [&_svg]:size-4' : 'size-9 [&_svg]:size-4.5',
      )}
      style={{ background: cat.cor }}
      aria-hidden="true"
    >
      <Icone nome={cat.icone} />
    </span>
  );
}

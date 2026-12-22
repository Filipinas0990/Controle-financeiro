import { cx } from '../estilos/classes.js';

/** Bolinha de cor (legendas, avisos). Sem `cor`, fica cinza. */
export function Ponto({ cor, className = '' }) {
  return (
    <i
      className={cx('inline-block size-2 shrink-0 rounded-full', !cor && 'bg-texto-3', className)}
      style={cor ? { background: cor } : undefined}
    />
  );
}

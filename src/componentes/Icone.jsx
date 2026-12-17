import { cx } from '../estilos/classes.js';
import { ICONES } from './icones.js';

/**
 * <Icone nome="check" /> — SVG com a cor do texto (currentColor), 18px.
 * Para outro tamanho, quem usa ajusta: className="size-5" ou, no pai,
 * [&_svg]:size-4.
 */
export function Icone({ nome, className = '' }) {
  // Duas classes size-* juntas brigariam; o tamanho de quem usa vence.
  const temTamanho = /(^|\s)size-/.test(className);
  return (
    <svg
      className={cx('block shrink-0', !temTamanho && 'size-4.5', className)}
      viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      // Os desenhos são texto fixo de icones.js, nunca dado do usuário.
      dangerouslySetInnerHTML={{ __html: ICONES[nome] || '' }}
    />
  );
}

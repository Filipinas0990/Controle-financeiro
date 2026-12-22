import { cx, seletor } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/**
 * <select> com a setinha do app. tamanho: 'md' | 'sm' | 'campo' (formulário).
 * className vai para a caixa; classeSelect, para o <select>; os demais props, para o <select>.
 */
export function Seletor({ tamanho = 'md', className = '', classeSelect = '', children, ...props }) {
  const Caixa = tamanho === 'campo' ? 'span' : 'label';
  return (
    <Caixa className={cx('relative items-center', tamanho === 'campo' ? 'flex' : 'inline-flex', className)}>
      <select className={cx(seletor(tamanho), classeSelect)} {...props}>{children}</select>
      <Icone nome="chev-baixo" className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-texto-3 pointer-events-none" />
    </Caixa>
  );
}

import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/** Quadrado verde com o ícone do app. */
export function LogoIcone({ claro = false, className = '' }) {
  return (
    <span className={cx(
      'inline-flex size-10.5 shrink-0 items-center justify-center rounded-xl text-white [&_svg]:size-5.5 [&_svg]:stroke-[2.2]',
      claro ? 'bg-white/14' : 'bg-verde-700',
      className,
    )}>
      <Icone nome="projecoes" />
    </span>
  );
}

/** Ícone + "Controle Financeiro." (o contêiner fica com quem usa: classe `logo`). */
export function Logo({ claro = false }) {
  return (
    <>
      <LogoIcone claro={claro} />
      <span className="text-xl font-extrabold leading-[1.05] tracking-tight">
        Controle<br />Financeiro<b className={claro ? 'text-menta' : 'text-verde-600'}>.</b>
      </span>
    </>
  );
}

/** Classes do contêiner do logo. */
export const logo = (claro = false) => cx('flex items-center gap-3 no-underline', claro ? 'text-white' : 'text-texto');

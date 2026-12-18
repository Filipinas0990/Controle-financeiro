import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/** Quadrado verde com o ícone do app. */
export function LogoIcone({ claro = false, compacto = false, className = '' }) {
  return (
    <span className={cx(
      'inline-flex shrink-0 items-center justify-center text-white',
      compacto
        ? 'size-8.5 rounded-full bg-linear-135 from-verde-600 to-verde-700 shadow-[0_2px_8px_rgb(35_129_90/0.28)] [&_svg]:size-4.25 [&_svg]:stroke-[2.3]'
        : cx('size-10.5 rounded-xl [&_svg]:size-5.5 [&_svg]:stroke-[2.2]', claro ? 'bg-white/14' : 'bg-verde-700'),
      className,
    )}>
      <Icone nome="projecoes" />
    </span>
  );
}

/** Ícone + "Controle Financeiro." (o contêiner fica com quem usa: classe `logo`). */
export function Logo({ claro = false, compacto = false, classeTexto = '' }) {
  if (compacto) {
    return (
      <>
        <LogoIcone compacto />
        <span className={cx('truncate text-[15px] font-extrabold tracking-tight leading-none', classeTexto)}>
          Controle <span className="text-verde-700">Financeiro</span>
        </span>
      </>
    );
  }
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

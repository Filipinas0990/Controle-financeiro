import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/** Quadrado verde com o ícone do app. */
export function LogoIcone({ claro = false, compacto = false, className = '' }) {
  return (
    <span className={cx(
      'inline-flex shrink-0 items-center justify-center text-white',
      compacto
        ? 'size-10 rounded-full bg-linear-135 from-verde-600 to-verde-700 shadow-[0_2px_8px_rgb(35_129_90/0.28)] [&_svg]:size-5.5 [&_svg]:stroke-[2.3]'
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

/** Emblema circular da Kelmor (círculo azul com "k" branco e cauda recortada). */
export function EmblemaKelmor({ className = 'size-11' }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={cx('block shrink-0', className)}
      aria-hidden="true"
    >
      <circle cx="50" cy="50" r="49" fill="#0047BA" />
      <path
        d="M31 24H46.5V43.5L68.5 37L65.5 46.5L70.5 76H53.5L46.5 62.5V76H31V24Z"
        fill="#FFFFFF"
      />
      <path
        d="M52 50C52 46.6 54.8 44.5 59 44.5H62.2L68.5 41V59L62.2 55.5H59C54.8 55.5 52 53.4 52 50Z"
        fill="#0D1E3D"
      />
    </svg>
  );
}

/** Marca Kelmor Finanças (usada na tela de login). */
export function LogoKelmor({ claro = false, tamanho = 'md' }) {
  const grande = tamanho === 'lg';
  return (
    <div className={cx('inline-flex items-center gap-3', claro ? 'text-white' : 'text-texto')}>
      <EmblemaKelmor className={cx(
        'rounded-full ring-2',
        claro ? 'ring-white/20 shadow-[0_6px_20px_rgb(0_71_186/0.45)]' : 'ring-[#0047BA]/15 shadow-sm',
        grande ? 'size-12' : 'size-10',
      )} />
      <div className="flex flex-col leading-none">
        <span className={cx('font-extrabold tracking-tight', grande ? 'text-xl' : 'text-lg')}>
          KELMOR
        </span>
        <span className={cx(
          'mt-1 text-[10px] font-bold uppercase tracking-[0.22em]',
          claro ? 'text-[#93c5fd]' : 'text-[#0047BA]',
        )}>
          Finanças
        </span>
      </div>
    </div>
  );
}

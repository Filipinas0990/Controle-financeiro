import { cx } from '../estilos/classes.js';

/* ------------------------------------------------------------------ *
 *  Marca Kelmor Finanças
 *
 *  Emblema: círculo azul (#0047BA) com o "k" branco e o detalhe
 *  azul-marinho. O mesmo desenho vai no ícone da aba (index.html).
 * ------------------------------------------------------------------ */

export const NOME_APP = 'Kelmor Finanças';

/** Emblema circular da Kelmor. */
export function EmblemaKelmor({ className = 'size-11' }) {
  return (
    <svg viewBox="0 0 100 100" className={cx('block shrink-0', className)} aria-hidden="true">
      <circle cx="50" cy="50" r="49" fill="#0047BA" />
      <path d="M31 24H46.5V43.5L68.5 37L65.5 46.5L70.5 76H53.5L46.5 62.5V76H31V24Z" fill="#FFFFFF" />
      <path d="M52 50C52 46.6 54.8 44.5 59 44.5H62.2L68.5 41V59L62.2 55.5H59C54.8 55.5 52 53.4 52 50Z" fill="#0D1E3D" />
    </svg>
  );
}

/** Só o emblema (tela de carregamento). */
export function LogoIcone({ className = '' }) {
  return <EmblemaKelmor className={cx('size-12 rounded-full shadow-[0_6px_20px_rgb(0_71_186/0.30)]', className)} />;
}

/**
 * Emblema + "KELMOR / FINANÇAS" (o contêiner fica com quem usa: classe `logo`).
 * claro: sobre fundo escuro. compacto: menu lateral (classeTexto esconde o nome no menu recolhido).
 */
export function Logo({ claro = false, compacto = false, classeTexto = '' }) {
  return (
    <>
      <EmblemaKelmor
        className={cx(
          'rounded-full',
          compacto ? 'size-10' : 'size-12',
          claro ? 'ring-2 ring-white/20 shadow-[0_6px_20px_rgb(0_71_186/0.45)]' : 'shadow-[0_2px_8px_rgb(0_71_186/0.25)]',
        )}
      />
      <span className={cx('flex min-w-0 flex-col leading-none', classeTexto)}>
        <span className={cx('font-extrabold tracking-tight', compacto ? 'text-lg' : 'text-xl')}>KELMOR</span>
        <span className={cx('mt-1 text-[10px] font-bold uppercase tracking-[0.22em]', claro ? 'text-celeste' : 'text-marca-600')}>
          Finanças
        </span>
      </span>
    </>
  );
}

/** Classes do contêiner do logo. */
export const logo = (claro = false) => cx('flex items-center gap-3 no-underline', claro ? 'text-white' : 'text-texto');

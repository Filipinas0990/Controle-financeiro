import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';
import { Ponto } from './Ponto.jsx';

const TOM_ICONE = {
  verde:   'bg-marca-100 text-marca-700',
  laranja: 'bg-laranja-100 text-laranja-700',
  amarelo: 'bg-amarelo-100 text-amarelo-700',
};

/**
 * Card de número do topo das páginas.
 * Com `href` vira link (e `aoClicar` substitui a navegação comum).
 * `children` entra logo abaixo da nota (ex.: chip de variação).
 */
export function Kpi({ rotulo, icone, tom, valor, nota, corPonto, destaque, negativo, href, aoClicar, rotuloAria, children }) {
  const classe = cx(
    // No celular os cards ficam um embaixo do outro: um pouco mais baixos para caberem mais na tela.
    'relative flex flex-col gap-2 overflow-hidden rounded-2xl border px-5 pt-4.5 pb-4.5 shadow-card no-underline sm:min-h-37.5 print:min-h-0! print:p-3! sm:gap-2.5 sm:px-5.5 sm:pt-5.5 sm:pb-5',
    '*:relative', // o conteúdo fica acima do arco decorativo
    destaque
      ? cx('text-white', negativo ? 'bg-vinho border-vinho' : 'bg-painel border-painel')
      : 'relevo bg-superficie border-borda text-texto',
    href && 'transition-[border-color,box-shadow] duration-150 hover:border-borda-forte hover:shadow-hover',
  );
  const textoSuave = destaque ? 'text-white/78' : 'text-texto-2';

  const conteudo = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={cx('mt-2 text-sm font-semibold', textoSuave)}>{rotulo}</span>
        <span className={cx(
          'grid size-10 shrink-0 place-items-center rounded-icone [&_svg]:size-5',
          destaque ? 'border border-white/14 bg-white/10 text-white' : (TOM_ICONE[tom] || 'bg-superficie-2 text-texto-2'),
        )}>
          <Icone nome={icone} />
        </span>
      </div>
      <strong className="mt-auto whitespace-nowrap text-kpi font-extrabold tracking-tighter tabular-nums">{valor}</strong>
      <span className={cx('flex items-center gap-2 text-2xs', textoSuave)}>
        <Ponto cor={destaque ? 'rgb(255 255 255 / 0.7)' : corPonto} />{nota}
      </span>
      {children}
      {destaque && (
        <svg className="absolute! -right-6 -bottom-14 size-42.5 pointer-events-none" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="120" cy="120" r="80" className="fill-none stroke-white/6 stroke-26" />
        </svg>
      )}
    </>
  );

  if (href) {
    const clicar = aoClicar && (e => { e.preventDefault(); aoClicar(); });
    return <a className={classe} href={href} onClick={clicar} aria-label={rotuloAria}>{conteudo}</a>;
  }
  return <article className={classe}>{conteudo}</article>;
}

import { cx, linkSeta } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';
import { Ponto } from './Ponto.jsx';

const COR_PONTO = {
  laranja: 'var(--color-laranja-600)',
  verde:   'var(--color-verde-600)',
  alerta:  'var(--color-vermelho-600)',
};

/** Linha fina de contexto abaixo das abas ("● texto ......... link →"). */
export function LinhaAviso({ texto, tom = 'neutro', link, aoClicar, href }) {
  const classeLink = cx(linkSeta, 'shrink-0');
  return (
    <div className="-mt-2 flex flex-col items-start gap-1.5 text-sm text-texto-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className={cx('inline-flex items-center gap-2.5', tom === 'alerta' && 'font-semibold text-vermelho-700')}>
        <Ponto cor={COR_PONTO[tom]} />{texto}
      </span>
      {link && (href
        ? <a className={classeLink} href={href}>{link}<Icone nome="seta-dir" /></a>
        : <button className={classeLink} onClick={aoClicar}>{link}<Icone nome="seta-dir" /></button>)}
    </div>
  );
}

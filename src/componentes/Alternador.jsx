import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/* ------------------------------------------------------------------ *
 *  Opções lado a lado (tipo, situação, vigência): rádios escondidos +
 *  caixa visível. Usado nas janelas de transação e de limite.
 * ------------------------------------------------------------------ */

export function Alternador({ children, ...props }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl border border-borda bg-superficie-2 p-1" role="radiogroup" {...props}>
      {children}
    </div>
  );
}

const COR_MARCADA = {
  saida:   'peer-checked:text-laranja-700',
  entrada: 'peer-checked:text-verde-700',
  neutra:  'peer-checked:text-texto',
};

export function OpcaoAlternador({ cor = 'neutra', suave = false, icone, rotulo, ...input }) {
  return (
    <label className="relative cursor-pointer">
      <input type="radio" className="peer absolute inset-0 m-0 cursor-pointer opacity-0" {...input} />
      <span className={cx(
        'flex items-center justify-center gap-2 rounded-chip font-bold text-texto-2 [&>span]:inline-flex [&_svg]:size-4.25',
        'transition-[background-color,color,box-shadow] duration-150',
        'peer-checked:bg-superficie peer-checked:shadow-opcao',
        'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-verde-600',
        suave ? 'h-9 text-sm' : 'h-10 text-md',
        COR_MARCADA[cor],
      )}>
        <span><Icone nome={icone} /></span><span>{rotulo}</span>
      </span>
    </label>
  );
}

import { abrirModal } from '../lib/modais.js';
import { btn, cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/** Recado de "nada aqui ainda", com ícone e botão opcional. */
export function Vazio({ icone = 'brilho', titulo, children, pagina = false }) {
  return (
    <div className={cx('flex flex-col items-center gap-2 px-5 py-12 text-center text-texto-2', pagina && 'min-h-[50vh] justify-center')}>
      <span className="mb-1.5 grid size-12 place-items-center rounded-2xl bg-verde-50 text-verde-700 [&_svg]:size-6"><Icone nome={icone} /></span>
      <strong className="text-lg text-texto">{titulo}</strong>
      {children}
    </div>
  );
}

export const textoVazio = 'max-w-[42ch] text-md';

export function EstadoVazio({ titulo, texto, botao, aoClicar = () => abrirModal('transacao') }) {
  return (
    <Vazio titulo={titulo}>
      <p className={textoVazio}>{texto}</p>
      {botao && <button className={cx(btn('secundario'), 'mt-2.5')} onClick={aoClicar}><Icone nome="mais" />{botao}</button>}
    </Vazio>
  );
}

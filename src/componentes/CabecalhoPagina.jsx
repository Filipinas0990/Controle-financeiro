import { abrirModal } from '../lib/modais.js';
import { btn, cx, eyebrow } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

export function CabecalhoPagina({ eyebrow: rotulo, titulo, sub, acao = true }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-6">
      <div>
        <p className={eyebrow()}>{rotulo}</p>
        <h1 className="mt-2.5 mb-2 text-titulo font-extrabold leading-[1.15] tracking-tighter">{titulo}</h1>
        <p className="text-base text-texto-2">{sub}</p>
      </div>
      {/* Abaixo de lg o botão "+" da barra inferior faz o mesmo e não some ao rolar. */}
      {acao && (
        <button className={cx(btn('primario', { tamanho: 'grande' }), 'max-lg:hidden')} onClick={() => abrirModal('transacao')}>
          <Icone nome="mais" /> Nova transação
        </button>
      )}
    </header>
  );
}

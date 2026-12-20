import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { abrirModal } from '../../lib/modais.js';
import { hojeIso } from '../../lib/datas.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';

/* ------------------------------------------------------------------ *
 *  Um cartão no quadro: faixa da etiqueta, título, prazo e um ícone
 *  quando há descrição. Arrasta (mouse, dedo segurando, espaço no
 *  teclado) e abre a janela do cartão com clique ou Enter.
 * ------------------------------------------------------------------ */

const fmtPrazo = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function CartaoVisual({ cartao, ultimaColuna = false, flutuando = false }) {
  const vencido = cartao.prazo && !ultimaColuna && cartao.prazo < hojeIso();
  return (
    <div className={cx(
      'flex flex-col gap-1.5 rounded-xl border border-borda bg-superficie px-3 py-2.5 text-left shadow-card',
      flutuando && 'rotate-2 cursor-grabbing shadow-alta',
    )}>
      {cartao.etiqueta && <span className="h-1.5 w-10 rounded-full" style={{ background: cartao.etiqueta }} aria-hidden="true" />}
      <span className="whitespace-pre-wrap break-words text-md font-semibold text-texto">{cartao.titulo}</span>
      {(cartao.prazo || cartao.descricao) && (
        <span className="flex items-center gap-2.5 text-xs text-texto-2 [&_svg]:size-3.5">
          {cartao.prazo && (
            <span className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5', vencido ? 'bg-vermelho-100 font-semibold text-vermelho-700' : 'bg-superficie-2')}>
              <Icone nome="calendario" />{fmtPrazo(cartao.prazo)}
            </span>
          )}
          {cartao.descricao && <span title="Tem descrição"><Icone nome="comentario" /></span>}
        </span>
      )}
    </div>
  );
}

export function CartaoTarefa({ cartao, ultimaColuna }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: cartao.id, data: { tipo: 'cartao' } });
  const abrir = () => abrirModal('cartao-tarefa', { cartaoId: cartao.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx('list-none touch-manipulation select-none [-webkit-touch-callout:none]', isDragging && 'opacity-40')}
      {...attributes}
      {...listeners}
      onClick={abrir}
      // Enter abre; espaço pega para arrastar (o resto do teclado é do @dnd-kit).
      onKeyDown={(e) => { if (e.key === 'Enter' && !isDragging) { e.preventDefault(); abrir(); } else listeners?.onKeyDown?.(e); }}
      aria-label={`${cartao.titulo}. Enter abre o cartão; espaço pega para mover.`}
    >
      <div className="cursor-grab transition-transform hover:-translate-y-px active:cursor-grabbing">
        <CartaoVisual cartao={cartao} ultimaColuna={ultimaColuna} />
      </div>
    </li>
  );
}

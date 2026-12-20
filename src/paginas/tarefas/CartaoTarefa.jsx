import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { abrirModal } from '../../lib/modais.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { nomeEtiqueta, statusPrazo } from './temas.js';

/* ------------------------------------------------------------------ *
 *  Um cartão no quadro: espaçoso, nítido e com hierarquia clara —
 *  etiqueta com nome, barra lateral colorida, título maior, prévia
 *  curta da descrição e selo de prazo com status.
 * ------------------------------------------------------------------ */

export function CartaoVisual({ cartao, ultimaColuna = false, flutuando = false, interativo = false }) {
  const prazoInfo = statusPrazo(cartao.prazo, ultimaColuna);
  const temDescricao = Boolean(cartao.descricao?.trim());
  const rotuloEtiqueta = cartao.etiqueta ? nomeEtiqueta(cartao.etiqueta) : null;

  return (
    <div
      style={cartao.etiqueta ? { borderLeftColor: cartao.etiqueta } : undefined}
      className={cx(
        'group/cartao relative flex min-h-20 flex-col gap-2 rounded-2xl border bg-superficie px-3.5 py-3 text-left transition-[box-shadow,border-color,background-color,transform] duration-150 sm:min-h-22 sm:gap-2.5 sm:px-4 sm:py-3.5',
        cartao.etiqueta && 'border-l-4',
        flutuando
          ? 'rotate-2 scale-[1.02] cursor-grabbing border-marca-600/45 shadow-alta'
          : 'border-borda/90 shadow-[0_2px_6px_rgb(13_30_61/0.06)]',
        interativo && 'hover:-translate-y-0.5 hover:border-marca-600/45 hover:shadow-[0_10px_24px_rgb(13_30_61/0.11)]',
      )}
    >
      {cartao.etiqueta && (
        <div className="flex items-center pr-7">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.75 text-3xs font-bold leading-none text-texto"
            style={{ backgroundColor: `${cartao.etiqueta}1c` }}
            title={`Etiqueta ${rotuloEtiqueta}`}
          >
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: cartao.etiqueta }}
              aria-hidden="true"
            />
            {rotuloEtiqueta}
          </span>
        </div>
      )}

      {interativo && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 inline-grid size-7 place-items-center rounded-lg bg-superficie-2/90 text-texto-3 opacity-0 transition-[opacity,background-color,color] duration-150 group-hover/cartao:bg-marca-50 group-hover/cartao:text-marca-700 group-hover/cartao:opacity-100 max-sm:hidden [&_svg]:size-3.5"
        >
          <Icone nome="editar" />
        </span>
      )}

      <span className={cx(
        'whitespace-pre-wrap break-words text-[0.98rem] font-bold leading-snug text-texto',
        !cartao.etiqueta && interativo && 'pr-7 max-sm:pr-0',
      )}>
        {cartao.titulo}
      </span>

      {temDescricao && (
        <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-texto-2">
          {cartao.descricao.trim()}
        </p>
      )}

      {(prazoInfo || temDescricao) && (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-borda/60 pt-2.5 text-2xs [&_svg]:size-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {prazoInfo && (
              <span
                className={cx('inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-bold leading-none', prazoInfo.classe)}
                title={prazoInfo.detalhe}
              >
                <Icone nome={prazoInfo.icone} />
                {prazoInfo.curto}
              </span>
            )}
          </div>
          {temDescricao && (
            <span
              className="ml-auto inline-flex items-center gap-1 text-texto-3"
              title="Este cartão tem uma descrição"
            >
              <Icone nome="documento" />
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function CartaoTarefa({ cartao, ultimaColuna, desabilitarArrasto = false }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: cartao.id,
    data: { tipo: 'cartao' },
    disabled: desabilitarArrasto,
  });

  const abrir = () => abrirModal('cartao-tarefa', { cartaoId: cartao.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="list-none touch-manipulation select-none [-webkit-touch-callout:none]"
      {...attributes}
      {...(desabilitarArrasto ? {} : listeners)}
      onClick={abrir}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !isDragging) {
          e.preventDefault();
          abrir();
        } else if (!desabilitarArrasto) {
          listeners?.onKeyDown?.(e);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${cartao.titulo}. Enter abre o cartão${desabilitarArrasto ? '.' : '; espaço pega para mover.'}`}
    >
      {isDragging ? (
        <div className="min-h-20 rounded-2xl border-2 border-dashed border-marca-600/35 bg-marca-900/6 sm:min-h-22" aria-hidden="true">
          <div className="pointer-events-none opacity-0">
            <CartaoVisual cartao={cartao} ultimaColuna={ultimaColuna} />
          </div>
        </div>
      ) : (
        <div className={desabilitarArrasto ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}>
          <CartaoVisual cartao={cartao} ultimaColuna={ultimaColuna} interativo />
        </div>
      )}
    </li>
  );
}

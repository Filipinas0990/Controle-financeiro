import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { abrirModal } from '../../lib/modais.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { nomeEtiqueta, statusPrazo } from './temas.js';

/* ------------------------------------------------------------------ *
 *  Um cartão no quadro (estilo Trello): faixa da etiqueta, botão rápido
 *  de editar no hover, título legível, prazo com status (concluído,
 *  atrasado, hoje/amanhã ou futuro) e ícone quando há descrição.
 * ------------------------------------------------------------------ */

export function CartaoVisual({ cartao, ultimaColuna = false, flutuando = false, interativo = false }) {
  const prazoInfo = statusPrazo(cartao.prazo, ultimaColuna);
  const temRodape = Boolean(prazoInfo || cartao.descricao);

  return (
    <div
      className={cx(
        'group/cartao relative flex flex-col gap-2 rounded-xl border bg-superficie px-3 py-2.5 text-left transition-[box-shadow,border-color,background-color] duration-150',
        flutuando
          ? 'rotate-2 scale-[1.02] cursor-grabbing border-marca-600/40 shadow-alta'
          : 'border-borda/90 shadow-[0_1px_2px_rgb(13_30_61/0.07)]',
        interativo && 'hover:border-marca-600/55 hover:shadow-[0_4px_12px_rgb(13_30_61/0.11)]',
      )}
    >
      {cartao.etiqueta && (
        <div className="flex items-center gap-1.5 pr-6">
          <span
            className="inline-block h-2 w-10 rounded-full"
            style={{ background: cartao.etiqueta }}
            title={`Etiqueta ${nomeEtiqueta(cartao.etiqueta)}`}
            aria-hidden="true"
          />
        </div>
      )}

      {interativo && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2 right-2 inline-grid size-6 place-items-center rounded-md bg-superficie/90 text-texto-3 opacity-0 transition-[opacity,background-color,color] duration-150 group-hover/cartao:bg-superficie-2 group-hover/cartao:text-texto-2 group-hover/cartao:opacity-100 max-sm:hidden [&_svg]:size-3.5"
        >
          <Icone nome="editar" />
        </span>
      )}

      <span className={cx(
        'whitespace-pre-wrap break-words text-[0.9rem] font-semibold leading-snug text-texto',
        !cartao.etiqueta && interativo && 'pr-5 max-sm:pr-0',
      )}>
        {cartao.titulo}
      </span>

      {temRodape && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-2xs text-texto-2 [&_svg]:size-3.25">
          {prazoInfo && (
            <span
              className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold', prazoInfo.classe)}
              title={prazoInfo.detalhe}
            >
              <Icone nome={prazoInfo.icone} />
              {prazoInfo.curto}
            </span>
          )}
          {cartao.descricao && (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-texto-3"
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
        <div className="min-h-11 rounded-xl border-2 border-dashed border-marca-600/35 bg-marca-900/6" aria-hidden="true">
          <div className="pointer-events-none opacity-0">
            <CartaoVisual cartao={cartao} ultimaColuna={ultimaColuna} />
          </div>
        </div>
      ) : (
        <div className={cx('transition-transform duration-150', desabilitarArrasto ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing')}>
          <CartaoVisual cartao={cartao} ultimaColuna={ultimaColuna} interativo />
        </div>
      )}
    </li>
  );
}

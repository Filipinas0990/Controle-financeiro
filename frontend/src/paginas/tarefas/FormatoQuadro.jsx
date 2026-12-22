import { useState } from 'react';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import {
  ESTADOS, CONJUNTOS, codigo, subtarefasDe, estaFechada, estaBloqueada, acharProjeto, acharTarefa, salvarTarefa, moverTarefa,
} from '../../lib/tarefas.js';
import { ComMenu, Opcoes, IconeEstado, IconePrioridade, SeloPrazo, Rotulo, PontoProjeto, opcoesEstado, abrirTarefa } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Formato quadro: uma coluna por estado. Arrastar o cartão muda o
 *  estado (e, com "Ordenar: manual", a posição). No celular, segure o
 *  cartão um instante para arrastar; o menu "Mover para" faz o mesmo
 *  sem arrastar. Colunas escondidas ficam numa faixa no fim.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');

// Primeiro o que está sob o ponteiro; se nada, o que encosta.
const colisao = (args) => {
  const sob = pointerWithin(args);
  return sob.length ? sob : rectIntersection(args);
};

export function FormatoQuadro({ tarefas, exib, aoMudarExib, estados, novaTarefa }) {
  const [arrastando, setArrastando] = useState(null);
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );
  const todos = estados ?? CONJUNTOS.completo.estados;
  const visiveis = todos.filter(e => !exib.colunasOcultas.includes(e) && (exib.concluidas || !estaFechada(e)));
  const ocultas = todos.filter(e => exib.colunasOcultas.includes(e));
  const porEstado = e => tarefas.filter(t => t.estado === e);

  function aoSoltar({ active, over }) {
    setArrastando(null);
    if (!over) return;
    const t = acharTarefa(active.id);
    if (!t) return;
    const [tipo, alvoId] = String(over.id).split(':');
    const estado = tipo === 'col' ? alvoId : acharTarefa(alvoId)?.estado;
    if (!estado) return;
    const mudou = estado !== t.estado;
    if (exib.ordenar === 'manual') {
      const irmas = porEstado(estado).filter(x => x.id !== t.id);
      const i = tipo === 'card' ? irmas.findIndex(x => x.id === alvoId) : irmas.length;
      const pos = i < 0 ? irmas.length : i;
      moverTarefa(t.id, mudou ? { estado } : {}, irmas[pos - 1]?.id ?? null, irmas[pos]?.id ?? null).catch(avisar);
    } else if (mudou) {
      salvarTarefa(t.id, { estado }).catch(avisar);
    }
  }

  const ativa = arrastando ? acharTarefa(arrastando) : null;

  return (
    <DndContext sensors={sensores} collisionDetection={colisao} onDragStart={e => setArrastando(e.active.id)} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
      <div className="-mx-3 snap-x snap-proximity scroll-px-3 overflow-x-auto px-3 pb-3 sm:mx-0 sm:snap-none sm:px-0 [scrollbar-width:thin]">
        <div className="flex min-h-[55vh] items-stretch gap-3">
          {visiveis.map(e => (
            <Coluna key={e} estado={e} tarefas={porEstado(e)} compacta={exib.densidade === 'compacta'} arrastando={arrastando} novaTarefa={novaTarefa} />
          ))}
          {ocultas.length > 0 && (
            <div className="flex w-44 shrink-0 flex-col gap-1.5 self-start rounded-2xl border border-dashed border-borda-forte p-2.5">
              <p className="px-1 text-2xs font-bold uppercase tracking-wider text-texto-3">Escondidas</p>
              {ocultas.map(e => (
                <ColunaOculta key={e} estado={e} total={porEstado(e).length}
                              aoMostrar={() => aoMudarExib({ colunasOcultas: exib.colunasOcultas.filter(x => x !== e) })} />
              ))}
            </div>
          )}
        </div>
      </div>
      <DragOverlay dropAnimation={{ duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
        {ativa && <Cartao t={ativa} compacta={exib.densidade === 'compacta'} flutuando />}
      </DragOverlay>
    </DndContext>
  );
}

function Coluna({ estado, tarefas, compacta, arrastando, novaTarefa }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${estado}` });
  return (
    <section
      ref={setNodeRef}
      className={cx(
        'flex w-[78vw] max-w-75 shrink-0 snap-start flex-col rounded-2xl border bg-superficie-2/80 transition-colors sm:w-72',
        isOver ? 'border-marca-600/60 bg-marca-50/70' : 'border-borda',
      )}
    >
      <header className="flex items-center gap-2 px-3 pt-2.5 pb-2">
        <IconeEstado estado={estado} />
        <h3 className="flex-1 truncate text-sm font-bold text-texto">{ESTADOS[estado].rotulo}</h3>
        <span className="text-xs font-semibold text-texto-3">{tarefas.length}</span>
        {novaTarefa && (
          <button type="button" className="grid size-7 cursor-pointer place-items-center rounded-md text-texto-3 hover:bg-superficie hover:text-texto"
                  onClick={() => novaTarefa({ estado })} aria-label={`Nova tarefa em ${ESTADOS[estado].rotulo}`}>
            <Icone nome="mais" className="size-4" />
          </button>
        )}
      </header>
      <ul className="flex min-h-16 flex-1 flex-col gap-2 px-2 pb-2.5">
        {tarefas.map(t => <CartaoArrastavel key={t.id} t={t} compacta={compacta} escondido={arrastando === t.id} />)}
        {!tarefas.length && <li className="rounded-xl border border-dashed border-borda-forte/70 px-3 py-5 text-center text-xs text-texto-3">Solte aqui</li>}
      </ul>
    </section>
  );
}

function ColunaOculta({ estado, total, aoMostrar }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${estado}` });
  return (
    <div ref={setNodeRef} className={cx('flex items-center gap-2 rounded-xl border px-2.5 py-2 text-sm transition-colors', isOver ? 'border-marca-600 bg-marca-50' : 'border-borda bg-superficie')}>
      <IconeEstado estado={estado} />
      <span className="flex-1 truncate font-semibold text-texto-2">{ESTADOS[estado].rotulo}</span>
      <span className="text-2xs text-texto-3">{total}</span>
      <button type="button" onClick={aoMostrar} className="grid size-6 cursor-pointer place-items-center rounded text-texto-3 hover:bg-superficie-2 hover:text-texto" aria-label={`Mostrar ${ESTADOS[estado].rotulo}`} title="Mostrar coluna">
        <Icone nome="olho" className="size-3.75" />
      </button>
    </div>
  );
}

function CartaoArrastavel({ t, compacta, escondido }) {
  const arrasto = useDraggable({ id: t.id });
  const alvo = useDroppable({ id: `card:${t.id}` });
  return (
    <li
      ref={(el) => { arrasto.setNodeRef(el); alvo.setNodeRef(el); }}
      {...arrasto.listeners}
      {...arrasto.attributes}
      role="listitem"
      className={cx(
        'relative touch-manipulation outline-none',
        escondido && 'opacity-35',
        alvo.isOver && !escondido && 'before:absolute before:inset-x-1 before:-top-1.25 before:h-0.5 before:rounded-full before:bg-marca-600',
      )}
    >
      <Cartao t={t} compacta={compacta} />
    </li>
  );
}

function Cartao({ t, compacta, flutuando = false }) {
  const projeto = t.projeto_id ? acharProjeto(t.projeto_id) : null;
  const subs = subtarefasDe(t.id);
  const fechada = estaFechada(t.estado);
  const bloqueada = !fechada && estaBloqueada(t.id);
  return (
    <div className={cx(
      'group flex flex-col gap-1.5 rounded-xl border border-borda bg-superficie px-3 shadow-card transition-shadow',
      compacta ? 'py-2' : 'py-2.5',
      flutuando ? 'rotate-1 cursor-grabbing shadow-alta' : 'cursor-grab hover:shadow-hover',
    )}>
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-2xs font-semibold text-texto-3">{codigo(t)}</span>
        {bloqueada && <span className="rounded bg-vermelho-100 px-1 text-[10px] font-bold text-vermelho-600">Bloqueada</span>}
        <span className="ml-auto" onPointerDown={e => e.stopPropagation()}>
          <ComMenu largura={210} alinhar="fim" titulo="Mover para" botao={({ ref, alternar, ...a }) => (
            <button ref={ref} type="button" onClick={alternar} {...a}
                    className="grid size-6 cursor-pointer place-items-center rounded-md text-texto-3 opacity-100 hover:bg-superficie-2 hover:text-texto sm:opacity-0 sm:group-hover:opacity-100 sm:aria-expanded:opacity-100"
                    aria-label="Mover para">
              <Icone nome="reticencias" className="size-4" />
            </button>
          )}>
            {fechar => (
              <>
                <p className="px-2.5 pt-1 pb-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3">Mover para</p>
                <Opcoes opcoes={opcoesEstado(t.lista_id)} valor={t.estado} aoEscolher={(v) => { fechar(); salvarTarefa(t.id, { estado: v }).catch(avisar); }} />
              </>
            )}
          </ComMenu>
        </span>
      </div>
      <button type="button" onClick={() => abrirTarefa(t.id)}
              className={cx('cursor-pointer text-left text-md leading-snug', fechada ? 'text-texto-3 line-through' : 'text-texto')}>
        {t.titulo}
      </button>
      {!compacta && t.rotulos.length > 0 && (
        <div className="flex flex-wrap gap-1">{t.rotulos.slice(0, 3).map(r => <Rotulo key={r} nome={r} />)}</div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <IconePrioridade prioridade={t.prioridade} className="size-3.75" />
        <SeloPrazo iso={t.prazo} estado={t.estado} compacto />
        {subs.length > 0 && (
          <span className="inline-flex items-center gap-0.5 text-2xs font-semibold text-texto-3">
            <Icone nome="subtarefa" className="size-3" />{subs.filter(s => estaFechada(s.estado)).length}/{subs.length}
          </span>
        )}
        {projeto && (
          <span className="ml-auto inline-flex max-w-32 items-center gap-1 truncate text-2xs font-semibold text-texto-2">
            <PontoProjeto cor={projeto.cor} className="size-2" /><span className="truncate">{projeto.nome}</span>
          </span>
        )}
      </div>
    </div>
  );
}

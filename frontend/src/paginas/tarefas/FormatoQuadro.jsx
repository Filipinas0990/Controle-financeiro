import { useRef, useState } from 'react';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { confirmar } from '../../lib/modais.js';
import { cx, btn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import {
  ESTADOS, CONJUNTOS, codigo, subtarefasDe, estaFechada, estaBloqueada, acharProjeto, acharTarefa, acharLista, estadosDaLista,
  salvarTarefa, moverTarefa, colunasDoQuadro, colunasDaConta, colunaDaTarefa, colunaEscondida, alternarEscondida, camposDaColuna,
  criarColuna, salvarColuna, moverColuna, apagarColuna, tarefasDaColuna,
} from '../../lib/tarefas.js';
import { ComMenu, Opcoes, IconeEstado, IconePrioridade, SeloPrazo, Rotulo, PontoProjeto, abrirTarefa } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Formato quadro: as colunas da conta (nome, posição e o estado que a
 *  tarefa ganha ao entrar). Arrastar o cartão muda a coluna (e, com
 *  "Ordenar: manual", a posição). No celular, segure o cartão um
 *  instante para arrastar; o menu "Mover para" faz o mesmo sem arrastar.
 *  O menu da coluna renomeia, muda de lugar, esconde e exclui; "Nova
 *  coluna" fica no fim. Colunas escondidas ficam numa faixa no fim.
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
  const colunas = colunasDoQuadro(estados);
  const editavel = colunas.length > 0 && !colunas[0].fixa;
  const colunaDe = new Map(tarefas.map(t => [t.id, colunaDaTarefa(t, colunas)?.id]));
  const daColuna = id => tarefas.filter(t => colunaDe.get(t.id) === id);
  const ocultas = exib.colunasOcultas;
  const visiveis = colunas.filter(c => !colunaEscondida(c, ocultas, colunas) && (exib.concluidas || !estaFechada(c.estado)));
  const escondidas = colunas.filter(c => colunaEscondida(c, ocultas, colunas));
  const alternar = col => aoMudarExib({ colunasOcultas: alternarEscondida(col, ocultas, colunas) });

  function aoSoltar({ active, over }) {
    setArrastando(null);
    if (!over) return;
    const t = acharTarefa(active.id);
    if (!t) return;
    const { colunaId, tarefaId } = over.data.current ?? {};
    const col = colunas.find(c => c.id === (colunaId ?? colunaDe.get(tarefaId)));
    if (!col) return;
    const mudou = col.id !== colunaDe.get(t.id);
    if (mudou && !estadosDaLista(t.lista_id).includes(col.estado)) {
      toast(`A lista ${acharLista(t.lista_id)?.nome ?? ''} não usa o estado “${ESTADOS[col.estado].rotulo}”.`, 'aviso');
      return;
    }
    const campos = mudou ? camposDaColuna(col) : {};
    if (exib.ordenar === 'manual') {
      const irmas = daColuna(col.id).filter(x => x.id !== t.id);
      const i = tarefaId ? irmas.findIndex(x => x.id === tarefaId) : irmas.length;
      const pos = i < 0 ? irmas.length : i;
      moverTarefa(t.id, campos, irmas[pos - 1]?.id ?? null, irmas[pos]?.id ?? null).catch(avisar);
    } else if (mudou) {
      salvarTarefa(t.id, campos).catch(avisar);
    }
  }

  const ativa = arrastando ? acharTarefa(arrastando) : null;

  return (
    <DndContext sensors={sensores} collisionDetection={colisao} onDragStart={e => setArrastando(e.active.id)} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
      <div className="-mx-3 snap-x snap-proximity scroll-px-3 overflow-x-auto px-3 pb-3 sm:mx-0 sm:snap-none sm:px-0 [scrollbar-width:thin]">
        <div className="flex min-h-[55vh] items-stretch gap-3">
          {visiveis.map((c, i) => (
            <Coluna
              key={c.id} col={c} tarefas={daColuna(c.id)} compacta={exib.densidade === 'compacta'} arrastando={arrastando} novaTarefa={novaTarefa}
              editavel={editavel} antes={visiveis[i - 1]} depois={visiveis[i + 1]} aoEsconder={() => alternar(c)}
            />
          ))}
          {(editavel || escondidas.length > 0) && (
            <div className="flex w-[78vw] max-w-75 shrink-0 snap-start flex-col gap-3 self-start sm:w-60">
              {editavel && <NovaColuna estados={estados} />}
              {escondidas.length > 0 && (
                <div className="flex flex-col gap-1.5 rounded-2xl border border-dashed border-borda-forte p-2.5">
                  <p className="px-1 text-2xs font-bold uppercase tracking-wider text-texto-3">Escondidas</p>
                  {escondidas.map(c => <ColunaOculta key={c.id} col={c} total={daColuna(c.id).length} aoMostrar={() => alternar(c)} />)}
                </div>
              )}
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

/* ---------- Coluna ---------- */

function Coluna({ col, tarefas, compacta, arrastando, novaTarefa, editavel, antes, depois, aoEsconder }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${col.id}`, data: { colunaId: col.id } });
  const [renomeando, setRenomeando] = useState(false);
  return (
    <section
      ref={setNodeRef}
      className={cx(
        'flex w-[78vw] max-w-75 shrink-0 snap-start flex-col rounded-2xl border bg-superficie-2/80 transition-colors sm:w-72',
        isOver ? 'border-marca-600/60 bg-marca-50/70' : 'border-borda',
      )}
    >
      <header className="flex items-center gap-1.5 px-3 pt-2.5 pb-2">
        <IconeEstado estado={col.estado} />
        {renomeando ? (
          <CampoNome col={col} aoTerminar={() => setRenomeando(false)} />
        ) : (
          <h3 className="flex-1 truncate text-sm font-bold text-texto" title={`${col.nome} · estado ${ESTADOS[col.estado].rotulo}`}
              onDoubleClick={() => editavel && setRenomeando(true)}>
            {col.nome}
          </h3>
        )}
        <span className="px-0.5 text-xs font-semibold text-texto-3">{tarefas.length}</span>
        {novaTarefa && (
          <button type="button" className="grid size-7 cursor-pointer place-items-center rounded-md text-texto-3 hover:bg-superficie hover:text-texto"
                  onClick={() => novaTarefa(camposDaColuna(col))} aria-label={`Nova tarefa em ${col.nome}`} title="Nova tarefa aqui">
            <Icone nome="mais" className="size-4" />
          </button>
        )}
        <MenuColuna col={col} editavel={editavel} antes={antes} depois={depois} aoRenomear={() => setRenomeando(true)} aoEsconder={aoEsconder} />
      </header>
      <ul className="flex min-h-16 flex-1 flex-col gap-2 px-2 pb-2.5">
        {tarefas.map(t => <CartaoArrastavel key={t.id} t={t} compacta={compacta} escondido={arrastando === t.id} />)}
        {!tarefas.length && <li className="rounded-xl border border-dashed border-borda-forte/70 px-3 py-5 text-center text-xs text-texto-3">Solte aqui</li>}
      </ul>
    </section>
  );
}

const limparNome = v => v.replace(/\s+/g, ' ').trim().slice(0, 40);

function CampoNome({ col, aoTerminar }) {
  const cancelou = useRef(false);
  return (
    <input
      autoFocus
      defaultValue={col.nome}
      maxLength={40}
      aria-label="Nome da coluna"
      onFocus={e => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelou.current = true; e.currentTarget.blur(); }
      }}
      onBlur={(e) => {
        const nome = limparNome(e.target.value);
        aoTerminar();
        if (!cancelou.current && nome && nome !== col.nome) salvarColuna(col.id, { nome }).catch(avisar);
      }}
      className="h-7 min-w-0 flex-1 rounded-md border border-marca-600 bg-superficie px-1.5 text-sm font-bold text-texto outline-none sem-hover:text-[16px]"
    />
  );
}

function ItemMenu({ icone, children, onClick, perigo = false, desligado = false }) {
  return (
    <button type="button" onClick={onClick} disabled={desligado}
            className={cx(
              'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.75 text-left text-sm hover:bg-superficie-2 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent',
              perigo ? 'text-vermelho-600' : 'text-texto',
            )}>
      <Icone nome={icone} className="size-4" />{children}
    </button>
  );
}

function MenuColuna({ col, editavel, antes, depois, aoRenomear, aoEsconder }) {
  const [passo, setPasso] = useState('menu');   // 'menu' | 'excluir'

  async function excluir(fechar) {
    if (colunasDaConta().length <= 1) { fechar(); toast('O quadro precisa de pelo menos uma coluna.', 'aviso'); return; }
    if (tarefasDaColuna(col.id).length) { setPasso('excluir'); return; }
    fechar();
    const ok = await confirmar({ titulo: `Excluir a coluna “${col.nome}”?`, mensagem: 'Ela não tem tarefas e sai do quadro.', botao: 'Excluir' });
    if (ok) apagarColuna(col.id).then(() => toast('Coluna excluída.')).catch(avisar);
  }

  function moverTudo(fechar, destinoId) {
    fechar();
    const n = tarefasDaColuna(col.id).length;
    const destino = colunasDaConta().find(c => c.id === destinoId);
    apagarColuna(col.id, destinoId)
      .then(() => toast(`Coluna excluída. ${n === 1 ? 'A tarefa foi' : `${n} tarefas foram`} para “${destino?.nome}”.`))
      .catch(avisar);
  }

  return (
    <ComMenu largura={240} alinhar="fim" titulo="Opções da coluna" botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={() => { setPasso('menu'); alternar(); }} {...a}
              className="grid size-7 cursor-pointer place-items-center rounded-md text-texto-3 hover:bg-superficie hover:text-texto aria-expanded:bg-superficie aria-expanded:text-texto"
              aria-label={`Opções da coluna ${col.nome}`}>
        <Icone nome="reticencias" className="size-4" />
      </button>
    )}>
      {fechar => (passo === 'excluir' ? (
        <>
          <p className="px-2.5 pt-1 pb-1.5 text-sm text-texto">
            {(() => { const n = tarefasDaColuna(col.id).length; return n === 1 ? 'Para onde vai a tarefa desta coluna?' : `Para onde vão as ${n} tarefas desta coluna?`; })()}
          </p>
          <Opcoes
            opcoes={colunasDaConta().filter(c => c.id !== col.id).map(c => ({ valor: c.id, rotulo: c.nome, icone: <IconeEstado estado={c.estado} />, dica: ESTADOS[c.estado].rotulo }))}
            valor={null}
            aoEscolher={v => moverTudo(fechar, v)}
          />
          <button type="button" onClick={() => setPasso('menu')} className="mt-1 w-full cursor-pointer border-t border-borda/70 px-2.5 pt-2 pb-1 text-left text-xs font-semibold text-texto-2 hover:text-texto">
            Voltar
          </button>
        </>
      ) : (
        <>
          <p className="px-2.5 pt-1 pb-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3">{col.nome}</p>
          {editavel && <ItemMenu icone="editar" onClick={() => { fechar(); aoRenomear(); }}>Renomear</ItemMenu>}
          {editavel && (
            <ItemMenu icone="chev-esq" desligado={!antes} onClick={() => { fechar(); moverColuna(col.id, antes.id).catch(avisar); }}>Mover para a esquerda</ItemMenu>
          )}
          {editavel && (
            <ItemMenu icone="chev-dir" desligado={!depois} onClick={() => { fechar(); moverColuna(col.id, depois.id).catch(avisar); }}>Mover para a direita</ItemMenu>
          )}
          <ItemMenu icone="olho-fechado" onClick={() => { fechar(); aoEsconder(); }}>Esconder</ItemMenu>
          {editavel && (
            <div className="mt-1 border-t border-borda/70 pt-1">
              <ItemMenu icone="lixeira" perigo onClick={() => excluir(fechar)}>Excluir coluna</ItemMenu>
            </div>
          )}
          <p className="px-2.5 pt-1.5 pb-1 text-2xs text-texto-3">Tarefas aqui ficam como “{ESTADOS[col.estado].rotulo}”.</p>
        </>
      ))}
    </ComMenu>
  );
}

function NovaColuna({ estados }) {
  const opcoes = estados ?? CONJUNTOS.completo.estados;
  const [aberta, setAberta] = useState(false);
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState(() => (opcoes.includes('a_fazer') ? 'a_fazer' : opcoes[0]));
  const [enviando, setEnviando] = useState(false);

  async function criar(e) {
    e.preventDefault();
    const limpo = limparNome(nome);
    if (!limpo) return;
    setEnviando(true);
    try {
      await criarColuna({ nome: limpo, estado: tipo });
      setNome('');
      setAberta(false);
    } catch (falha) { avisar(falha); } finally { setEnviando(false); }
  }

  if (!aberta) {
    return (
      <button type="button" onClick={() => setAberta(true)}
              className="flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-dashed border-borda-forte text-sm font-semibold text-texto-2 transition-colors hover:border-marca-600/60 hover:bg-marca-50/60 hover:text-marca-700">
        <Icone nome="mais" className="size-4" />Nova coluna
      </button>
    );
  }
  return (
    <form onSubmit={criar} className="flex flex-col gap-2 rounded-2xl border border-borda bg-superficie p-2.5 shadow-card">
      <input
        autoFocus value={nome} onChange={e => setNome(e.target.value)} maxLength={40} placeholder="Nome da coluna"
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAberta(false); } }}
        className="h-9 rounded-lg border border-borda bg-superficie-2 px-2.5 text-sm text-texto outline-none placeholder:text-texto-3 focus:border-marca-600 sem-hover:text-[16px]"
      />
      <label className="flex flex-col gap-1 text-2xs font-bold uppercase tracking-wider text-texto-3">
        Estado das tarefas nela
        <select value={tipo} onChange={e => setTipo(e.target.value)}
                className="h-9 rounded-lg border border-borda bg-superficie px-2 text-sm font-semibold normal-case tracking-normal text-texto focus:border-marca-600 focus:outline-none">
          {opcoes.map(e => <option key={e} value={e}>{ESTADOS[e].rotulo}</option>)}
        </select>
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={enviando || !limparNome(nome)} className={cx(btn('marca', { tamanho: 'sm' }), 'flex-1 rounded-lg')}>Criar</button>
        <button type="button" onClick={() => setAberta(false)} className={cx(btn('secundario', { tamanho: 'sm' }), 'rounded-lg')}>Cancelar</button>
      </div>
    </form>
  );
}

function ColunaOculta({ col, total, aoMostrar }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${col.id}`, data: { colunaId: col.id } });
  return (
    <div ref={setNodeRef} className={cx('flex items-center gap-2 rounded-xl border px-2.5 py-2 text-sm transition-colors', isOver ? 'border-marca-600 bg-marca-50' : 'border-borda bg-superficie')}>
      <IconeEstado estado={col.estado} />
      <span className="flex-1 truncate font-semibold text-texto-2">{col.nome}</span>
      <span className="text-2xs text-texto-3">{total}</span>
      <button type="button" onClick={aoMostrar} className="grid size-6 cursor-pointer place-items-center rounded text-texto-3 hover:bg-superficie-2 hover:text-texto" aria-label={`Mostrar ${col.nome}`} title="Mostrar coluna">
        <Icone nome="olho" className="size-3.75" />
      </button>
    </div>
  );
}

/* ---------- Cartão ---------- */

function CartaoArrastavel({ t, compacta, escondido }) {
  const arrasto = useDraggable({ id: t.id });
  const alvo = useDroppable({ id: `card:${t.id}`, data: { tarefaId: t.id } });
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

/** Colunas para onde a tarefa pode ir (as dos estados da lista dela). */
function opcoesDeColuna(t) {
  const colunas = colunasDoQuadro(estadosDaLista(t.lista_id));
  return {
    colunas,
    atual: colunaDaTarefa(t, colunas)?.id,
    opcoes: colunas.map(c => ({ valor: c.id, rotulo: c.nome, icone: <IconeEstado estado={c.estado} /> })),
  };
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
            {(fechar) => {
              const { colunas, atual, opcoes } = opcoesDeColuna(t);
              return (
                <>
                  <p className="px-2.5 pt-1 pb-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3">Mover para</p>
                  <Opcoes opcoes={opcoes} valor={atual} aoEscolher={(v) => {
                    fechar();
                    const col = colunas.find(c => c.id === v);
                    if (col && v !== atual) salvarTarefa(t.id, camposDaColuna(col)).catch(avisar);
                  }} />
                </>
              );
            }}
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

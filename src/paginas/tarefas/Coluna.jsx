import { useEffect, useRef, useState } from 'react';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { criarCartao, renomearColuna, apagarColuna } from '../../lib/tarefas.js';
import { confirmar } from '../../lib/modais.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { CartaoTarefa, CartaoVisual } from './CartaoTarefa.jsx';

/* ------------------------------------------------------------------ *
 *  Uma coluna (lista estilo Trello): cabeçalho arrastável com título
 *  editável, contador, menu "•••", lista rolável de cartões e
 *  "+ Adicionar cartão" no pé (continua aberto após Enter).
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const naoArrastar = { onMouseDown: e => e.stopPropagation(), onTouchStart: e => e.stopPropagation() };

/** Prévia flutuante da coluna durante o arrasto (usada em DragOverlay). */
export function ColunaVisual({ coluna, cartoes, ultima, tema }) {
  return (
    <div
      className={cx(
        'flex max-h-96 w-74 rotate-1 flex-col overflow-hidden rounded-2xl border backdrop-blur-md shadow-alta',
        tema?.coluna ?? 'border-white/60 bg-[#edf1f7]/96',
      )}
    >
      <header className="flex items-center gap-2 px-3.5 pt-3 pb-2.5">
        <span className="min-w-0 flex-1 truncate text-md font-bold text-texto">{coluna.nome}</span>
        <span className="rounded-full bg-marca-900/8 px-2 py-0.5 text-2xs font-bold tabular-nums text-texto-2">
          {cartoes.length}
        </span>
      </header>
      {cartoes.length > 0 && (
        <ul className="flex flex-col gap-2 overflow-hidden px-2.5 pb-3">
          {cartoes.slice(0, 4).map(c => (
            <li key={c.id} className="list-none">
              <CartaoVisual cartao={c} ultimaColuna={ultima} />
            </li>
          ))}
          {cartoes.length > 4 && (
            <li className="list-none py-1 text-center text-2xs font-semibold text-texto-3">
              + {cartoes.length - 4} {cartoes.length - 4 === 1 ? 'cartão' : 'cartões'}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export function Coluna({
  coluna,
  cartoes,
  totalColuna,
  ultima,
  tema,
  emCima = false,
  arrastandoCartao = false,
  filtrado = false,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: coluna.id, data: { tipo: 'coluna' }, disabled: filtrado });

  const { onKeyDown: teclaArrastar, ...ponteiro } = listeners ?? {};
  const [editandoNome, setEditandoNome] = useState(false);
  const [nome, setNome] = useState(coluna.nome);
  const [novo, setNovo] = useState(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const menuRef = useRef(null);
  const listaRef = useRef(null);

  useEffect(() => {
    if (!menuAberto) return undefined;
    const aoClicar = (e) => { if (!menuRef.current?.contains(e.target)) setMenuAberto(false); };
    const aoTeclar = (e) => { if (e.key === 'Escape') setMenuAberto(false); };
    document.addEventListener('mousedown', aoClicar);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('mousedown', aoClicar);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [menuAberto]);

  async function salvarNome() {
    setEditandoNome(false);
    const limpo = nome.replace(/\s+/g, ' ').trim();
    if (!limpo || limpo === coluna.nome) { setNome(coluna.nome); return; }
    renomearColuna(coluna.id, limpo.slice(0, 60)).catch(avisar);
  }

  async function apagar() {
    setMenuAberto(false);
    if (totalColuna) {
      const ok = await confirmar({
        titulo: `Apagar "${coluna.nome}"?`,
        mensagem: `${totalColuna === 1 ? 'O 1 cartão' : `Os ${totalColuna} cartões`} desta lista também ${totalColuna === 1 ? 'será apagado' : 'serão apagados'}.`,
      });
      if (!ok) return;
    }
    apagarColuna(coluna.id).catch(avisar);
  }

  async function adicionar(e) {
    e.preventDefault();
    const titulo = (novo ?? '').trim();
    if (!titulo) { setNovo(null); return; }
    setNovo('');
    try {
      await criarCartao(coluna.id, titulo.slice(0, 200));
      // Mantém o fim da lista visível quando vários cartões são criados seguidos.
      requestAnimationFrame(() => {
        if (listaRef.current) listaRef.current.scrollTop = listaRef.current.scrollHeight;
      });
    } catch (falha) {
      avisar(falha);
    }
  }

  const abrirNovoCartao = () => {
    setMenuAberto(false);
    setNovo('');
    requestAnimationFrame(() => {
      if (listaRef.current) listaRef.current.scrollTop = listaRef.current.scrollHeight;
    });
  };

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx(
        'flex max-h-full w-[82vw] max-w-74 shrink-0 snap-start flex-col rounded-2xl border backdrop-blur-md transition-[box-shadow,background-color,border-color,opacity] duration-150 sm:w-74',
        tema?.coluna ?? 'border-white/60 bg-[#edf1f7]/96 shadow-[0_2px_10px_rgb(13_30_61/0.16)]',
        emCima && arrastandoCartao && (tema?.colunaAlvo ?? 'ring-2 ring-white/90'),
        isDragging && 'opacity-35',
      )}
      aria-label={`Coluna ${coluna.nome}`}
    >
      <header
        className={cx('relative flex items-center gap-1.5 px-3 pt-3 pb-2', !filtrado && 'cursor-grab active:cursor-grabbing')}
        {...(filtrado ? {} : ponteiro)}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          onKeyDown={teclaArrastar}
          disabled={filtrado}
          className="-mr-1.5 inline-grid h-7 w-0 shrink-0 place-items-center overflow-hidden rounded-md text-texto-2 cursor-grab focus-visible:mr-0 focus-visible:w-7 disabled:hidden [&_svg]:size-4"
          aria-label={`Mover a coluna ${coluna.nome}`}
        >
          <Icone nome="alca" />
        </button>

        {editandoNome ? (
          <input
            className="h-8 min-w-0 flex-1 rounded-lg border border-marca-600 bg-superficie px-2.5 text-md font-bold text-texto shadow-xs focus:outline-none focus:ring-2 focus:ring-marca-600/20 sem-hover:text-[16px]"
            value={nome}
            maxLength={60}
            autoFocus
            onChange={e => setNome(e.target.value)}
            onBlur={salvarNome}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') { setNome(coluna.nome); setEditandoNome(false); }
            }}
            {...naoArrastar}
          />
        ) : (
          <button
            type="button"
            className={cx(
              'min-w-0 flex-1 truncate rounded-lg px-1.5 py-1 text-left text-[0.93rem] font-bold tracking-snug text-texto transition-colors hover:bg-marca-900/6',
              filtrado ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
            )}
            onClick={() => { setNome(coluna.nome); setEditandoNome(true); }}
            title="Clique para renomear; arraste para mover a lista"
          >
            {coluna.nome}
          </button>
        )}

        <span
          className={cx(
            'shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold tabular-nums',
            ultima && totalColuna > 0 ? 'bg-verde-100 text-verde-700' : 'bg-marca-900/8 text-texto-2',
          )}
          title={filtrado ? `${cartoes.length} de ${totalColuna} visíveis` : `${totalColuna} ${totalColuna === 1 ? 'cartão' : 'cartões'}`}
        >
          {filtrado && cartoes.length !== totalColuna ? `${cartoes.length}/${totalColuna}` : totalColuna}
        </span>

        <div className="relative shrink-0" ref={menuRef} {...naoArrastar}>
          <button
            type="button"
            className={cx(iconeBtn('padrao', { tamanho: 'sm' }), 'size-7.5 hover:bg-marca-900/8')}
            onClick={() => setMenuAberto(v => !v)}
            aria-label={`Opções da coluna ${coluna.nome}`}
            aria-haspopup="menu"
            aria-expanded={menuAberto}
            title="Opções da lista"
          >
            <Icone nome="reticencias" className="size-4" />
          </button>

          {menuAberto && (
            <div
              role="menu"
              className="absolute top-full right-0 z-40 mt-1.5 w-48 animate-surgir rounded-xl border border-borda bg-superficie p-1.5 shadow-alta"
            >
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-texto cursor-pointer hover:bg-superficie-2 [&_svg]:size-4 [&_svg]:text-texto-2"
                onClick={abrirNovoCartao}
              >
                <Icone nome="mais" />Adicionar cartão
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-texto cursor-pointer hover:bg-superficie-2 [&_svg]:size-4 [&_svg]:text-texto-2"
                onClick={() => { setMenuAberto(false); setNome(coluna.nome); setEditandoNome(true); }}
              >
                <Icone nome="editar" />Renomear lista
              </button>
              <div className="my-1 border-t border-borda" />
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-vermelho-600 cursor-pointer hover:bg-vermelho-100/70 [&_svg]:size-4"
                onClick={apagar}
              >
                <Icone nome="lixeira" />Apagar lista
              </button>
            </div>
          )}
        </div>
      </header>

      <SortableContext items={cartoes.map(c => c.id)} strategy={verticalListSortingStrategy}>
        <ul
          ref={listaRef}
          className="rolagem-coluna flex min-h-14 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-2.5 pb-2 pt-0.5"
        >
          {cartoes.length === 0 ? (
            <li
              className={cx(
                'flex list-none items-center justify-center rounded-xl border border-dashed px-3 py-5 text-center text-xs font-medium transition-colors',
                emCima && arrastandoCartao
                  ? 'border-marca-600/60 bg-marca-50/70 text-marca-700'
                  : 'border-borda-forte/80 text-texto-3',
              )}
            >
              {arrastandoCartao
                ? 'Solte o cartão aqui'
                : filtrado
                  ? 'Nenhum cartão encontrado'
                  : 'Nenhum cartão ainda'}
            </li>
          ) : (
            cartoes.map(c => (
              <CartaoTarefa
                key={c.id}
                cartao={c}
                ultimaColuna={ultima}
                desabilitarArrasto={filtrado}
              />
            ))
          )}
        </ul>
      </SortableContext>

      <div className="px-2.5 pt-1 pb-2.5">
        {novo == null ? (
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-texto-2 cursor-pointer transition-colors hover:bg-marca-900/7 hover:text-texto [&_svg]:size-4"
            onClick={() => setNovo('')}
          >
            <Icone nome="mais" />Adicionar um cartão
          </button>
        ) : (
          <form onSubmit={adicionar} className="flex flex-col gap-2">
            <textarea
              className="min-h-18 w-full resize-none rounded-xl border border-marca-600/70 bg-superficie px-3 py-2.5 text-[0.9rem] text-texto shadow-xs placeholder:text-texto-3 focus:outline-none focus:ring-3 focus:ring-marca-600/18 sem-hover:text-[16px]"
              placeholder="Digite um título para este cartão…"
              value={novo}
              maxLength={200}
              autoFocus
              onChange={e => setNovo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) adicionar(e);
                if (e.key === 'Escape') setNovo(null);
              }}
            />
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="h-8.5 rounded-lg bg-marca-600 px-3.5 text-xs font-bold text-white shadow-xs cursor-pointer transition-colors hover:bg-marca-700"
              >
                Adicionar cartão
              </button>
              <button
                type="button"
                className={cx(iconeBtn('padrao', { tamanho: 'sm' }), 'hover:bg-marca-900/8')}
                onClick={() => setNovo(null)}
                aria-label="Cancelar"
              >
                <Icone nome="fechar" />
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

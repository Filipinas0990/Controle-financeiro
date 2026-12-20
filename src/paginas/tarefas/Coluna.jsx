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
import { acentoColuna } from './temas.js';

/* ------------------------------------------------------------------ *
 *  Uma coluna (lista estilo Trello): faixa colorida sutil no topo,
 *  cabeçalho arrastável com título editável, contador e menu "•••",
 *  lista rolável de cartões maiores e "+ Adicionar um cartão" no pé.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const naoArrastar = { onMouseDown: e => e.stopPropagation(), onTouchStart: e => e.stopPropagation() };

/** Prévia flutuante da coluna durante o arrasto (usada em DragOverlay). */
export function ColunaVisual({ coluna, cartoes, ultima, indice = 0, totalColunas = 1, tema }) {
  const acento = acentoColuna(indice, ultima, totalColunas);
  return (
    <div
      className={cx(
        'flex max-h-104 w-80 rotate-1 flex-col overflow-hidden rounded-2xl border backdrop-blur-md shadow-alta',
        tema?.coluna ?? 'border-white/60 bg-[#edf1f7]/96',
      )}
    >
      <div className={cx('h-1.5 w-full shrink-0', acento.faixa)} aria-hidden="true" />
      <header className="flex items-center gap-2 px-4 pt-3.5 pb-2.5">
        <span className={cx('size-2.25 shrink-0 rounded-full', acento.ponto)} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-base font-extrabold text-texto">{coluna.nome}</span>
        <span className="rounded-full bg-marca-900/8 px-2.5 py-0.5 text-xs font-bold tabular-nums text-texto-2">
          {cartoes.length}
        </span>
      </header>
      {cartoes.length > 0 && (
        <ul className="flex flex-col gap-2.5 overflow-hidden px-3 pb-3.5">
          {cartoes.slice(0, 3).map(c => (
            <li key={c.id} className="list-none">
              <CartaoVisual cartao={c} ultimaColuna={ultima} />
            </li>
          ))}
          {cartoes.length > 3 && (
            <li className="list-none py-1 text-center text-xs font-semibold text-texto-3">
              + {cartoes.length - 3} {cartoes.length - 3 === 1 ? 'cartão' : 'cartões'}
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
  indice = 0,
  totalColunas = 1,
  fluida = false,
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
  const acento = acentoColuna(indice, ultima, totalColunas);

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
      data-coluna-id={coluna.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx(
        'relative flex min-h-60 flex-col rounded-2xl border backdrop-blur-md transition-[box-shadow,background-color,border-color,opacity] duration-150 sm:max-h-full sm:min-h-84 lg:min-h-96',
        fluida
          ? 'w-[calc(100%-22px)] max-w-88 shrink-0 snap-center sm:w-80 sm:snap-start lg:w-auto lg:min-w-68 lg:max-w-110 lg:flex-1 lg:shrink'
          : 'w-[calc(100%-22px)] max-w-88 shrink-0 snap-center sm:w-80 sm:snap-start',
        tema?.coluna ?? 'border-white/60 bg-[#edf1f7]/96 shadow-[0_2px_10px_rgb(13_30_61/0.16)]',
        emCima && arrastandoCartao && (tema?.colunaAlvo ?? 'ring-2 ring-white/90'),
        isDragging && 'opacity-35',
      )}
      aria-label={`Coluna ${coluna.nome}`}
    >
      {/* Faixa de cor discreta no topo (arredondada sem cortar o popover do menu). */}
      <div className="overflow-hidden rounded-t-2xl" aria-hidden="true">
        <div className={cx('h-1.5 w-full', acento.faixa)} />
      </div>

      <header
        className={cx('relative flex items-center gap-2 px-3.5 pt-3 pb-2.5 sm:px-4', !filtrado && 'cursor-grab active:cursor-grabbing')}
        {...(filtrado ? {} : ponteiro)}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          onKeyDown={teclaArrastar}
          disabled={filtrado}
          className="-mr-2 inline-grid h-7 w-0 shrink-0 place-items-center overflow-hidden rounded-md text-texto-2 cursor-grab focus-visible:mr-0 focus-visible:w-7 disabled:hidden [&_svg]:size-4"
          aria-label={`Mover a coluna ${coluna.nome}`}
        >
          <Icone nome="alca" />
        </button>

        {!editandoNome && (
          <span className={cx('size-2.5 shrink-0 rounded-full', acento.ponto)} aria-hidden="true" />
        )}

        {editandoNome ? (
          <input
            className="h-8.5 min-w-0 flex-1 rounded-lg border border-marca-600 bg-superficie px-2.5 text-base font-bold text-texto shadow-xs focus:outline-none focus:ring-2 focus:ring-marca-600/20 sem-hover:text-[16px]"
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
              'min-w-0 flex-1 truncate rounded-lg px-1 py-0.5 text-left text-base font-extrabold tracking-snug text-texto transition-colors hover:bg-marca-900/6',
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
            'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums',
            ultima && totalColunas >= 2 && totalColuna > 0 ? 'bg-verde-100 text-verde-700' : 'bg-marca-900/8 text-texto-2',
          )}
          title={filtrado ? `${cartoes.length} de ${totalColuna} visíveis` : `${totalColuna} ${totalColuna === 1 ? 'cartão' : 'cartões'}`}
        >
          {filtrado && cartoes.length !== totalColuna ? `${cartoes.length}/${totalColuna}` : totalColuna}
        </span>

        <div className="relative shrink-0" ref={menuRef} {...naoArrastar}>
          <button
            type="button"
            className={cx(iconeBtn('padrao', { tamanho: 'sm' }), 'size-9 hover:bg-marca-900/8 sm:size-8')}
            onClick={() => setMenuAberto(v => !v)}
            aria-label={`Opções da coluna ${coluna.nome}`}
            aria-haspopup="menu"
            aria-expanded={menuAberto}
            title="Opções da lista"
          >
            <Icone nome="reticencias" className="size-4.25" />
          </button>

          {menuAberto && (
            <div
              role="menu"
              className="absolute top-full right-0 z-40 mt-1.5 w-48 max-w-[calc(100vw-3rem)] animate-surgir rounded-xl border border-borda bg-superficie p-1.5 shadow-alta"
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
          className="rolagem-coluna flex min-h-24 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-3 pb-3 pt-1 max-sm:max-h-[55dvh] sm:gap-3 sm:px-3.5"
        >
          {cartoes.length === 0 ? (
            <li
              className={cx(
                'flex flex-1 list-none flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed px-4 py-8 text-center transition-colors',
                emCima && arrastandoCartao
                  ? 'border-marca-600/60 bg-marca-50/75 text-marca-700'
                  : 'border-borda-forte/85 bg-superficie/45 text-texto-3',
              )}
            >
              <span
                className={cx(
                  'inline-grid size-11 place-items-center rounded-2xl shadow-xs [&_svg]:size-5',
                  emCima && arrastandoCartao ? 'bg-marca-100 text-marca-700' : acento.iconeFundo,
                )}
                aria-hidden="true"
              >
                <Icone nome={arrastandoCartao ? 'mais' : acento.icone} />
              </span>
              <div className="flex flex-col gap-0.5">
                <strong className={cx('text-sm font-bold', emCima && arrastandoCartao ? 'text-marca-700' : 'text-texto-2')}>
                  {arrastandoCartao
                    ? 'Solte o cartão aqui'
                    : filtrado
                      ? 'Nenhum resultado'
                      : 'Sem cartões por aqui'}
                </strong>
                {!arrastandoCartao && !filtrado && (
                  <span className="text-2xs text-texto-3">Arraste um cartão ou crie um novo abaixo</span>
                )}
              </div>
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

      <div className="px-3 pt-1 pb-3 sm:px-3.5 sm:pb-3.5">
        {novo == null ? (
          <button
            type="button"
            className="flex h-10.5 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-borda-forte/90 bg-superficie/55 px-3 text-sm font-bold text-texto-2 cursor-pointer transition-[background-color,border-color,color,box-shadow] duration-150 hover:border-marca-600/50 hover:bg-superficie hover:text-marca-700 hover:shadow-xs [&_svg]:size-4"
            onClick={() => setNovo('')}
          >
            <Icone nome="mais" />Adicionar cartão
          </button>
        ) : (
          <form onSubmit={adicionar} className="flex flex-col gap-2">
            <textarea
              className="min-h-22 w-full resize-none rounded-2xl border border-marca-600/70 bg-superficie px-3.5 py-3 text-[0.95rem] text-texto shadow-sm placeholder:text-texto-3 focus:outline-none focus:ring-3 focus:ring-marca-600/18 sem-hover:text-[16px]"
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
                className="h-9 rounded-lg bg-marca-600 px-4 text-xs font-bold text-white shadow-xs cursor-pointer transition-colors hover:bg-marca-700"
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

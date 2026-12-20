import { useState } from 'react';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { criarCartao, renomearColuna, apagarColuna } from '../../lib/tarefas.js';
import { confirmar } from '../../lib/modais.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { CartaoTarefa } from './CartaoTarefa.jsx';

/* ------------------------------------------------------------------ *
 *  Uma coluna: cabeçalho (mouse e dedo arrastam a coluna por ele; no
 *  teclado, pela alça que aparece com o foco; nome editável; apagar),
 *  os cartões (arrastáveis) e "+ Adicionar cartão" no pé, que continua
 *  aberto depois de Enter para criar vários seguidos.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');

// O @dnd-kit escuta mousedown/touchstart/teclado: o que é clicável no cabeçalho não pode começar o arrasto.
const naoArrastar = { onMouseDown: e => e.stopPropagation(), onTouchStart: e => e.stopPropagation() };

export function Coluna({ coluna, cartoes, ultima }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: coluna.id, data: { tipo: 'coluna' } });
  // O cabeçalho só escuta mouse e dedo; o teclado fica com a alça (assim Enter nos botões funciona).
  const { onKeyDown: teclaArrastar, ...ponteiro } = listeners ?? {};
  const [editandoNome, setEditandoNome] = useState(false);
  const [nome, setNome] = useState(coluna.nome);
  const [novo, setNovo] = useState(null);   // null = fechado; string = título sendo digitado

  async function salvarNome() {
    setEditandoNome(false);
    const limpo = nome.replace(/\s+/g, ' ').trim();
    if (!limpo || limpo === coluna.nome) { setNome(coluna.nome); return; }
    renomearColuna(coluna.id, limpo.slice(0, 60)).catch(avisar);
  }

  async function apagar() {
    if (cartoes.length) {
      const ok = await confirmar({
        titulo: `Apagar "${coluna.nome}"?`,
        mensagem: `Os ${cartoes.length === 1 ? '1 cartão' : `${cartoes.length} cartões`} desta coluna também serão apagados.`,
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
    criarCartao(coluna.id, titulo.slice(0, 200)).catch(avisar);
  }

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx('flex max-h-[calc(100dvh-260px)] w-72 shrink-0 snap-start flex-col rounded-2xl bg-superficie-2 lg:max-h-[calc(100dvh-230px)]', isDragging && 'opacity-50')}
      aria-label={`Coluna ${coluna.nome}`}
    >
      <header className="flex items-center gap-1 px-3 pt-3 pb-2" {...ponteiro}>
        <button type="button" ref={setActivatorNodeRef} {...attributes} onKeyDown={teclaArrastar}
                // Largura zero até ganhar o foco do teclado (o -mr-1 anula o gap do cabeçalho).
                className="-mr-1 inline-grid h-8 w-0 shrink-0 place-items-center overflow-hidden rounded-md text-texto-2 cursor-grab focus-visible:mr-0 focus-visible:w-8 [&_svg]:size-4"
                aria-label={`Mover a coluna ${coluna.nome}`}>
          <Icone nome="alca" />
        </button>
        {editandoNome ? (
          <input
            className="h-8 min-w-0 flex-1 rounded-lg border border-marca-600 bg-superficie px-2 text-md font-bold focus:outline-none"
            value={nome} maxLength={60} autoFocus
            onChange={e => setNome(e.target.value)} onBlur={salvarNome}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setNome(coluna.nome); setEditandoNome(false); } }}
            {...naoArrastar}
          />
        ) : (
          <button type="button" className="min-w-0 flex-1 cursor-grab truncate rounded-md px-1 py-1 text-left text-md font-bold text-texto hover:bg-borda/40"
                  onClick={() => { setNome(coluna.nome); setEditandoNome(true); }} title="Clique para renomear; arraste para mover a coluna">
            {coluna.nome}
          </button>
        )}
        <span className="rounded-full bg-superficie px-2 py-0.5 text-2xs font-bold text-texto-2">{cartoes.length}</span>
        <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={apagar} {...naoArrastar}
                title="Apagar coluna" aria-label={`Apagar coluna ${coluna.nome}`}>
          <Icone nome="lixeira" />
        </button>
      </header>

      <SortableContext items={cartoes.map(c => c.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex min-h-12 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3 pb-2">
          {cartoes.map(c => <CartaoTarefa key={c.id} cartao={c} ultimaColuna={ultima} />)}
        </ul>
      </SortableContext>

      <div className="px-3 pb-3">
        {novo == null ? (
          <button type="button" className="flex w-full items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-texto-2 cursor-pointer hover:bg-borda/40 hover:text-texto [&_svg]:size-4"
                  onClick={() => setNovo('')}>
            <Icone nome="mais" />Adicionar cartão
          </button>
        ) : (
          <form onSubmit={adicionar} className="flex flex-col gap-2">
            <textarea
              className="min-h-16 w-full resize-none rounded-xl border border-marca-600 bg-superficie px-3 py-2 text-md focus:outline-none sem-hover:text-[16px]"
              placeholder="Título do cartão" value={novo} maxLength={200} autoFocus
              onChange={e => setNovo(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) adicionar(e); if (e.key === 'Escape') setNovo(null); }}
            />
            <div className="flex items-center gap-2">
              <button type="submit" className="h-8 rounded-lg bg-marca-600 px-3 text-xs font-bold text-white cursor-pointer hover:bg-marca-700">Adicionar</button>
              <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => setNovo(null)} aria-label="Cancelar"><Icone nome="fechar" /></button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

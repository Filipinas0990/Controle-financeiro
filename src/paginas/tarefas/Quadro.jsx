import { useMemo, useState } from 'react';
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCorners, useSensor, useSensors,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useEstado } from '../../hooks/useEstado.js';
import { colunasDe, cartoesDe, moverCartao, moverColuna, criarColuna } from '../../lib/tarefas.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Coluna } from './Coluna.jsx';
import { CartaoVisual } from './CartaoTarefa.jsx';

/* ------------------------------------------------------------------ *
 *  O quadro aberto: colunas lado a lado (rolagem horizontal) e o
 *  arrastar de cartões e colunas (@dnd-kit).
 *
 *  Mouse arrasta depois de 5 px; no dedo, segurar 250 ms (assim a
 *  rolagem continua livre); teclado: espaço pega, setas levam, espaço ou
 *  Enter solta, Esc cancela (Enter sozinho abre o cartão). Durante o
 *  arrasto, a disposição fica num estado local (`itens`); ao soltar,
 *  moverCartao/moverColuna gravam (e desfazem se falhar).
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const TECLAS = { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] };

// Coluna arrastada só "enxerga" colunas: sem isso, os cartões dentro dela mesma viram o alvo
// (no teclado, a seta para a direita parava no primeiro cartão da própria coluna).
const ehColuna = c => c?.data.current?.tipo === 'coluna';
const colisao = args => closestCorners(ehColuna(args.active)
  ? { ...args, droppableContainers: args.droppableContainers.filter(ehColuna) }
  : args);
function coordenadasTeclado(event, args) {
  const { active, droppableContainers: todos } = args.context;
  if (!ehColuna(active)) return sortableKeyboardCoordinates(event, args);
  const soColunas = { getEnabled: () => todos.getEnabled().filter(ehColuna), get: id => todos.get(id) };
  return sortableKeyboardCoordinates(event, { ...args, context: { ...args.context, droppableContainers: soColunas } });
}
const INSTRUCOES = { draggable: 'Para mover, aperte espaço. Use as setas para levar o item e espaço para soltar; Esc cancela.' };

export function Quadro({ quadroId }) {
  const estado = useEstado();
  const colunas = colunasDe(quadroId);
  // Cartões por coluna, como estão no estado (recalcula a cada mudança).
  const base = useMemo(
    () => Object.fromEntries(colunas.map(c => [c.id, cartoesDe(c.id).map(x => x.id)])),
    [estado.colunas, estado.cartoes, quadroId],   // eslint-disable-line react-hooks/exhaustive-deps
  );
  const cartaoPorId = useMemo(() => new Map(estado.cartoes.map(c => [c.id, c])), [estado.cartoes]);
  const [itens, setItens] = useState(null);   // disposição durante o arrasto de um cartão
  const [ativo, setAtivo] = useState(null);   // { id, tipo }
  const [novaColuna, setNovaColuna] = useState(null);
  const atual = itens ?? base;

  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: coordenadasTeclado, keyboardCodes: TECLAS }),
  );

  // Leitor de tela: em português e com o nome do item (não o id).
  const nomeDe = id => cartaoPorId.get(id)?.titulo ?? estado.colunas.find(c => c.id === id)?.nome ?? 'item';
  const anuncios = {
    onDragStart: ({ active }) => `Pegou "${nomeDe(active.id)}".`,
    onDragOver: ({ active, over }) => (over ? `"${nomeDe(active.id)}" sobre "${nomeDe(over.id)}".` : `"${nomeDe(active.id)}" fora das colunas.`),
    onDragEnd: ({ active, over }) => (over ? `"${nomeDe(active.id)}" solto em "${nomeDe(over.id)}".` : `"${nomeDe(active.id)}" solto fora; nada mudou.`),
    onDragCancel: ({ active }) => `Cancelado; "${nomeDe(active.id)}" voltou ao lugar.`,
  };

  const colunaDe = id => (id in atual ? id : Object.keys(atual).find(k => atual[k].includes(id)));

  function aoComecar({ active }) {
    setAtivo({ id: active.id, tipo: active.data.current?.tipo });
    if (active.data.current?.tipo === 'cartao') setItens(base);
  }

  // Cartão passando para outra coluna: move na disposição local (o espaço abre na hora).
  function aoPassar({ active, over }) {
    if (active.data.current?.tipo !== 'cartao' || !over) return;
    const de = colunaDe(active.id);
    const para = colunaDe(over.id);
    if (!de || !para || de === para) return;
    setItens((antes) => {
      const origem = antes[de].filter(id => id !== active.id);
      const destino = [...antes[para]];
      const pos = over.id in antes ? destino.length : Math.max(0, destino.indexOf(over.id));
      destino.splice(pos, 0, active.id);
      return { ...antes, [de]: origem, [para]: destino };
    });
  }

  function aoSoltar({ active, over }) {
    const tipo = active.data.current?.tipo;
    setAtivo(null);
    if (tipo === 'coluna') {
      setItens(null);
      if (!over) return;
      const ids = colunas.map(c => c.id);
      const alvo = ids.includes(over.id) ? over.id : colunaDe(over.id);
      const novo = ids.indexOf(alvo);
      if (novo >= 0 && alvo !== active.id) moverColuna(active.id, novo).catch(avisar);
      return;
    }
    const disposicao = itens ?? base;
    setItens(null);
    const para = over ? colunaDe(over.id) : null;
    if (!para) return;
    let lista = disposicao[para];
    if (over.id !== para && over.id !== active.id && lista.includes(over.id)) {
      lista = arrayMove(lista, lista.indexOf(active.id), lista.indexOf(over.id));
    }
    let indice = lista.indexOf(active.id);
    // Soltou antes de a disposição local chegar: vale a posição do alvo (ou o fim).
    if (indice < 0) indice = lista.includes(over.id) ? lista.indexOf(over.id) : lista.length;
    const origem = Object.keys(base).find(k => base[k].includes(active.id));
    if (origem === para && base[origem].indexOf(active.id) === indice) return;   // voltou para o mesmo lugar
    moverCartao(active.id, para, indice).catch(avisar);
  }

  async function adicionarColuna(e) {
    e.preventDefault();
    const nome = (novaColuna ?? '').replace(/\s+/g, ' ').trim();
    setNovaColuna(null);
    if (nome) criarColuna(quadroId, nome.slice(0, 60)).catch(avisar);
  }

  const cartaoAtivo = ativo?.tipo === 'cartao' ? cartaoPorId.get(ativo.id) : null;
  const ultimaId = colunas.at(-1)?.id;

  return (
    <DndContext sensors={sensores} collisionDetection={colisao} accessibility={{ announcements: anuncios, screenReaderInstructions: INSTRUCOES }}
                onDragStart={aoComecar} onDragOver={aoPassar} onDragEnd={aoSoltar} onDragCancel={() => { setAtivo(null); setItens(null); }}>
      {/* Sem encaixe (snap) durante o arrasto: ele desvia a rolagem que o @dnd-kit calcula. */}
      <div className={cx('-mx-4 flex items-start gap-3 overflow-x-auto px-4 pb-4 sm:-mx-5 sm:px-5 lg:mx-0 lg:px-0', !ativo && 'snap-x')}>
        <SortableContext items={colunas.map(c => c.id)} strategy={horizontalListSortingStrategy}>
          {colunas.map(c => (
            <Coluna key={c.id} coluna={c} ultima={c.id === ultimaId}
                    cartoes={(atual[c.id] ?? []).map(id => cartaoPorId.get(id)).filter(Boolean)} />
          ))}
        </SortableContext>

        <div className="w-72 shrink-0 snap-start">
          {novaColuna == null ? (
            <button type="button" onClick={() => setNovaColuna('')}
                    className="flex h-11 w-full items-center gap-1.5 rounded-2xl border-2 border-dashed border-borda-forte px-3 text-sm font-semibold text-texto-2 cursor-pointer hover:border-marca-600 hover:text-marca-700 [&_svg]:size-4">
              <Icone nome="mais" />Nova coluna
            </button>
          ) : (
            <form onSubmit={adicionarColuna} className="flex flex-col gap-2 rounded-2xl bg-superficie-2 p-3">
              <input className="h-9 rounded-lg border border-marca-600 bg-superficie px-3 text-md focus:outline-none sem-hover:text-[16px]"
                     placeholder="Nome da coluna" value={novaColuna} maxLength={60} autoFocus
                     onChange={e => setNovaColuna(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setNovaColuna(null); }} />
              <button type="submit" className="h-8 self-start rounded-lg bg-marca-600 px-3 text-xs font-bold text-white cursor-pointer hover:bg-marca-700">Adicionar coluna</button>
            </form>
          )}
        </div>
      </div>

      <DragOverlay>
        {cartaoAtivo ? <div className="w-66"><CartaoVisual cartao={cartaoAtivo} flutuando /></div> : null}
      </DragOverlay>
    </DndContext>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCorners, useSensor, useSensors,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useEstado } from '../../hooks/useEstado.js';
import { colunasDe, cartoesDe, moverCartao, moverColuna, criarColuna } from '../../lib/tarefas.js';
import { CORES_CATEGORIA } from '../../lib/categorias.js';
import { hojeIso } from '../../lib/datas.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Coluna, ColunaVisual } from './Coluna.jsx';
import { CartaoVisual } from './CartaoTarefa.jsx';
import { TEMAS, acentoColuna, lerTemaQuadro, nomeEtiqueta, obterTema, salvarTemaQuadro } from './temas.js';

/* ------------------------------------------------------------------ *
 *  O quadro aberto (estilo Trello): barra translúcida no topo (título
 *  editável, progresso, busca, filtros e tema de fundo), abas rápidas
 *  das listas no celular, colunas lado a lado com rolagem horizontal
 *  e arrastar de cartões e colunas.
 *
 *  No celular (< sm), Filtros e Fundo abrem como gaveta inferior fora
 *  do container com overflow-hidden/backdrop-blur para nunca cortar.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const TECLAS = { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] };
const CORES = CORES_CATEGORIA.slice(0, 8);

// Coluna arrastada só "enxerga" colunas: sem isso, os cartões dentro dela mesma viram alvo.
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

export function Quadro({ quadro, onRenomear, onApagar }) {
  const quadroId = quadro.id;
  const estado = useEstado();
  const colunas = colunasDe(quadroId);

  const base = useMemo(
    () => Object.fromEntries(colunas.map(c => [c.id, cartoesDe(c.id).map(x => x.id)])),
    [estado.colunas, estado.cartoes, quadroId],   // eslint-disable-line react-hooks/exhaustive-deps
  );
  const cartaoPorId = useMemo(() => new Map(estado.cartoes.map(c => [c.id, c])), [estado.cartoes]);

  const [itens, setItens] = useState(null);
  const [ativo, setAtivo] = useState(null);     // { id, tipo }
  const [colunaAlvo, setColunaAlvo] = useState(null);
  const [novaColuna, setNovaColuna] = useState(null);
  const [colunaVisivel, setColunaVisivel] = useState(null);

  // Aparência (por quadro, em localStorage).
  const [temaId, setTemaId] = useState(() => lerTemaQuadro(quadroId));
  useEffect(() => { setTemaId(lerTemaQuadro(quadroId)); }, [quadroId]);
  const tema = obterTema(temaId);

  const escolherTema = (id) => {
    setTemaId(id);
    salvarTemaQuadro(quadroId, id);
  };

  // Renomear quadro direto na barra.
  const [renomeando, setRenomeando] = useState(null);
  function salvarNomeQuadro(e) {
    e?.preventDefault();
    const limpo = (renomeando ?? '').replace(/\s+/g, ' ').trim();
    setRenomeando(null);
    if (limpo && limpo !== quadro.nome) onRenomear(limpo.slice(0, 60));
  }

  // Busca e filtros (client-side; pausam o arrasto enquanto ativos para preservar a ordem real).
  const [busca, setBusca] = useState('');
  const [filtroEtiqueta, setFiltroEtiqueta] = useState(null);   // cor hex | 'sem' | null
  const [filtroPrazo, setFiltroPrazo] = useState(null);         // 'atrasado' | 'com-prazo' | null
  const [popover, setPopover] = useState(null);                 // 'filtro' | 'fundo' | null
  const barraRef = useRef(null);
  const sheetRef = useRef(null);
  const carrosselRef = useRef(null);
  const novaColunaRef = useRef(null);

  const abrirNovaColuna = () => {
    setPopover(null);
    setNovaColuna('');
    requestAnimationFrame(() => {
      novaColunaRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  };

  const irParaColuna = (id) => {
    setColunaVisivel(id);
    const el = carrosselRef.current?.querySelector(`[data-coluna-id="${id}"]`);
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  const aoRolarCarrossel = () => {
    const scroller = carrosselRef.current;
    if (!scroller) return;
    const centro = scroller.scrollLeft + scroller.clientWidth / 2;
    let maisPerto = null;
    let menorDist = Infinity;
    for (const child of scroller.querySelectorAll('[data-coluna-id]')) {
      const meio = child.offsetLeft + child.offsetWidth / 2;
      const dist = Math.abs(meio - centro);
      if (dist < menorDist) {
        menorDist = dist;
        maisPerto = child.dataset.colunaId;
      }
    }
    if (maisPerto) setColunaVisivel(maisPerto);
  };

  // Trocar de quadro fecha popovers e limpa filtros.
  useEffect(() => {
    setPopover(null);
    setRenomeando(null);
    setNovaColuna(null);
    setColunaVisivel(null);
    setBusca('');
    setFiltroEtiqueta(null);
    setFiltroPrazo(null);
    if (carrosselRef.current) carrosselRef.current.scrollLeft = 0;
  }, [quadroId]);

  useEffect(() => {
    if (!popover) return undefined;
    const aoClicar = (e) => {
      if (barraRef.current?.contains(e.target) || sheetRef.current?.contains(e.target)) return;
      setPopover(null);
    };
    const aoTeclar = (e) => { if (e.key === 'Escape') setPopover(null); };
    document.addEventListener('mousedown', aoClicar);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('mousedown', aoClicar);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [popover]);

  const termoBusca = busca.trim().toLowerCase();
  const qtdFiltros = (filtroEtiqueta ? 1 : 0) + (filtroPrazo ? 1 : 0);
  const filtrado = Boolean(termoBusca || qtdFiltros);
  const limparFiltros = () => { setBusca(''); setFiltroEtiqueta(null); setFiltroPrazo(null); };

  const atual = itens ?? base;
  const ultimaId = colunas.at(-1)?.id;
  const hoje = hojeIso();
  const abaAtivaId = colunas.some(c => c.id === colunaVisivel) ? colunaVisivel : colunas[0]?.id;

  const passaFiltro = (cartao, ehUltima) => {
    if (termoBusca) {
      const noTitulo = cartao.titulo.toLowerCase().includes(termoBusca);
      const naDesc = (cartao.descricao ?? '').toLowerCase().includes(termoBusca);
      if (!noTitulo && !naDesc) return false;
    }
    if (filtroEtiqueta === 'sem' && cartao.etiqueta) return false;
    if (filtroEtiqueta && filtroEtiqueta !== 'sem' && cartao.etiqueta !== filtroEtiqueta) return false;
    if (filtroPrazo === 'com-prazo' && !cartao.prazo) return false;
    if (filtroPrazo === 'atrasado' && (!cartao.prazo || ehUltima || cartao.prazo >= hoje)) return false;
    return true;
  };

  // Totais para a barrinha de progresso do quadro.
  const totalCartoes = colunas.reduce((n, c) => n + (base[c.id]?.length ?? 0), 0);
  const feitos = colunas.length >= 2 && ultimaId ? (base[ultimaId]?.length ?? 0) : 0;
  const pctFeito = totalCartoes ? Math.round((feitos / totalCartoes) * 100) : 0;

  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: coordenadasTeclado, keyboardCodes: TECLAS }),
  );

  const nomeDe = id => cartaoPorId.get(id)?.titulo ?? estado.colunas.find(c => c.id === id)?.nome ?? 'item';
  const anuncios = {
    onDragStart: ({ active }) => `Pegou "${nomeDe(active.id)}".`,
    onDragOver: ({ active, over }) => (over ? `"${nomeDe(active.id)}" sobre "${nomeDe(over.id)}".` : `"${nomeDe(active.id)}" fora das colunas.`),
    onDragEnd: ({ active, over }) => (over ? `"${nomeDe(active.id)}" solto em "${nomeDe(over.id)}".` : `"${nomeDe(active.id)}" solto fora; nada mudou.`),
    onDragCancel: ({ active }) => `Cancelado; "${nomeDe(active.id)}" voltou ao lugar.`,
  };

  const colunaDe = (id, mapa = atual) => (id in mapa ? id : Object.keys(mapa).find(k => mapa[k].includes(id)));

  function aoComecar({ active }) {
    setAtivo({ id: active.id, tipo: active.data.current?.tipo });
    if (active.data.current?.tipo === 'cartao') {
      setItens(base);
      setColunaAlvo(colunaDe(active.id, base));
    }
  }

  function aoPassar({ active, over }) {
    if (active.data.current?.tipo !== 'cartao') return;
    if (!over) { setColunaAlvo(null); return; }
    const para = colunaDe(over.id);
    setColunaAlvo(para ?? null);
    const de = colunaDe(active.id);
    if (!de || !para || de === para) return;
    setItens((antes) => {
      if (!antes) return antes;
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
    setColunaAlvo(null);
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
    const para = over ? colunaDe(over.id, disposicao) : null;
    if (!para) return;
    let lista = disposicao[para];
    if (over.id !== para && over.id !== active.id && lista.includes(over.id)) {
      lista = arrayMove(lista, lista.indexOf(active.id), lista.indexOf(over.id));
    }
    let indice = lista.indexOf(active.id);
    if (indice < 0) indice = lista.includes(over.id) ? lista.indexOf(over.id) : lista.length;
    const origem = Object.keys(base).find(k => base[k].includes(active.id));
    if (origem === para && base[origem].indexOf(active.id) === indice) return;
    moverCartao(active.id, para, indice).catch(avisar);
  }

  async function adicionarColuna(e) {
    e.preventDefault();
    const nome = (novaColuna ?? '').replace(/\s+/g, ' ').trim();
    setNovaColuna(null);
    if (nome) criarColuna(quadroId, nome.slice(0, 60)).catch(avisar);
  }

  const cartaoAtivo = ativo?.tipo === 'cartao' ? cartaoPorId.get(ativo.id) : null;
  const colunaAtiva = ativo?.tipo === 'coluna' ? colunas.find(c => c.id === ativo.id) : null;
  const claro = tema.claro;

  const btnBarra = (ativoBtn = false) => cx(
    'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors sm:h-8.5 [&_svg]:size-3.75',
    claro
      ? (ativoBtn ? 'bg-marca-100 text-marca-700' : 'border border-borda/80 bg-white/85 text-texto-2 hover:bg-white hover:text-texto')
      : (ativoBtn ? 'bg-white text-marca-800 shadow-xs' : 'bg-white/15 text-white hover:bg-white/24'),
  );

  const iconeBarra = (perigo = false) => cx(
    'inline-grid size-8.5 shrink-0 place-items-center rounded-lg cursor-pointer transition-colors sm:size-8 [&_svg]:size-4',
    claro
      ? (perigo ? 'text-texto-2 hover:bg-vermelho-100 hover:text-vermelho-700' : 'text-texto-2 hover:bg-marca-900/7 hover:text-texto')
      : 'text-white/85 hover:bg-white/20 hover:text-white',
  );

  const conteudoFiltro = (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <strong className="text-base font-extrabold sm:text-sm sm:font-bold">Filtrar cartões</strong>
        <div className="flex items-center gap-2">
          {filtrado && (
            <button
              type="button"
              onClick={limparFiltros}
              className="text-xs font-semibold text-marca-700 cursor-pointer hover:underline"
            >
              Limpar tudo
            </button>
          )}
          <button
            type="button"
            onClick={() => setPopover(null)}
            aria-label="Fechar filtros"
            className="inline-grid size-8 place-items-center rounded-lg text-texto-2 hover:bg-superficie-2 sm:hidden [&_svg]:size-4.5"
          >
            <Icone nome="fechar" />
          </button>
        </div>
      </div>

      {/* Busca no celular */}
      <div className="relative mb-3.5 sm:hidden">
        <Icone nome="busca" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-3" />
        <input
          type="search"
          value={busca}
          onChange={e => setBusca(e.target.value)}
          placeholder="Buscar cartões…"
          className="h-10.5 w-full rounded-xl border border-borda-forte bg-superficie pl-9 pr-3 text-[16px] focus:border-marca-600 focus:outline-none focus:ring-3 focus:ring-marca-600/18"
        />
      </div>

      <p className="mb-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3">Prazo</p>
      <div className="mb-3.5 flex flex-wrap gap-2 sm:mb-3 sm:gap-1.5">
        {[
          { id: 'atrasado', rotulo: 'Atrasados' },
          { id: 'com-prazo', rotulo: 'Com prazo' },
        ].map(op => (
          <button
            key={op.id}
            type="button"
            onClick={() => setFiltroPrazo(v => (v === op.id ? null : op.id))}
            aria-pressed={filtroPrazo === op.id}
            className={cx(
              'h-9 rounded-full border px-3.5 text-xs font-semibold cursor-pointer transition-colors sm:h-7.5 sm:px-3',
              filtroPrazo === op.id
                ? 'border-marca-600 bg-marca-50 text-marca-700'
                : 'border-borda bg-superficie text-texto-2 hover:bg-superficie-2',
            )}
          >
            {op.rotulo}
          </button>
        ))}
      </div>

      <p className="mb-2 text-2xs font-bold uppercase tracking-wider text-texto-3 sm:mb-1.5">Etiqueta</p>
      <div className="flex flex-wrap items-center gap-2.5 sm:gap-2">
        {CORES.map(cor => (
          <button
            key={cor}
            type="button"
            onClick={() => setFiltroEtiqueta(v => (v === cor ? null : cor))}
            title={nomeEtiqueta(cor)}
            aria-label={`Filtrar por etiqueta ${nomeEtiqueta(cor)}`}
            aria-pressed={filtroEtiqueta === cor}
            className={cx(
              'inline-grid size-9 place-items-center rounded-full text-white cursor-pointer transition-transform hover:scale-105 sm:size-7.5',
              filtroEtiqueta === cor && 'ring-2 ring-marca-600 ring-offset-2',
            )}
            style={{ background: cor }}
          >
            {filtroEtiqueta === cor && <Icone nome="check" className="size-4 sm:size-3.5" />}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setFiltroEtiqueta(v => (v === 'sem' ? null : 'sem'))}
          aria-pressed={filtroEtiqueta === 'sem'}
          className={cx(
            'h-9 rounded-full border px-3 text-xs font-semibold cursor-pointer transition-colors sm:h-7.5 sm:px-2.5',
            filtroEtiqueta === 'sem'
              ? 'border-marca-600 bg-marca-50 text-marca-700'
              : 'border-borda text-texto-2 hover:bg-superficie-2',
          )}
        >
          Sem etiqueta
        </button>
      </div>

      {filtrado && (
        <p className="mt-3.5 rounded-xl bg-marca-50 px-3 py-2 text-2xs font-medium text-marca-800 sm:mt-3 sm:rounded-lg sm:px-2.5">
          Arrastar fica pausado enquanto um filtro estiver ativo.
        </p>
      )}
    </>
  );

  const conteudoFundo = (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <strong className="text-base font-extrabold sm:text-sm sm:font-bold">Fundo do quadro</strong>
        <button
          type="button"
          onClick={() => setPopover(null)}
          aria-label="Fechar fundos"
          className="inline-grid size-8 place-items-center rounded-lg text-texto-2 hover:bg-superficie-2 sm:hidden [&_svg]:size-4.5"
        >
          <Icone nome="fechar" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-2">
        {TEMAS.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => { escolherTema(t.id); setPopover(null); }}
            aria-pressed={t.id === tema.id}
            className={cx(
              'group relative flex h-16 items-end overflow-hidden rounded-xl border p-2.5 text-left cursor-pointer transition-transform hover:scale-[1.02] sm:h-14 sm:p-2',
              t.id === tema.id ? 'border-marca-600 ring-2 ring-marca-600/30' : 'border-borda',
            )}
            style={{ background: t.amostra }}
          >
            <span className={cx('text-xs font-bold leading-none sm:text-2xs', t.claro ? 'text-texto' : 'text-white drop-shadow-xs')}>
              {t.nome}
            </span>
            {t.id === tema.id && (
              <span className={cx(
                'absolute top-1.5 right-1.5 inline-grid size-4.5 place-items-center rounded-full',
                t.claro ? 'bg-marca-600 text-white' : 'bg-white text-marca-700',
              )}>
                <Icone nome="check" className="size-3" />
              </span>
            )}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <>
      <div
        className={cx(
          'relative flex min-h-104 flex-col overflow-hidden rounded-2xl shadow-card sm:h-[calc(100dvh-250px)] sm:min-h-[460px] sm:rounded-3xl lg:h-[calc(100dvh-210px)] lg:min-h-[480px]',
          tema.quadro,
        )}
      >
        {/* Brilho sutil decorativo de fundo (sem interferir nos cliques). */}
        <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: tema.brilho }} aria-hidden="true" />

        {/* Barra superior translúcida do quadro (2 linhas limpas no celular; 1 linha no tablet/desktop). */}
        <div
          ref={barraRef}
          className={cx(
            'relative z-20 flex flex-col gap-2.5 border-b px-3 py-2.5 backdrop-blur-md sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-2 sm:px-4',
            tema.barra,
          )}
        >
          {/* Linha 1: título do quadro + ações + progresso */}
          <div className="flex min-w-0 items-center gap-1">
            {renomeando == null ? (
              <>
                <button
                  type="button"
                  className={cx(
                    'min-w-0 max-w-64 truncate rounded-lg px-2 py-1 text-left text-base font-extrabold tracking-tight cursor-pointer transition-colors max-sm:flex-1',
                    claro ? 'text-texto hover:bg-marca-900/7' : 'text-white hover:bg-white/16',
                  )}
                  onClick={() => setRenomeando(quadro.nome)}
                  title="Clique para renomear o quadro"
                >
                  {quadro.nome}
                </button>
                <button
                  type="button"
                  className={iconeBarra()}
                  onClick={() => setRenomeando(quadro.nome)}
                  title="Renomear quadro"
                  aria-label="Renomear quadro"
                >
                  <Icone nome="editar" />
                </button>
                <button
                  type="button"
                  className={iconeBarra(true)}
                  onClick={onApagar}
                  title="Apagar quadro"
                  aria-label="Apagar quadro"
                >
                  <Icone nome="lixeira" />
                </button>
              </>
            ) : (
              <form onSubmit={salvarNomeQuadro} className="flex min-w-0 flex-1 items-center gap-1.5">
                <input
                  className="h-9 min-w-0 flex-1 rounded-lg border border-marca-600 bg-superficie px-2.5 text-md font-bold text-texto shadow-xs focus:outline-none sm:h-8.5 sm:w-60 sm:flex-none sem-hover:text-[16px]"
                  value={renomeando}
                  maxLength={60}
                  autoFocus
                  onChange={e => setRenomeando(e.target.value)}
                  onBlur={salvarNomeQuadro}
                  onKeyDown={e => { if (e.key === 'Escape') setRenomeando(null); }}
                />
              </form>
            )}

            {/* Resumo de progresso */}
            {colunas.length >= 2 && totalCartoes > 0 && (
              <div
                className={cx(
                  'ml-1 hidden items-center gap-2 rounded-full px-2.5 py-1 text-2xs font-bold md:inline-flex',
                  claro ? 'border border-borda/70 bg-white/80 text-texto-2' : 'bg-white/14 text-white/95',
                )}
                title={`${feitos} de ${totalCartoes} cartões na última lista (${colunas.at(-1)?.nome})`}
              >
                <span className={cx('h-1.5 w-14 overflow-hidden rounded-full', claro ? 'bg-borda' : 'bg-white/25')}>
                  <span
                    className={cx('block h-full rounded-full transition-[width] duration-300', claro ? 'bg-verde-600' : 'bg-white')}
                    style={{ width: `${pctFeito}%` }}
                  />
                </span>
                <span className="tabular-nums">{feitos}/{totalCartoes}</span>
              </div>
            )}
          </div>

          {/* Linha 2 no celular / direita no desktop: busca, filtros, fundo e nova lista */}
          <div className="flex items-center gap-1.5 sm:ml-auto sm:flex-wrap">
            {/* Busca rápida (desktop/tablet; no celular fica dentro de Filtros) */}
            <div className="relative max-sm:hidden">
              <Icone
                nome="busca"
                className={cx(
                  'pointer-events-none absolute top-1/2 left-2.5 size-3.75 -translate-y-1/2',
                  claro ? 'text-texto-3' : 'text-white/75',
                )}
              />
              <input
                type="search"
                value={busca}
                onChange={e => setBusca(e.target.value)}
                placeholder="Buscar cartões…"
                aria-label="Buscar cartões neste quadro"
                className={cx(
                  'h-8.5 w-44 rounded-lg pl-8 pr-7 text-xs font-medium transition-[background-color,width] duration-150 focus:w-52 focus:outline-none sem-hover:text-[16px]',
                  claro
                    ? 'border border-borda/80 bg-white/85 text-texto placeholder:text-texto-3 focus:border-marca-600 focus:bg-white'
                    : 'bg-white/14 text-white placeholder:text-white/70 focus:bg-white/24 focus:ring-2 focus:ring-white/40',
                )}
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca('')}
                  aria-label="Limpar busca"
                  className={cx(
                    'absolute top-1/2 right-1.5 inline-grid size-5.5 -translate-y-1/2 place-items-center rounded-md cursor-pointer [&_svg]:size-3.5',
                    claro ? 'text-texto-3 hover:bg-superficie-2 hover:text-texto' : 'text-white/80 hover:bg-white/20 hover:text-white',
                  )}
                >
                  <Icone nome="fechar" />
                </button>
              )}
            </div>

            {/* Botão Filtros (dropdown no desktop; gaveta inferior no celular) */}
            <div className="relative max-sm:flex-1">
              <button
                type="button"
                className={cx(btnBarra(filtrado || popover === 'filtro'), 'max-sm:w-full')}
                onClick={() => setPopover(p => (p === 'filtro' ? null : 'filtro'))}
                aria-expanded={popover === 'filtro'}
                aria-haspopup="true"
              >
                <Icone nome="filtro" />
                <span>Filtros</span>
                {(qtdFiltros > 0 || termoBusca) && (
                  <span className="rounded-full bg-marca-600 px-1.5 py-0.25 text-3xs font-bold tabular-nums text-white">
                    {qtdFiltros + (termoBusca ? 1 : 0)}
                  </span>
                )}
              </button>

              {popover === 'filtro' && (
                <div className="absolute top-full right-0 z-50 mt-2 hidden w-72 animate-surgir rounded-2xl border border-borda bg-superficie p-3.5 text-texto shadow-alta sm:block">
                  {conteudoFiltro}
                </div>
              )}
            </div>

            {/* Botão Fundo / Tema */}
            <div className="relative max-sm:flex-1">
              <button
                type="button"
                className={cx(btnBarra(popover === 'fundo'), 'max-sm:w-full')}
                onClick={() => setPopover(p => (p === 'fundo' ? null : 'fundo'))}
                aria-expanded={popover === 'fundo'}
                aria-haspopup="true"
                title="Alterar fundo do quadro"
              >
                <Icone nome="paleta" />
                <span>Fundo</span>
              </button>

              {popover === 'fundo' && (
                <div className="absolute top-full right-0 z-50 mt-2 hidden w-64 animate-surgir rounded-2xl border border-borda bg-superficie p-3.5 text-texto shadow-alta sm:block">
                  {conteudoFundo}
                </div>
              )}
            </div>

            {filtrado && (
              <button
                type="button"
                onClick={limparFiltros}
                className={cx(
                  'hidden h-8.5 items-center gap-1 rounded-lg px-2.5 text-xs font-bold cursor-pointer transition-colors sm:inline-flex [&_svg]:size-3.5',
                  claro ? 'bg-marca-100 text-marca-800 hover:bg-marca-600 hover:text-white' : 'bg-white/95 text-marca-800 hover:bg-white',
                )}
                title="Limpar busca e filtros para voltar a arrastar"
              >
                Limpar<Icone nome="fechar" />
              </button>
            )}

            {/* Nova lista (sempre visível) */}
            <button
              type="button"
              onClick={abrirNovaColuna}
              className={cx(
                'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors max-sm:flex-1 sm:h-8.5 [&_svg]:size-3.75',
                claro
                  ? 'bg-marca-600 text-white hover:bg-marca-700'
                  : 'bg-white/94 text-marca-800 shadow-xs hover:bg-white',
              )}
            >
              <Icone nome="mais" />
              <span>Nova lista</span>
            </button>
          </div>

          {/* Aviso compacto de filtro ativo no celular */}
          {filtrado && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white/90 px-2.5 py-1.5 text-2xs font-semibold text-marca-900 sm:hidden">
              <span>Filtro ativo · arrastar pausado</span>
              <button type="button" onClick={limparFiltros} className="font-bold text-marca-700 cursor-pointer hover:underline">
                Limpar
              </button>
            </div>
          )}
        </div>

        {/* Atalho rápido entre listas no celular (mostra todas e rola suavemente até a tocada) */}
        {colunas.length > 1 && (
          <nav
            aria-label="Listas do quadro"
            className="sem-barra-rolagem relative z-10 flex items-center gap-1.5 overflow-x-auto px-3 pt-2.5 pb-0.5 sm:hidden"
          >
            {colunas.map((c, idx) => {
              const acento = acentoColuna(idx, c.id === ultimaId, colunas.length);
              const ativa = c.id === abaAtivaId;
              const qtd = base[c.id]?.length ?? 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => irParaColuna(c.id)}
                  aria-current={ativa ? 'true' : undefined}
                  className={cx(
                    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors',
                    claro
                      ? (ativa ? 'bg-marca-600 text-white shadow-xs' : 'border border-borda bg-white/80 text-texto-2')
                      : (ativa ? 'bg-white text-marca-900 shadow-xs' : 'bg-white/16 text-white/90'),
                  )}
                >
                  <span
                    className={cx('size-2 shrink-0 rounded-full', !claro && ativa ? acento.ponto : claro && ativa ? 'bg-white' : acento.ponto)}
                    aria-hidden="true"
                  />
                  <span className="max-w-32 truncate">{c.nome}</span>
                  <span className={cx('tabular-nums text-3xs', ativa ? 'opacity-80' : 'opacity-70')}>{qtd}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Área das colunas (estilo Trello: carrossel fluido no celular; grade fluida no desktop). */}
        <DndContext
          sensors={sensores}
          collisionDetection={colisao}
          accessibility={{ announcements: anuncios, screenReaderInstructions: INSTRUCOES }}
          onDragStart={aoComecar}
          onDragOver={aoPassar}
          onDragEnd={aoSoltar}
          onDragCancel={() => { setAtivo(null); setItens(null); setColunaAlvo(null); }}
        >
          {/* Sem encaixe (snap) durante o arrasto: ele desvia a rolagem automática do @dnd-kit. */}
          <div
            ref={carrosselRef}
            onScroll={aoRolarCarrossel}
            className={cx(
              'relative z-10 flex min-h-0 flex-1 items-start gap-3 overflow-x-auto px-3 pt-3 pb-4 sm:gap-4 sm:px-5 sm:pt-5 sm:pb-5',
              tema.rolagem,
              !ativo && 'snap-x snap-mandatory sm:snap-proximity',
            )}
          >
            <SortableContext items={colunas.map(c => c.id)} strategy={horizontalListSortingStrategy}>
              {colunas.map((c, idx) => {
                const todosIds = atual[c.id] ?? [];
                const todosCartoes = todosIds.map(id => cartaoPorId.get(id)).filter(Boolean);
                const ehUltima = c.id === ultimaId;
                const visiveis = filtrado ? todosCartoes.filter(cart => passaFiltro(cart, ehUltima)) : todosCartoes;
                return (
                  <Coluna
                    key={c.id}
                    coluna={c}
                    cartoes={visiveis}
                    totalColuna={todosCartoes.length}
                    ultima={ehUltima}
                    indice={idx}
                    totalColunas={colunas.length}
                    fluida={colunas.length <= 4 && novaColuna == null}
                    tema={tema}
                    emCima={colunaAlvo === c.id}
                    arrastandoCartao={ativo?.tipo === 'cartao'}
                    filtrado={filtrado}
                  />
                );
              })}
            </SortableContext>

            {novaColuna != null && (
              <div ref={novaColunaRef} className="w-[calc(100%-22px)] max-w-88 shrink-0 snap-center sm:w-80 sm:snap-start">
                <form
                  onSubmit={adicionarColuna}
                  className="flex flex-col gap-2.5 rounded-2xl border border-borda bg-superficie p-3.5 shadow-alta"
                >
                  <input
                    className="h-10 rounded-lg border border-marca-600 bg-superficie px-3 text-md font-semibold text-texto placeholder:text-texto-3 focus:outline-none focus:ring-3 focus:ring-marca-600/18 sem-hover:text-[16px]"
                    placeholder="Nome da lista…"
                    value={novaColuna}
                    maxLength={60}
                    autoFocus
                    onChange={e => setNovaColuna(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape') setNovaColuna(null); }}
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="submit"
                      className="h-9 rounded-lg bg-marca-600 px-4 text-xs font-bold text-white cursor-pointer transition-colors hover:bg-marca-700"
                    >
                      Adicionar lista
                    </button>
                    <button
                      type="button"
                      className={iconeBtn('padrao', { tamanho: 'sm' })}
                      onClick={() => setNovaColuna(null)}
                      aria-label="Cancelar"
                    >
                      <Icone nome="fechar" />
                    </button>
                  </div>
                </form>
              </div>
            )}

            {colunas.length === 0 && novaColuna == null && (
              <div className={cx(
                'm-auto flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-9 text-center backdrop-blur-sm sm:px-8 sm:py-10',
                claro ? 'border-borda-forte bg-white/70' : 'border-white/30 bg-white/10',
              )}>
                <p className={cx('text-md font-semibold', claro ? 'text-texto-2' : 'text-white/90')}>
                  Este quadro ainda não tem listas.
                </p>
                <button
                  type="button"
                  onClick={abrirNovaColuna}
                  className={cx(
                    'inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold cursor-pointer transition-colors [&_svg]:size-4',
                    claro ? 'bg-marca-600 text-white hover:bg-marca-700' : 'bg-white text-marca-800 hover:bg-marca-50',
                  )}
                >
                  <Icone nome="mais" />Criar primeira lista
                </button>
              </div>
            )}
          </div>

          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
            {cartaoAtivo ? (
              <div className="w-[min(304px,82vw)]">
                <CartaoVisual cartao={cartaoAtivo} ultimaColuna={colunaDe(cartaoAtivo.id, base) === ultimaId} flutuando />
              </div>
            ) : colunaAtiva ? (
              <ColunaVisual
                coluna={colunaAtiva}
                cartoes={(base[colunaAtiva.id] ?? []).map(id => cartaoPorId.get(id)).filter(Boolean)}
                ultima={colunaAtiva.id === ultimaId}
                indice={colunas.findIndex(c => c.id === colunaAtiva.id)}
                totalColunas={colunas.length}
                tema={tema}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* Gavetas inferiores no celular (fora de overflow-hidden e backdrop-blur) */}
      {popover && (
        <div className="fixed inset-0 z-90 flex items-end sm:hidden">
          <div className="absolute inset-0 bg-veu/45 backdrop-blur-[2px]" onClick={() => setPopover(null)} aria-hidden="true" />
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            className="relative z-10 max-h-[75dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-superficie px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))] text-texto shadow-alta"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-borda-forte" aria-hidden="true" />
            {popover === 'filtro' ? conteudoFiltro : conteudoFundo}
          </div>
        </div>
      )}
    </>
  );
}

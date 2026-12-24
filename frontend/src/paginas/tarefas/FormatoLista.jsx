import { useState } from 'react';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import {
  agruparTarefas, camposDoGrupo, codigo, subtarefasDe, estaBloqueada, acharProjeto, acharTarefa, estaFechada,
  salvarTarefa, moverTarefa,
} from '../../lib/tarefas.js';
import {
  ComMenu, Opcoes, IconeEstado, IconePrioridade, SeloPrazo, Rotulo, PontoProjeto, opcoesEstado, opcoesPrioridade, abrirTarefa,
} from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Formato lista: grupos (por estado, lista, projeto…) que recolhem,
 *  linhas com caixinha de seleção, código, estado, título, rótulos,
 *  projeto e prazo. No computador, arrastar a linha para outro grupo
 *  muda o campo do grupo; com "Ordenar: manual", muda também a ordem.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const ARRASTA_GRUPO = ['estado', 'prioridade', 'projeto', 'lista'];

export function FormatoLista({ tarefas, exib, selecionadas, aoSelecionar, foco, novaTarefa, estados }) {
  const [recolhidos, setRecolhidos] = useState(() => new Set());
  const [arrastando, setArrastando] = useState(null);
  const [alvo, setAlvo] = useState(null);          // { grupo, antesDe: id | null }
  // Numa lista só, aparecem todos os estados dela (mesmo vazios, para soltar ali); com várias, só os que têm tarefa.
  const estadosFixos = exib.agrupar === 'estado' && estados
    ? estados.filter(e => (exib.concluidas || !estaFechada(e)) && (!['duplicada', 'triagem'].includes(e) || tarefas.some(t => t.estado === e)))
    : null;
  const grupos = agruparTarefas(tarefas, exib.agrupar, { estados: estadosFixos });
  const podeArrastar = ARRASTA_GRUPO.includes(exib.agrupar) || exib.ordenar === 'manual';
  const compacta = exib.densidade === 'compacta';
  const algumaSelecionada = selecionadas.size > 0;

  const alternarGrupo = chave => setRecolhidos((s) => {
    const n = new Set(s);
    if (n.has(chave)) n.delete(chave); else n.add(chave);
    return n;
  });

  function soltar(grupo, antesDe) {
    const id = arrastando;
    setArrastando(null);
    setAlvo(null);
    const t = acharTarefa(id);
    if (!t) return;
    const campos = ARRASTA_GRUPO.includes(exib.agrupar) ? camposDoGrupo(exib.agrupar, grupo.chave) : {};
    const mudouGrupo = Object.entries(campos ?? {}).some(([k, v]) => t[k] !== v);
    if (exib.ordenar === 'manual') {
      const irmas = grupo.tarefas.filter(x => x.id !== id);
      const i = antesDe ? irmas.findIndex(x => x.id === antesDe) : irmas.length;
      const pos = i < 0 ? irmas.length : i;
      moverTarefa(id, mudouGrupo ? campos : {}, irmas[pos - 1]?.id ?? null, irmas[pos]?.id ?? null).catch(avisar);
    } else if (mudouGrupo) {
      salvarTarefa(id, campos).catch(avisar);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {grupos.map((g) => {
        const fechado = recolhidos.has(g.chave);
        const ehAlvo = alvo?.grupo === g.chave;
        return (
          <section
            key={g.chave}
            className={cx('overflow-hidden rounded-2xl border bg-superficie shadow-card transition-colors', ehAlvo && !alvo.antesDe ? 'border-marca-600/60' : 'border-borda')}
            onDragOver={(e) => { if (arrastando && podeArrastar) { e.preventDefault(); if (!ehAlvo) setAlvo({ grupo: g.chave, antesDe: null }); } }}
            onDrop={(e) => { if (arrastando) { e.preventDefault(); soltar(g, alvo?.grupo === g.chave ? alvo.antesDe : null); } }}
          >
            {exib.agrupar !== 'nenhum' && (
              <header className="flex items-center gap-2 bg-superficie-2/70 py-1.5 pr-2 pl-2.5">
                <button type="button" onClick={() => alternarGrupo(g.chave)} aria-expanded={!fechado}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left">
                  <Icone nome="chev-baixo" className={cx('size-3.75 text-texto-3 transition-transform', fechado && '-rotate-90')} />
                  <CabecaGrupo por={exib.agrupar} grupo={g} />
                  <span className="text-xs font-semibold text-texto-3">{g.tarefas.length}</span>
                </button>
                {novaTarefa && (
                  <button type="button" className="grid size-7 cursor-pointer place-items-center rounded-md text-texto-3 hover:bg-superficie hover:text-texto"
                          aria-label={`Nova tarefa em ${g.rotulo}`} title="Nova tarefa aqui"
                          onClick={() => novaTarefa(camposDoGrupo(exib.agrupar, g.chave) ?? {})}>
                    <Icone nome="mais" className="size-4" />
                  </button>
                )}
              </header>
            )}
            {!fechado && (
              <ul className="divide-y divide-borda/70">
                {g.tarefas.map(t => (
                  <LinhaTarefa
                    key={t.id} t={t} compacta={compacta} focada={foco === t.id}
                    selecionada={selecionadas.has(t.id)} mostrarCaixa={algumaSelecionada} aoSelecionar={aoSelecionar}
                    arrastavel={podeArrastar} arrastando={arrastando === t.id}
                    linhaAlvo={ehAlvo && alvo.antesDe === t.id}
                    aoComecar={() => setArrastando(t.id)} aoTerminar={() => { setArrastando(null); setAlvo(null); }}
                    aoPassar={() => { if (arrastando && arrastando !== t.id) setAlvo({ grupo: g.chave, antesDe: t.id }); }}
                  />
                ))}
                {!g.tarefas.length && <li className="px-4 py-3 text-xs text-texto-3">Nenhuma tarefa</li>}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function CabecaGrupo({ por, grupo }) {
  if (por === 'estado') return <><IconeEstado estado={grupo.chave} /><span className="truncate text-sm font-bold text-texto">{grupo.rotulo}</span></>;
  if (por === 'prioridade') return <><IconePrioridade prioridade={grupo.chave} /><span className="truncate text-sm font-bold text-texto">{grupo.rotulo}</span></>;
  if (por === 'projeto') {
    const p = acharProjeto(grupo.chave);
    return <>{p ? <PontoProjeto cor={p.cor} /> : <span className="size-2.5 rounded-[3px] border border-dashed border-texto-3" />}<span className="truncate text-sm font-bold text-texto">{grupo.rotulo}</span></>;
  }
  return <span className="truncate text-sm font-bold text-texto">{grupo.rotulo}</span>;
}

export function LinhaTarefa({ t, compacta, focada, selecionada, mostrarCaixa, aoSelecionar, arrastavel, arrastando, linhaAlvo, aoComecar, aoTerminar, aoPassar }) {
  const subs = subtarefasDe(t.id);
  const feitasSub = subs.filter(s => estaFechada(s.estado)).length;
  const projeto = t.projeto_id ? acharProjeto(t.projeto_id) : null;
  const pai = t.pai_id ? acharTarefa(t.pai_id) : null;
  const bloqueada = !estaFechada(t.estado) && estaBloqueada(t.id);
  const fechada = estaFechada(t.estado);

  return (
    <li
      draggable={arrastavel}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id); aoComecar(); }}
      onDragEnd={aoTerminar}
      onDragOver={aoPassar}
      className={cx(
        'group relative flex items-center gap-2 pr-3 pl-1.5 transition-colors',
        compacta ? 'min-h-9' : 'min-h-11.5',
        selecionada ? 'bg-marca-50' : focada ? 'bg-superficie-2' : 'hover:bg-superficie-2/70',
        arrastando && 'opacity-40',
        linhaAlvo && 'before:absolute before:inset-x-2 before:-top-px before:h-0.5 before:rounded-full before:bg-marca-600',
      )}
    >
      <label className={cx('grid size-6 shrink-0 cursor-pointer place-items-center', !mostrarCaixa && !selecionada && 'sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100')}>
        <input type="checkbox" className="size-3.75 cursor-pointer accent-marca-600" checked={selecionada} onChange={() => aoSelecionar(t.id)} aria-label={`Selecionar ${codigo(t)}`} />
      </label>
      {arrastavel && <Icone nome="arrastar" className="-mx-1 size-3.5 shrink-0 cursor-grab text-texto-3 opacity-0 max-sm:hidden group-hover:opacity-100" />}

      <ComMenu largura={220} titulo="Prioridade" botao={({ ref, alternar, ...a }) => (
        <button ref={ref} type="button" onClick={alternar} {...a} className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-superficie" aria-label="Prioridade">
          <IconePrioridade prioridade={t.prioridade} />
        </button>
      )}>
        {fechar => <Opcoes opcoes={opcoesPrioridade()} valor={t.prioridade} aoEscolher={(v) => { fechar(); salvarTarefa(t.id, { prioridade: v }).catch(avisar); }} />}
      </ComMenu>

      <span className="w-15 shrink-0 font-mono text-2xs font-semibold text-texto-3 max-sm:hidden">{codigo(t)}</span>

      <ComMenu largura={220} titulo="Estado" botao={({ ref, alternar, ...a }) => (
        <button ref={ref} type="button" onClick={alternar} {...a} className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-superficie" aria-label="Estado">
          <IconeEstado estado={t.estado} />
        </button>
      )}>
        {fechar => <Opcoes opcoes={opcoesEstado(t.lista_id)} valor={t.estado} aoEscolher={(v) => { fechar(); salvarTarefa(t.id, { estado: v }).catch(avisar); }} />}
      </ComMenu>

      <button type="button" onClick={() => abrirTarefa(t.id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 text-left">
        {pai && <span className="hidden shrink-0 items-center gap-0.5 text-2xs text-texto-3 sm:inline-flex"><Icone nome="subtarefa" className="size-3" />{codigo(pai)}</span>}
        <span className={cx('min-w-0 truncate text-md', fechada ? 'text-texto-3 line-through decoration-texto-3/50' : 'text-texto')}>{t.titulo}</span>
        {subs.length > 0 && (
          <span className="inline-flex shrink-0 items-center gap-0.5 text-2xs font-semibold text-texto-3" title="Subtarefas feitas">
            <Icone nome="subtarefa" className="size-3" />{feitasSub}/{subs.length}
          </span>
        )}
        {bloqueada && <span className="shrink-0 rounded bg-vermelho-100 px-1.5 py-px text-[10px] font-bold text-vermelho-600" title="Bloqueada por outra tarefa aberta">Bloqueada</span>}
        {t.repetir !== 'nao' && <Icone nome="repetir" className="size-3.5 shrink-0 text-texto-3" />}
      </button>

      <div className="flex shrink-0 items-center gap-1.5">
        <span className="flex items-center gap-1 max-md:hidden">
          {t.rotulos.slice(0, 2).map(r => <Rotulo key={r} nome={r} />)}
          {t.rotulos.length > 2 && <span className="text-2xs text-texto-3">+{t.rotulos.length - 2}</span>}
        </span>
        {projeto && (
          <span className="hidden max-w-36 items-center gap-1.5 truncate rounded-full border border-borda px-2 py-px text-2xs font-semibold text-texto-2 lg:inline-flex">
            <PontoProjeto cor={projeto.cor} className="size-2" /><span className="truncate">{projeto.nome}</span>
          </span>
        )}
        <SeloPrazo iso={t.prazo} estado={t.estado} compacto={compacta} />
      </div>
    </li>
  );
}

import { useEffect, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { hojeIso, diasEntre } from '../../lib/datas.js';
import { btn, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Markdown } from '../../componentes/Markdown.jsx';
import {
  ESTADOS_PROJETO, ESTADOS, CONJUNTOS, projetosDaConta, acharProjeto, acharLista, acharIniciativa, marcosDe, progressoDoProjeto,
  salvarProjeto, apagarProjeto, criarMarco, salvarMarco, apagarMarco, lerAtividadesDoProjeto, ativa, estaFechada, codigo, acharTarefa,
} from '../../lib/tarefas.js';
import { ComMenu, Opcoes, EscolhaData, BarraProgresso, fmtData, IconeEstado } from './pecas.jsx';
import { VisaoTarefas } from './VisaoTarefas.jsx';

/* ------------------------------------------------------------------ *
 *  Projetos: lista agrupada por estado, com progresso (feitas sobre o
 *  total, sem contar canceladas). A página do projeto tem Visão geral
 *  (progresso, entrega, tarefas, marcos, "Sobre" em Markdown, período),
 *  Tarefas (a visão completa, só deste projeto), Marcos e Histórico.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const ORDEM_GRUPOS = ['em_andamento', 'planejado', 'ideia', 'pausado', 'concluido', 'cancelado'];

const TOM_ESTADO = {
  ideia: 'bg-superficie-2 text-texto-2',
  planejado: 'bg-marca-50 text-marca-700',
  em_andamento: 'bg-amarelo-100 text-amarelo-700',
  pausado: 'bg-laranja-100 text-laranja-700',
  concluido: 'bg-verde-100 text-verde-700',
  cancelado: 'bg-superficie-2 text-texto-3',
};

export function SeloEstadoProjeto({ estado }) {
  return <span className={cx('inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-2xs font-bold', TOM_ESTADO[estado])}>{ESTADOS_PROJETO[estado]}</span>;
}

function textoEntrega(projeto, hoje = hojeIso()) {
  if (!projeto.entrega) return null;
  if (['concluido', 'cancelado'].includes(projeto.estado)) return fmtData(projeto.entrega);
  const dif = diasEntre(hoje, projeto.entrega);
  if (dif < 0) return `${fmtData(projeto.entrega)} · atrasado`;
  if (dif === 0) return 'Hoje';
  return `${fmtData(projeto.entrega)} · ${dif === 1 ? 'falta 1 dia' : `faltam ${dif} dias`}`;
}

export function Projetos() {
  const estado = useEstado();
  const projetos = projetosDaConta();
  const [mostrarFechados, setMostrarFechados] = useState(false);
  const grupos = ORDEM_GRUPOS
    .filter(e => mostrarFechados || !['concluido', 'cancelado'].includes(e))
    .map(e => ({ estado: e, projetos: projetos.filter(p => p.estado === e) }))
    .filter(g => g.projetos.length);
  const fechados = projetos.filter(p => ['concluido', 'cancelado'].includes(p.estado)).length;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] sm:text-[30px]">Projetos</h1>
          <p className="mt-1 text-sm text-texto-2">Tarefas que juntas entregam algo maior, com prazo e marcos.</p>
        </div>
        <button type="button" className={cx(btn('marca'), 'rounded-xl')} onClick={() => abrirModal('projeto', {})}>
          <Icone nome="mais" />Novo projeto
        </button>
      </header>

      {!projetos.length ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-borda-forte bg-superficie px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-600"><Icone nome="camadas" className="size-6" /></span>
          <p className="text-lg font-bold text-texto">Nenhum projeto ainda</p>
          <p className="max-w-sm text-sm text-texto-2">Mudança de casa, lançamento, reforma: junte as tarefas, marque a entrega e acompanhe o progresso.</p>
          <button type="button" className={cx(btn('marca'), 'rounded-xl')} onClick={() => abrirModal('projeto', {})}><Icone nome="mais" />Criar projeto</button>
        </div>
      ) : (
        <>
          {grupos.map(g => (
            <section key={g.estado} className="flex flex-col gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-texto">
                <SeloEstadoProjeto estado={g.estado} /><span className="text-xs font-semibold text-texto-3">{g.projetos.length}</span>
              </h2>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-2.5">
                {g.projetos.map(p => <CartaoProjeto key={p.id} p={p} tarefas={estado.tarefas} />)}
              </ul>
            </section>
          ))}
          {fechados > 0 && (
            <button type="button" className="self-start cursor-pointer text-sm font-semibold text-texto-2 hover:text-texto" onClick={() => setMostrarFechados(m => !m)}>
              {mostrarFechados ? 'Esconder concluídos e cancelados' : `Mostrar concluídos e cancelados (${fechados})`}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function CartaoProjeto({ p, tarefas }) {
  const prog = progressoDoProjeto(p.id, tarefas);
  const lista = p.lista_id ? acharLista(p.lista_id) : null;
  const entrega = textoEntrega(p);
  const atrasado = entrega?.includes('atrasado');
  return (
    <li>
      <a href={`#/tarefas/projetos/${p.id}`} className="flex h-full flex-col gap-3 rounded-2xl border border-borda bg-superficie p-4 no-underline shadow-card transition-shadow hover:shadow-hover">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-white" style={{ background: p.cor }}>
            <Icone nome="camadas" className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-md font-bold text-texto">{p.nome}</p>
            <p className="truncate text-xs text-texto-3">{lista ? lista.nome : 'Sem lista'}{p.iniciativa_id && acharIniciativa(p.iniciativa_id) ? ` · ${acharIniciativa(p.iniciativa_id).nome}` : ''}</p>
          </div>
          <span className="text-sm font-bold text-texto">{prog.pct}%</span>
        </div>
        <BarraProgresso pct={prog.pct} cor={p.cor} />
        <div className="flex items-center justify-between text-xs text-texto-2">
          <span>{prog.feitas} de {prog.total} {prog.total === 1 ? 'tarefa' : 'tarefas'}</span>
          {entrega && <span className={cx('inline-flex items-center gap-1', atrasado && 'font-semibold text-vermelho-600')}><Icone nome="calendario" className="size-3.5" />{entrega}</span>}
        </div>
      </a>
    </li>
  );
}

/* ---------- Página do projeto ---------- */

const ABAS = [['visao', 'Visão geral'], ['tarefas', 'Tarefas'], ['marcos', 'Marcos'], ['historico', 'Histórico']];

export function ProjetoDetalhe({ id, sub = 'visao' }) {
  const estado = useEstado();
  const p = acharProjeto(id);
  if (!p) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-lg font-bold">Projeto não encontrado</p>
        <a href="#/tarefas/projetos" className={btn('secundario')}>Ver projetos</a>
      </div>
    );
  }
  const aba = ABAS.some(([a]) => a === sub) ? sub : 'visao';

  async function apagar() {
    const n = estado.tarefas.filter(t => t.projeto_id === p.id && !t.excluida_em).length;
    const ok = await confirmar({
      titulo: `Apagar o projeto "${p.nome}"?`,
      mensagem: n ? `As ${n === 1 ? 'tarefa continua' : `${n} tarefas continuam`}, só que sem projeto. Os marcos somem.` : 'Os marcos dele também somem.',
      botao: 'Apagar projeto',
    });
    if (!ok) return;
    location.hash = '#/tarefas/projetos';
    apagarProjeto(p.id).catch(avisar);
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: p.cor }}><Icone nome="camadas" className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <a href="#/tarefas/projetos" className="text-xs font-semibold text-texto-3 no-underline hover:text-texto">Projetos</a>
          <h1 className="font-titulo text-[24px] leading-tight tracking-[-0.01em] sm:text-[30px]">{p.nome}</h1>
        </div>
        <div className="flex items-center gap-2">
          <ComMenu largura={210} alinhar="fim" titulo="Estado do projeto" botao={({ ref, alternar, ...a }) => (
            <button ref={ref} type="button" onClick={alternar} {...a} className="cursor-pointer"><SeloEstadoProjeto estado={p.estado} /></button>
          )}>
            {fechar => <Opcoes opcoes={Object.entries(ESTADOS_PROJETO).map(([v, r]) => ({ valor: v, rotulo: r }))} valor={p.estado} aoEscolher={(v) => { fechar(); salvarProjeto(p.id, { estado: v }).catch(avisar); }} />}
          </ComMenu>
          <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('projeto', { projetoId: p.id })}><Icone nome="editar" />Editar</button>
          <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={apagar} aria-label="Apagar projeto" title="Apagar projeto"><Icone nome="lixeira" /></button>
        </div>
      </header>

      <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-borda px-1 [scrollbar-width:none]" role="tablist">
        {ABAS.map(([a, r]) => (
          <a key={a} href={`#/tarefas/projetos/${p.id}/${a}`} role="tab" aria-selected={aba === a}
             className={cx('-mb-px shrink-0 border-b-2 px-3 py-2.5 text-md no-underline', aba === a ? 'border-marca-600 font-semibold text-marca-700' : 'border-transparent text-texto-2 hover:text-texto')}>
            {r}
          </a>
        ))}
      </nav>

      {aba === 'visao' && <VisaoGeralProjeto p={p} />}
      {aba === 'tarefas' && (
        <VisaoTarefas
          embutida chave={`projeto:${p.id}`} base={t => t.projeto_id === p.id}
          novaPadrao={{ projeto_id: p.id, ...(p.lista_id ? { lista_id: p.lista_id } : {}) }}
          estadosQuadro={CONJUNTOS[acharLista(p.lista_id)?.estados ?? 'completo'].estados}
        />
      )}
      {aba === 'marcos' && <MarcosProjeto p={p} />}
      {aba === 'historico' && <HistoricoProjeto p={p} />}
    </div>
  );
}

function Indicador({ rotulo, valor, detalhe, tom }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-borda bg-superficie p-4 shadow-card">
      <span className="text-2xs font-bold uppercase tracking-wider text-texto-3">{rotulo}</span>
      <span className={cx('text-[22px] font-bold leading-tight', tom ?? 'text-texto')}>{valor}</span>
      {detalhe && <span className="text-xs text-texto-2">{detalhe}</span>}
    </div>
  );
}

function VisaoGeralProjeto({ p }) {
  const estado = useEstado();
  const prog = progressoDoProjeto(p.id, estado.tarefas);
  const marcos = marcosDe(p.id);
  const hoje = hojeIso();
  const proximo = marcos.find(m => m.data && m.data >= hoje);
  const doProjeto = estado.tarefas.filter(t => t.projeto_id === p.id && ativa(t));
  const abertas = doProjeto.filter(t => !estaFechada(t.estado));
  const atrasadas = abertas.filter(t => t.prazo && t.prazo < hoje).length;
  const [editando, setEditando] = useState(false);
  const [sobre, setSobre] = useState(p.descricao ?? '');
  useEffect(() => { if (!editando) setSobre(p.descricao ?? ''); }, [p.descricao, editando]);
  const lista = p.lista_id ? acharLista(p.lista_id) : null;
  const iniciativa = p.iniciativa_id ? acharIniciativa(p.iniciativa_id) : null;
  const entrega = textoEntrega(p);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Indicador rotulo="Progresso" valor={`${prog.pct}%`} detalhe={<BarraProgresso pct={prog.pct} cor={p.cor} className="mt-1" />} />
        <Indicador rotulo="Entrega" valor={p.entrega ? fmtData(p.entrega) : '—'} detalhe={entrega?.split(' · ')[1] ?? (p.entrega ? '' : 'Sem data')} tom={entrega?.includes('atrasado') ? 'text-vermelho-600' : undefined} />
        <Indicador rotulo="Tarefas" valor={`${prog.feitas}/${prog.total}`} detalhe={atrasadas ? `${atrasadas} atrasada${atrasadas > 1 ? 's' : ''}` : `${abertas.length} em aberto`} tom={undefined} />
        <Indicador rotulo="Marcos" valor={marcos.length} detalhe={proximo ? `Próximo: ${proximo.nome} · ${fmtData(proximo.data)}` : 'Nenhum pela frente'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <section className="flex flex-col gap-2 rounded-2xl border border-borda bg-superficie p-4 shadow-card">
          <header className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Sobre</h3>
            {!editando && <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => setEditando(true)}><Icone nome="editar" />Editar</button>}
          </header>
          {editando ? (
            <>
              <textarea autoFocus className="min-h-40 rounded-xl border border-marca-600 px-3 py-2.5 text-md leading-relaxed focus:outline-none sem-hover:text-[16px]"
                        value={sobre} maxLength={10000} placeholder="Objetivo, escopo, decisões… (aceita Markdown)" onChange={e => setSobre(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEditando(false); } }} />
              <div className="flex justify-end gap-2">
                <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => setEditando(false)}>Cancelar</button>
                <button type="button" className={btn('marca', { tamanho: 'sm' })} onClick={() => { setEditando(false); salvarProjeto(p.id, { descricao: sobre.trim() || null }).catch(avisar); }}>Salvar</button>
              </div>
            </>
          ) : p.descricao ? <Markdown texto={p.descricao} /> : (
            <button type="button" onClick={() => setEditando(true)} className="cursor-text rounded-xl border border-dashed border-borda-forte px-3 py-4 text-left text-md text-texto-3 hover:text-texto-2">
              Para que serve este projeto? O que conta como pronto?
            </button>
          )}
        </section>

        <aside className="flex flex-col gap-3 rounded-2xl border border-borda bg-superficie p-4 text-sm shadow-card">
          <Dado rotulo="Lista">{lista ? <a href={`#/tarefas/listas/${lista.id}`} className="font-semibold text-marca-700 no-underline hover:underline">{lista.nome}</a> : '—'}</Dado>
          <Dado rotulo="Período">
            <ComMenu largura={260} titulo="Início" botao={({ ref, alternar, ...a }) => (
              <button ref={ref} type="button" onClick={alternar} {...a} className="cursor-pointer font-semibold hover:text-marca-700">{p.inicio ? fmtData(p.inicio) : 'Início'}</button>
            )}>
              {fechar => <EscolhaData valor={p.inicio} rotuloVazio="Sem início" aoEscolher={(v) => { fechar(); salvarProjeto(p.id, { inicio: v, ...(v && p.entrega && v > p.entrega ? { entrega: v } : {}) }).catch(avisar); }} />}
            </ComMenu>
            <span className="text-texto-3"> → </span>
            <ComMenu largura={260} titulo="Entrega" botao={({ ref, alternar, ...a }) => (
              <button ref={ref} type="button" onClick={alternar} {...a} className="cursor-pointer font-semibold hover:text-marca-700">{p.entrega ? fmtData(p.entrega) : 'Entrega'}</button>
            )}>
              {fechar => <EscolhaData valor={p.entrega} rotuloVazio="Sem entrega" aoEscolher={(v) => { fechar(); salvarProjeto(p.id, { entrega: v, ...(v && p.inicio && v < p.inicio ? { inicio: v } : {}) }).catch(avisar); }} />}
            </ComMenu>
          </Dado>
          <Dado rotulo="Iniciativa">{iniciativa ? <a href="#/tarefas/roteiro" className="font-semibold text-marca-700 no-underline hover:underline">{iniciativa.nome}</a> : '—'}</Dado>
          <Dado rotulo="Criado em">{new Date(p.criado_em).toLocaleDateString('pt-BR')}</Dado>
          {p.concluido_em && <Dado rotulo="Concluído em">{new Date(p.concluido_em).toLocaleDateString('pt-BR')}</Dado>}
        </aside>
      </div>

      {abertas.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-borda bg-superficie p-4 shadow-card">
          <header className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Próximas do projeto</h3>
            <a href={`#/tarefas/projetos/${p.id}/tarefas`} className="text-xs font-bold text-marca-700 no-underline hover:underline">Ver todas</a>
          </header>
          <ul className="flex flex-col divide-y divide-borda/70">
            {[...abertas].sort((a, b) => String(a.prazo ?? '9').localeCompare(String(b.prazo ?? '9'))).slice(0, 6).map(t => (
              <li key={t.id}>
                <a href={`#/tarefas/projetos/${p.id}?t=${t.id}`} className="flex items-center gap-2 py-2 text-sm no-underline">
                  <IconeEstado estado={t.estado} />
                  <span className="font-mono text-2xs text-texto-3">{codigo(t)}</span>
                  <span className="min-w-0 flex-1 truncate text-texto">{t.titulo}</span>
                  {t.prazo && <span className={cx('text-xs', t.prazo < hoje ? 'font-semibold text-vermelho-600' : 'text-texto-3')}>{fmtData(t.prazo)}</span>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Dado({ rotulo, children }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-2xs font-bold uppercase tracking-wider text-texto-3">{rotulo}</span>
      <span className="text-texto">{children}</span>
    </div>
  );
}

function MarcosProjeto({ p }) {
  const estado = useEstado();
  const marcos = marcosDe(p.id);
  const [nome, setNome] = useState('');
  const [data, setData] = useState('');
  const hoje = hojeIso();

  async function adicionar(e) {
    e.preventDefault();
    const limpo = nome.replace(/\s+/g, ' ').trim();
    if (!limpo) return;
    try {
      await criarMarco({ projeto_id: p.id, nome: limpo.slice(0, 80), data: data || null });
      setNome(''); setData('');
    } catch (falha) { avisar(falha); }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-texto-2">Marcos são pontos de chegada do projeto. No roteiro, aparecem como losangos na linha do projeto.</p>
      <ul className="flex flex-col gap-2">
        {marcos.map((m) => {
          const tarefas = estado.tarefas.filter(t => t.marco_id === m.id && !t.excluida_em);
          const feitas = tarefas.filter(t => estaFechada(t.estado)).length;
          const passou = m.data && m.data < hoje && feitas < tarefas.length;
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-borda bg-superficie px-4 py-3 shadow-card">
              <Icone nome="losango" className={cx('size-5', tarefas.length && feitas === tarefas.length ? 'text-verde-600' : 'text-violeta-600')} />
              <div className="min-w-0 flex-1">
                <input className="w-full border-0 bg-transparent p-0 text-md font-semibold text-texto focus:outline-none" defaultValue={m.nome} maxLength={80}
                       onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== m.nome) salvarMarco(m.id, { nome: v }).catch(avisar); else e.target.value = m.nome; }}
                       aria-label="Nome do marco" />
                <p className="text-xs text-texto-3">{tarefas.length ? `${feitas} de ${tarefas.length} tarefas feitas` : 'Nenhuma tarefa ligada (escolha o marco na tarefa)'}</p>
              </div>
              <ComMenu largura={260} titulo="Data do marco" botao={({ ref, alternar, ...a }) => (
                <button ref={ref} type="button" onClick={alternar} {...a} className={cx(btn('secundario', { tamanho: 'sm' }), passou && 'text-vermelho-600')}>
                  <Icone nome="calendario" />{m.data ? fmtData(m.data) : 'Sem data'}
                </button>
              )}>
                {fechar => <EscolhaData valor={m.data} rotuloVazio="Sem data" aoEscolher={(v) => { fechar(); salvarMarco(m.id, { data: v }).catch(avisar); }} />}
              </ComMenu>
              <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} aria-label={`Apagar ${m.nome}`}
                      onClick={async () => { if (await confirmar({ titulo: `Apagar o marco "${m.nome}"?`, mensagem: 'As tarefas ligadas a ele ficam, sem marco.', botao: 'Apagar' })) apagarMarco(m.id).catch(avisar); }}>
                <Icone nome="lixeira" />
              </button>
            </li>
          );
        })}
      </ul>
      <form onSubmit={adicionar} className="flex flex-col gap-2 rounded-2xl border border-dashed border-borda-forte p-3 sm:flex-row sm:items-center">
        <input className="h-10 min-w-0 flex-1 rounded-lg border border-borda px-3 text-md focus:border-marca-600 focus:outline-none sem-hover:text-[16px]"
               placeholder="Novo marco (ex.: Contrato assinado)" value={nome} maxLength={80} onChange={e => setNome(e.target.value)} />
        <input type="date" className="h-10 rounded-lg border border-borda px-3 text-sm focus:border-marca-600 focus:outline-none sem-hover:text-[16px]" value={data} onChange={e => setData(e.target.value)} aria-label="Data do marco" />
        <button type="submit" className={btn('marca')} disabled={!nome.trim()}><Icone nome="mais" />Adicionar</button>
      </form>
    </div>
  );
}

function textoProjeto(a) {
  const d = a.dados ?? {};
  const tarefa = a.tarefa_id ? acharTarefa(a.tarefa_id) : null;
  const ref = tarefa ? `${codigo(tarefa)} ${tarefa.titulo}` : 'uma tarefa';
  switch (a.tipo) {
    case 'criou_projeto': return 'Projeto criado';
    case 'marco': return `Marco adicionado: ${d.nome}${d.data ? ` (${fmtData(d.data)})` : ''}`;
    case 'mudou_projeto':
      if (d.campo === 'estado') return `Estado: ${ESTADOS_PROJETO[d.de] ?? '—'} → ${ESTADOS_PROJETO[d.para] ?? '—'}`;
      if (d.campo === 'entrega') return d.para ? `Entrega para ${fmtData(d.para)}` : 'Tirou a entrega';
      if (d.campo === 'inicio') return d.para ? `Início em ${fmtData(d.para)}` : 'Tirou o início';
      if (d.campo === 'nome') return `Renomeado para “${d.para}”`;
      return 'Projeto alterado';
    case 'criou': return `Nova tarefa: ${ref}`;
    case 'mudou':
      if (d.campo === 'estado') return `${ref}: ${ESTADOS[d.de]?.rotulo ?? '—'} → ${ESTADOS[d.para]?.rotulo ?? '—'}`;
      if (d.campo === 'projeto_id') return d.para ? `${ref} entrou no projeto` : `${ref} saiu do projeto`;
      return `${ref} foi alterada`;
    case 'excluiu': return `${ref} foi para a lixeira`;
    case 'arquivou': return `${ref} foi arquivada`;
    default: return `${ref} foi alterada`;
  }
}

function HistoricoProjeto({ p }) {
  const [itens, setItens] = useState(null);
  useEffect(() => {
    let vivo = true;
    lerAtividadesDoProjeto(p.id).then(a => vivo && setItens(a)).catch(() => vivo && setItens([]));
    return () => { vivo = false; };
  }, [p.id, p.estado, p.entrega, p.nome]);
  if (itens == null) return <p className="text-sm text-texto-3">Carregando…</p>;
  return (
    <ol className="relative ml-2 flex flex-col gap-3 border-l border-borda pl-5">
      {itens.map(a => (
        <li key={a.id} className="relative text-sm text-texto-2">
          <span className="absolute top-1.5 -left-[25px] size-2 rounded-full border-2 border-fundo bg-borda-forte" />
          {textoProjeto(a)} <span className="text-2xs text-texto-3">· {new Date(a.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        </li>
      ))}
      {!itens.length && <li className="text-sm text-texto-3">Nada nos últimos 30 dias.</li>}
    </ol>
  );
}

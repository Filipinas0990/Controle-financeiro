import { useEffect, useMemo, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { pilhaModais, abrirModal } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Chave } from '../../componentes/EscolhaDeAreas.jsx';
import {
  ESTADOS, PRIORIDADES, CONTEXTOS, PRAZOS_FILTRO, ORIGENS, FORMATOS, AGRUPAMENTOS, ORDENACOES, EXIBICAO_PADRAO, FILTROS_VAZIOS,
  filtrarTarefas, aplicarExibicao, ordenarTarefas, filtrosAtivos, ativa, arquivada, listasDaConta, projetosDaConta,
  rotulosDaConta, corDoRotulo, salvarTarefa, arquivarTarefa, excluirTarefa, criarVisao, salvarVisao, acharLista, acharProjeto,
} from '../../lib/tarefas.js';
import {
  ComMenu, Opcoes, IconeEstado, PontoProjeto, opcoesEstado, opcoesPrioridade, opcoesProjeto,
  abrirTarefa, digitando,
} from './pecas.jsx';
import { FormatoLista } from './FormatoLista.jsx';
import { FormatoQuadro } from './FormatoQuadro.jsx';
import { FormatoLinhaTempo } from './FormatoLinhaTempo.jsx';
import { FormatoCalendario } from './FormatoCalendario.jsx';

/* ------------------------------------------------------------------ *
 *  Uma visão de tarefas: Minhas tarefas, uma lista, um projeto, uma
 *  visão salva ou as arquivadas. Quatro formatos (lista, quadro, linha
 *  do tempo, calendário), filtro e exibição. O que a pessoa escolhe fica
 *  guardado no navegador por visão; "Salvar visão" grava na conta.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');

const ICONE_FORMATO = { lista: 'lista', quadro: 'quadro', linha: 'linha-tempo', calendario: 'calendario' };

function lerGuardado(chave) {
  try { return JSON.parse(localStorage.getItem(`cf_tarefas_visao:${chave}`)) ?? null; } catch { return null; }
}
function guardar(chave, valor) {
  try { localStorage.setItem(`cf_tarefas_visao:${chave}`, JSON.stringify(valor)); } catch { /* sem armazenamento */ }
}

/**
 * chave: onde a escolha fica guardada; base: filtro fixo da tela (função);
 * novaPadrao: campos de uma tarefa criada aqui; visao: visão salva aberta.
 */
export function VisaoTarefas({ chave, titulo, subtitulo, cabecalho, base, novaPadrao = {}, modo = 'ativas', visao = null, embutida = false, estadosQuadro }) {
  const estado = useEstado();
  const pilha = useLoja(pilhaModais);
  const inicial = visao?.config ?? lerGuardado(chave) ?? {};
  const [exib, setExib] = useState({ ...EXIBICAO_PADRAO, ...inicial.exibicao });
  const [filtros, setFiltros] = useState({ ...FILTROS_VAZIOS, ...inicial.filtros });
  const [selecionadas, setSelecionadas] = useState(() => new Set());
  const [foco, setFoco] = useState(-1);

  // Trocou de visão (mesmo componente, outra chave): lê o que estava guardado nela.
  useEffect(() => {
    const salvo = visao?.config ?? lerGuardado(chave) ?? {};
    setExib({ ...EXIBICAO_PADRAO, ...salvo.exibicao });
    setFiltros({ ...FILTROS_VAZIOS, ...salvo.filtros });
    setSelecionadas(new Set());
    setFoco(-1);
  }, [chave, visao?.id]);  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!visao) guardar(chave, { exibicao: exib, filtros }); }, [chave, visao, exib, filtros]);

  const mudarExib = campos => setExib(e => ({ ...e, ...campos }));

  const doModo = modo === 'arquivadas' ? arquivada : ativa;
  const daTela = useMemo(
    () => estado.tarefas.filter(t => doModo(t) && (!base || base(t))),
    [estado.tarefas, doModo, base],
  );
  const filtradas = useMemo(() => filtrarTarefas(daTela, filtros), [daTela, filtros, estado.listasTarefas]);  // eslint-disable-line react-hooks/exhaustive-deps
  const visiveis = useMemo(() => ordenarTarefas(aplicarExibicao(filtradas, exib), exib.ordenar), [filtradas, exib]);

  /* Seleção e teclado (formato lista) */
  const alternarSelecao = id => setSelecionadas((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const limparSelecao = () => setSelecionadas(new Set());

  useEffect(() => {
    if (exib.formato !== 'lista') return undefined;
    const aoTeclar = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || digitando() || pilha.length || location.hash.includes('?t=')) return;
      const k = e.key.toLowerCase();
      if (k === 'j' || e.key === 'ArrowDown') { e.preventDefault(); setFoco(f => Math.min(f + 1, visiveis.length - 1)); }
      else if (k === 'k' || e.key === 'ArrowUp') { e.preventDefault(); setFoco(f => Math.max(f - 1, 0)); }
      else if (e.key === 'Enter' && visiveis[foco]) { e.preventDefault(); abrirTarefa(visiveis[foco].id); }
      else if (k === 'x' && visiveis[foco]) { e.preventDefault(); alternarSelecao(visiveis[foco].id); }
      else if (e.key === 'Escape' && selecionadas.size) limparSelecao();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [exib.formato, visiveis, foco, pilha.length, selecionadas.size]);

  /* Salvar visão */
  const config = { exibicao: exib, filtros };
  const mudouAVisao = visao && JSON.stringify(config) !== JSON.stringify({ exibicao: { ...EXIBICAO_PADRAO, ...visao.config.exibicao }, filtros: { ...FILTROS_VAZIOS, ...visao.config.filtros } });

  function salvarComoVisao() {
    abrirModal('salvar-visao', {
      aoSalvar: async (nome) => {
        const nova = await criarVisao(nome, { ...config, base: visao?.config?.base ?? chave });
        location.hash = `#/tarefas/visoes/${nova.id}`;
      },
    });
  }

  const novaTarefa = (extra = {}) => abrirModal('nova-tarefa', { padrao: { ...novaPadrao, ...extra } });

  const total = daTela.length;
  const nFiltros = filtrosAtivos(filtros);

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      {!embutida && (
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] text-texto sm:text-[30px]">{titulo}</h1>
            {subtitulo && <p className="mt-1 text-sm text-texto-2 max-sm:hidden">{subtitulo}</p>}
          </div>
          <div className="flex items-center gap-2">
            {cabecalho}
            {modo === 'ativas' && (
              <button type="button" className={cx(btn('marca'), 'rounded-xl max-sm:h-10 max-sm:px-3.5')} onClick={() => novaTarefa()} title="Nova tarefa (C)">
                <Icone nome="mais" /><span className="max-sm:hidden!">Nova tarefa</span><span className="sm:hidden!">Nova</span>
              </button>
            )}
          </div>
        </header>
      )}

      {/* Barra: formato, filtro, exibição, salvar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-borda bg-superficie-2 p-0.75" role="tablist" aria-label="Formato">
          {Object.entries(FORMATOS).map(([f, rotulo]) => (
            <button
              key={f} type="button" role="tab" aria-selected={exib.formato === f}
              onClick={() => mudarExib({ formato: f })}
              className={cx(
                'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors duration-150',
                exib.formato === f ? 'bg-superficie text-texto shadow-[0_1px_3px_rgb(13_30_61/0.1)]' : 'text-texto-2 hover:text-texto',
              )}
              title={rotulo}
            >
              <Icone nome={ICONE_FORMATO[f]} className="size-4" /><span className="max-md:hidden">{rotulo}</span>
            </button>
          ))}
        </div>

        <ComMenu largura={300} titulo="Filtrar" botao={({ ref, alternar, ...a }) => (
          <button ref={ref} type="button" onClick={alternar} {...a}
                  className={cx(btn(nFiltros ? 'contorno' : 'secundario', { tamanho: 'sm' }), 'h-9 rounded-lg')}>
            <Icone nome="filtro" />Filtro{nFiltros > 0 && <span className="rounded-full bg-marca-600 px-1.5 text-[10px] text-white">{nFiltros}</span>}
          </button>
        )}>
          {() => <PainelFiltro filtros={filtros} aoMudar={setFiltros} />}
        </ComMenu>

        <ComMenu largura={290} titulo="Exibição" botao={({ ref, alternar, ...a }) => (
          <button ref={ref} type="button" onClick={alternar} {...a} className={cx(btn('secundario', { tamanho: 'sm' }), 'h-9 rounded-lg')}>
            <Icone nome="ajustes" />Exibição
          </button>
        )}>
          {() => <PainelExibicao exib={exib} aoMudar={mudarExib} />}
        </ComMenu>

        <div className="ml-auto flex items-center gap-2 max-sm:order-last max-sm:w-full">
        <label className="relative max-sm:flex-1">
          <Icone nome="busca" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-texto-3" />
          <input
            type="search"
            className="h-9 w-full rounded-lg border border-borda bg-superficie pl-8.5 pr-3 text-sm placeholder:text-texto-3 focus:border-marca-600 focus:outline-none sm:w-52 sem-hover:text-[16px]"
            placeholder="Buscar título, código, rótulo…"
            value={filtros.busca}
            onChange={e => setFiltros(f => ({ ...f, busca: e.target.value }))}
          />
        </label>

        {visao ? (
          mudouAVisao && (
            <button type="button" className={cx(btn('contorno', { tamanho: 'sm' }), 'h-9 rounded-lg')}
                    onClick={() => salvarVisao(visao.id, { config: { ...config, base: visao.config.base } }).then(() => toast('Visão atualizada.')).catch(avisar)}>
              <Icone nome="check" />Salvar alterações
            </button>
          )
        ) : modo === 'ativas' && (
          <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'h-9 rounded-lg max-sm:px-2.5')} onClick={salvarComoVisao} title="Guardar estes filtros e esta exibição" aria-label="Salvar visão">
            <Icone nome="estrela" /><span className="max-sm:hidden!">Salvar visão</span>
          </button>
        )}
        </div>
      </div>

      {nFiltros > 0 && <ChipsDeFiltro filtros={filtros} aoMudar={setFiltros} />}

      {selecionadas.size > 0 && (
        <BarraSelecao ids={[...selecionadas]} aoLimpar={limparSelecao} modo={modo} />
      )}

      {total === 0 ? (
        <SemTarefas modo={modo} novaTarefa={novaTarefa} />
      ) : exib.formato === 'quadro' ? (
        <FormatoQuadro tarefas={visiveis} exib={exib} aoMudarExib={mudarExib} estados={estadosQuadro} novaTarefa={novaTarefa} />
      ) : exib.formato === 'linha' ? (
        <FormatoLinhaTempo tarefas={visiveis} exib={exib} aoMudarExib={mudarExib} />
      ) : exib.formato === 'calendario' ? (
        <FormatoCalendario tarefas={visiveis} exib={exib} aoMudarExib={mudarExib} novaTarefa={novaTarefa} />
      ) : (
        <FormatoLista
          tarefas={visiveis} exib={exib} selecionadas={selecionadas} aoSelecionar={alternarSelecao}
          foco={visiveis[foco]?.id} novaTarefa={novaTarefa} estados={estadosQuadro}
        />
      )}

      {total > 0 && visiveis.length === 0 && (
        <p className="rounded-2xl border border-dashed border-borda-forte px-4 py-8 text-center text-sm text-texto-2">
          Nenhuma tarefa com estes filtros.{' '}
          <button type="button" className="cursor-pointer font-semibold text-marca-700 hover:underline" onClick={() => { setFiltros({ ...FILTROS_VAZIOS }); mudarExib({ concluidas: true, subtarefas: true }); }}>
            Limpar filtros
          </button>
        </p>
      )}
    </div>
  );
}

function SemTarefas({ modo, novaTarefa }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-borda-forte bg-superficie px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-600"><Icone nome={modo === 'arquivadas' ? 'arquivo' : 'tarefas'} className="size-6" /></span>
      <div>
        <p className="text-lg font-bold text-texto">{modo === 'arquivadas' ? 'Nada arquivado' : 'Nenhuma tarefa aqui'}</p>
        <p className="mt-1 max-w-sm text-sm text-texto-2">
          {modo === 'arquivadas'
            ? 'Tarefas arquivadas saem das listas, mas continuam guardadas e contam no total da conta.'
            : 'Anote o que precisa ser feito. Cada tarefa ganha um código (como PES-1) para achar depois.'}
        </p>
      </div>
      {modo === 'ativas' && (
        <button type="button" className={cx(btn('marca'), 'rounded-xl')} onClick={() => novaTarefa()}>
          <Icone nome="mais" />Criar tarefa
        </button>
      )}
    </div>
  );
}

/* ---------- Filtro ---------- */

const SECOES_FILTRO = [
  ['estado', 'Estado'], ['prioridade', 'Prioridade'], ['prazo', 'Prazo'], ['rotulo', 'Rótulo'],
  ['projeto', 'Projeto'], ['lista', 'Lista'], ['contexto', 'Contexto'], ['origem', 'Origem'],
];

function opcoesDoFiltro(secao) {
  switch (secao) {
    case 'estado': return Object.keys(ESTADOS).map(e => ({ valor: e, rotulo: ESTADOS[e].rotulo, icone: <IconeEstado estado={e} /> }));
    case 'prioridade': return opcoesPrioridade();
    case 'prazo': return Object.entries(PRAZOS_FILTRO).map(([v, r]) => ({ valor: v, rotulo: r }));
    case 'rotulo': return rotulosDaConta().map(r => ({ valor: r, rotulo: r, icone: <span className="size-2.5 rounded-full" style={{ background: corDoRotulo(r) }} /> }));
    case 'projeto': return [{ valor: 'sem', rotulo: 'Sem projeto' }, ...projetosDaConta().map(p => ({ valor: p.id, rotulo: p.nome, icone: <PontoProjeto cor={p.cor} /> }))];
    case 'lista': return listasDaConta().map(l => ({ valor: l.id, rotulo: l.nome, dica: l.chave }));
    case 'contexto': return Object.entries(CONTEXTOS).map(([v, r]) => ({ valor: v, rotulo: r }));
    case 'origem': return Object.entries(ORIGENS).map(([v, r]) => ({ valor: v, rotulo: r }));
    default: return [];
  }
}

function PainelFiltro({ filtros, aoMudar }) {
  const [secao, setSecao] = useState(null);
  if (secao) {
    const alternar = v => aoMudar(f => ({ ...f, [secao]: f[secao].includes(v) ? f[secao].filter(x => x !== v) : [...f[secao], v] }));
    return (
      <div>
        <button type="button" onClick={() => setSecao(null)} className="mb-1 flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-texto-2 hover:bg-superficie-2">
          <Icone nome="chev-esq" className="size-3.5" />{SECOES_FILTRO.find(s => s[0] === secao)[1]}
        </button>
        <Opcoes multi opcoes={opcoesDoFiltro(secao)} valor={filtros[secao]} aoEscolher={alternar} />
      </div>
    );
  }
  return (
    <div className="flex flex-col">
      {SECOES_FILTRO.map(([s, rotulo]) => (
        <button key={s} type="button" onClick={() => setSecao(s)} className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm text-texto hover:bg-superficie-2">
          {rotulo}
          <span className="flex items-center gap-1.5 text-2xs text-texto-3">
            {filtros[s].length > 0 && <span className="rounded-full bg-marca-100 px-1.5 font-bold text-marca-700">{filtros[s].length}</span>}
            <Icone nome="chev-dir" className="size-3.5" />
          </span>
        </button>
      ))}
      {filtrosAtivos({ ...filtros, busca: '' }) > 0 && (
        <button type="button" onClick={() => aoMudar(f => ({ ...FILTROS_VAZIOS, busca: f.busca }))}
                className="mt-1 rounded-lg border-t border-borda/70 px-2.5 pt-2 pb-1 text-left text-xs font-semibold text-vermelho-600 hover:underline cursor-pointer">
          Limpar filtros
        </button>
      )}
    </div>
  );
}

function rotuloDoValor(secao, v) {
  switch (secao) {
    case 'estado': return ESTADOS[v]?.rotulo;
    case 'prioridade': return PRIORIDADES[v]?.rotulo;
    case 'prazo': return PRAZOS_FILTRO[v];
    case 'projeto': return v === 'sem' ? 'Sem projeto' : acharProjeto(v)?.nome ?? 'Projeto removido';
    case 'lista': return acharLista(v)?.nome ?? 'Lista removida';
    case 'contexto': return CONTEXTOS[v];
    case 'origem': return ORIGENS[v];
    default: return v;
  }
}

function ChipsDeFiltro({ filtros, aoMudar }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {SECOES_FILTRO.filter(([s]) => filtros[s].length).map(([s, rotulo]) => (
        <span key={s} className="inline-flex items-center gap-1 rounded-lg border border-marca-600/30 bg-marca-50 py-0.5 pr-1 pl-2.5 text-xs text-marca-800">
          <span className="font-semibold">{rotulo}:</span>
          <span className="max-w-60 truncate">{filtros[s].map(v => rotuloDoValor(s, v)).join(', ')}</span>
          <button type="button" className="grid size-5 cursor-pointer place-items-center rounded hover:bg-marca-100" aria-label={`Tirar filtro de ${rotulo}`}
                  onClick={() => aoMudar(f => ({ ...f, [s]: [] }))}>
            <Icone nome="fechar" className="size-3" />
          </button>
        </span>
      ))}
    </div>
  );
}

/* ---------- Exibição ---------- */

function Linha({ rotulo, children }) {
  return <div className="flex items-center justify-between gap-3 px-2.5 py-1.5 text-sm text-texto">{rotulo}{children}</div>;
}

const seletorPequeno = 'h-8 rounded-lg border border-borda bg-superficie px-2 text-xs font-semibold text-texto focus:border-marca-600 focus:outline-none';

function PainelExibicao({ exib, aoMudar }) {
  return (
    <div className="flex flex-col py-1">
      <Linha rotulo="Densidade">
        <div className="flex rounded-lg bg-superficie-2 p-0.5">
          {[['confortavel', 'Confortável'], ['compacta', 'Compacta']].map(([v, r]) => (
            <button key={v} type="button" onClick={() => aoMudar({ densidade: v })}
                    className={cx('h-7 cursor-pointer rounded-md px-2 text-xs font-semibold', exib.densidade === v ? 'bg-superficie text-texto shadow-xs' : 'text-texto-2')}>{r}</button>
          ))}
        </div>
      </Linha>
      {exib.formato === 'lista' && (
        <Linha rotulo="Agrupar por">
          <select className={seletorPequeno} value={exib.agrupar} onChange={e => aoMudar({ agrupar: e.target.value })}>
            {Object.entries(AGRUPAMENTOS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </Linha>
      )}
      <Linha rotulo="Ordenar por">
        <select className={seletorPequeno} value={exib.ordenar} onChange={e => aoMudar({ ordenar: e.target.value })}>
          {Object.entries(ORDENACOES).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
      </Linha>
      {exib.formato === 'linha' && (
        <Linha rotulo="Escala">
          <select className={seletorPequeno} value={exib.escala} onChange={e => aoMudar({ escala: e.target.value })}>
            <option value="semana">Semana</option><option value="mes">Mês</option><option value="trimestre">Trimestre</option>
          </select>
        </Linha>
      )}
      {exib.formato === 'calendario' && (
        <Linha rotulo="Calendário">
          <select className={seletorPequeno} value={exib.modoCalendario} onChange={e => aoMudar({ modoCalendario: e.target.value })}>
            <option value="mes">Mês</option><option value="semana">Semana</option>
          </select>
        </Linha>
      )}
      <Linha rotulo="Mostrar subtarefas"><Chave ligada={exib.subtarefas} aoMudar={v => aoMudar({ subtarefas: v })} rotulo="Mostrar subtarefas" /></Linha>
      <Linha rotulo="Mostrar concluídas"><Chave ligada={exib.concluidas} aoMudar={v => aoMudar({ concluidas: v })} rotulo="Mostrar concluídas" /></Linha>
      {exib.formato === 'quadro' && (
        <div className="mt-1 border-t border-borda/70 px-2.5 pt-2">
          <p className="mb-1 text-2xs font-bold uppercase tracking-wider text-texto-3">Colunas escondidas</p>
          {['triagem', 'backlog', 'em_revisao', 'cancelada', 'duplicada'].map(e => (
            <label key={e} className="flex cursor-pointer items-center gap-2 py-1 text-sm">
              <input type="checkbox" className="size-3.75 accent-[#0047ba]" checked={exib.colunasOcultas.includes(e)}
                     onChange={() => aoMudar({ colunasOcultas: exib.colunasOcultas.includes(e) ? exib.colunasOcultas.filter(x => x !== e) : [...exib.colunasOcultas, e] })} />
              <IconeEstado estado={e} />{ESTADOS[e].rotulo}
            </label>
          ))}
        </div>
      )}
      <button type="button" onClick={() => aoMudar({ ...EXIBICAO_PADRAO, formato: exib.formato })}
              className="mt-1.5 cursor-pointer border-t border-borda/70 px-2.5 pt-2 text-left text-xs font-semibold text-texto-2 hover:text-texto">
        Voltar ao padrão
      </button>
    </div>
  );
}

/* ---------- Ações em várias de uma vez ---------- */

function BarraSelecao({ ids, aoLimpar, modo }) {
  const emTodas = async (campos) => {
    try { await Promise.all(ids.map(id => salvarTarefa(id, campos))); } catch (falha) { avisar(falha); }
  };
  const botaoMenu = rotulo => ({ ref, alternar, ...a }) => (
    <button ref={ref} type="button" onClick={alternar} {...a} className={cx(btn('secundario', { tamanho: 'sm' }), 'rounded-lg')}>{rotulo}<Icone nome="chev-baixo" /></button>
  );
  return (
    <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-marca-600/25 bg-marca-50/95 px-3 py-2 shadow-card backdrop-blur">
      <span className="text-sm font-bold text-marca-800">{ids.length === 1 ? '1 selecionada' : `${ids.length} selecionadas`}</span>
      <ComMenu botao={botaoMenu('Estado')}>
        {fechar => <Opcoes opcoes={opcoesEstado(null)} valor={null} aoEscolher={(v) => { fechar(); emTodas({ estado: v }); }} />}
      </ComMenu>
      <ComMenu botao={botaoMenu('Prioridade')}>
        {fechar => <Opcoes opcoes={opcoesPrioridade()} valor={null} aoEscolher={(v) => { fechar(); emTodas({ prioridade: v }); }} />}
      </ComMenu>
      <ComMenu botao={botaoMenu('Projeto')}>
        {fechar => <Opcoes opcoes={opcoesProjeto()} valor={undefined} aoEscolher={(v) => { fechar(); emTodas({ projeto_id: v }); }} />}
      </ComMenu>
      <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'rounded-lg')}
              onClick={() => { Promise.all(ids.map(id => arquivarTarefa(id, modo !== 'arquivadas'))).catch(avisar); aoLimpar(); }}>
        <Icone nome="arquivo" />{modo === 'arquivadas' ? 'Desarquivar' : 'Arquivar'}
      </button>
      <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'rounded-lg text-vermelho-600')}
              onClick={() => { Promise.all(ids.map(excluirTarefa)).then(() => toast(`${ids.length === 1 ? 'Tarefa foi' : 'Tarefas foram'} para a lixeira.`)).catch(avisar); aoLimpar(); }}>
        <Icone nome="lixeira" />Lixeira
      </button>
      <button type="button" className={cx(iconeBtn('padrao', { tamanho: 'sm' }), 'ml-auto')} onClick={aoLimpar} aria-label="Limpar seleção" title="Limpar seleção (Esc)">
        <Icone nome="fechar" />
      </button>
    </div>
  );
}

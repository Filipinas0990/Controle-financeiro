import { estado } from './estado.js';
import { api } from './api.js';
import { hojeIso, deIso, isoLocal, diasEntre } from './datas.js';
import {
  ESTADOS, CONJUNTOS, PRIORIDADES, CONTEXTOS, ESTADOS_PROJETO, ESTADOS_INICIATIVA, TIPOS_RELACAO, REPETICOES,
  LIMITES_TAREFAS, DIAS_NA_LIXEIRA, estaFechada, sugerirChave, estadoNoConjunto,
} from '../../../backend/src/compartilhado/tarefas.js';

export {
  ESTADOS, CONJUNTOS, PRIORIDADES, CONTEXTOS, ESTADOS_PROJETO, ESTADOS_INICIATIVA, TIPOS_RELACAO, REPETICOES,
  LIMITES_TAREFAS, DIAS_NA_LIXEIRA, estaFechada, sugerirChave,
};

/* ------------------------------------------------------------------ *
 *  Tarefas: carga, seletores e as contas das visões
 *
 *  Tudo da conta vem de uma vez (listas, tarefas, projetos, marcos,
 *  iniciativas, relações e visões) e é filtrado em memória. Comentários
 *  e histórico são lidos ao abrir a tarefa (lib/tarefas.js).
 *  As funções de filtro, grupo e ordem são puras: recebem a lista e o
 *  contexto, para dar para testar sem tela.
 * ------------------------------------------------------------------ */

const ROTAS = {
  listas: '/listas-tarefas', tarefas: '/tarefas', projetos: '/projetos', marcos: '/marcos',
  iniciativas: '/iniciativas', relacoes: '/relacoes-tarefas', visoes: '/visoes-tarefas', colunas: '/colunas-tarefas',
};

export async function carregarTarefas() {
  const chaves = Object.keys(ROTAS);
  const valores = await Promise.all(chaves.map(k => api(ROTAS[k])));
  return Object.fromEntries(chaves.map((k, i) => [k, valores[i]]));
}

export function aplicarTarefas(d) {
  estado.listasTarefas = d.listas;
  estado.tarefas = d.tarefas;
  estado.projetos = d.projetos;
  estado.marcos = d.marcos;
  estado.iniciativas = d.iniciativas;
  estado.relacoesTarefas = d.relacoes;
  estado.visoesTarefas = d.visoes;
  estado.colunasTarefas = d.colunas;
  estado.tarefasCarregadas = true;
}

/* ---------- Seletores ---------- */

const porOrdem = (a, b) => (a.ordem - b.ordem)
  || String(a.criado_em ?? '').localeCompare(String(b.criado_em ?? ''))
  || String(a.id).localeCompare(String(b.id));

export const listasDaConta = () => [...estado.listasTarefas].sort(porOrdem);
export const projetosDaConta = () => [...estado.projetos].sort(porOrdem);
export const iniciativasDaConta = () => [...estado.iniciativas].sort(porOrdem);
export const visoesDaConta = () => [...estado.visoesTarefas].sort(porOrdem);
export const colunasDaConta = () => [...estado.colunasTarefas].sort(porOrdem);
export const marcosDe = projetoId => estado.marcos.filter(m => m.projeto_id === projetoId)
  .sort((a, b) => String(a.data ?? '9999').localeCompare(String(b.data ?? '9999')) || porOrdem(a, b));

export const acharLista = id => estado.listasTarefas.find(l => l.id === id) ?? null;
export const acharTarefa = id => estado.tarefas.find(t => t.id === id) ?? null;
export const acharProjeto = id => estado.projetos.find(p => p.id === id) ?? null;
export const acharMarco = id => estado.marcos.find(m => m.id === id) ?? null;
export const acharIniciativa = id => estado.iniciativas.find(i => i.id === id) ?? null;

/** "PES-12" */
export function codigo(tarefa, listas = estado.listasTarefas) {
  const lista = listas.find(l => l.id === tarefa.lista_id);
  return `${lista?.chave ?? '—'}-${tarefa.numero}`;
}

/** O estado, ou o equivalente que a lista tem (lista enxuta não tem backlog, revisão nem duplicada). */
export const estadoNoConjuntoDaLista = (estadoTarefa, listaId) => estadoNoConjunto(estadoTarefa, acharLista(listaId)?.estados ?? 'completo');

/** Estados que a lista oferece (sem lista: todos). */
export function estadosDaLista(listaId) {
  const lista = acharLista(listaId);
  return CONJUNTOS[lista?.estados ?? 'completo'].estados;
}

export const naLixeira = t => t.excluida_em != null;
export const arquivada = t => t.arquivada_em != null && t.excluida_em == null;
export const ativa = t => t.arquivada_em == null && t.excluida_em == null;

export const subtarefasDe = (id, tarefas = estado.tarefas) => tarefas.filter(t => t.pai_id === id && !naLixeira(t)).sort(porOrdem);

/** Quantas contam para o limite: tudo fora da lixeira (arquivadas contam). */
export const tarefasEmUso = (tarefas = estado.tarefas) => tarefas.filter(t => !naLixeira(t)).length;

/** Relações da tarefa, já do ponto de vista dela (bloqueia / é bloqueada por / duplica / é duplicada por / relacionada). */
export function relacoesDe(id, relacoes = estado.relacoesTarefas) {
  return relacoes.flatMap((r) => {
    if (r.origem_id === id) return [{ ...r, outra: r.destino_id, papel: r.tipo }];
    if (r.destino_id === id) {
      const papel = { bloqueia: 'bloqueada_por', duplica: 'duplicada_por', relacionada: 'relacionada' }[r.tipo];
      return [{ ...r, outra: r.origem_id, papel }];
    }
    return [];
  });
}

export const PAPEIS_RELACAO = {
  bloqueia: 'Bloqueia',
  bloqueada_por: 'É bloqueada por',
  duplica: 'Duplica',
  duplicada_por: 'É duplicada por',
  relacionada: 'Relacionada a',
};

/** Tarefa aberta que tem um bloqueio ainda aberto. */
export function estaBloqueada(id, tarefas = estado.tarefas, relacoes = estado.relacoesTarefas) {
  return relacoes.some(r => r.tipo === 'bloqueia' && r.destino_id === id
    && tarefas.some(t => t.id === r.origem_id && ativa(t) && !estaFechada(t.estado)));
}

/* ---------- Prazos ---------- */

/** 'atrasada' | 'hoje' | 'breve' (até 2 dias) | null. Fechada não tem pressa. */
export function statusPrazo(iso, estadoTarefa, hoje = hojeIso()) {
  if (!iso || estaFechada(estadoTarefa)) return null;
  const dif = diasEntre(hoje, iso);
  if (dif < 0) return 'atrasada';
  if (dif === 0) return 'hoje';
  return dif <= 2 ? 'breve' : null;
}

/** Domingo a sábado da semana de `iso`. */
export function semanaDe(iso) {
  const d = deIso(iso);
  const inicio = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  const fim = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 6);
  return [isoLocal(inicio), isoLocal(fim)];
}

export function grupoDePrazo(t, hoje = hojeIso()) {
  if (!t.prazo) return 'sem';
  if (t.prazo < hoje && !estaFechada(t.estado)) return 'atrasada';
  if (t.prazo === hoje) return 'hoje';
  const [, fim] = semanaDe(hoje);
  return t.prazo > hoje && t.prazo <= fim ? 'semana' : 'depois';
}

export const PRAZOS_FILTRO = { atrasada: 'Atrasadas', hoje: 'Hoje', semana: 'Esta semana', sem: 'Sem prazo' };
const PRAZOS_GRUPO = { atrasada: 'Atrasadas', hoje: 'Hoje', semana: 'Esta semana', depois: 'Mais adiante', sem: 'Sem prazo' };

export const ORIGENS = { app: 'Criada no app', assistente: 'Assistente', telegram: 'Telegram', quadros: 'Quadros antigos', repeticao: 'Repetição' };

/* ---------- Colunas do quadro ---------- */

/**
 * Colunas do quadro, só as dos estados que a lista usa (sem `estados`: todas).
 * Enquanto as da conta não chegam, uma por estado (sem id de verdade: `fixa`).
 */
export function colunasDoQuadro(estados = null, colunas = estado.colunasTarefas) {
  const daConta = colunas.length
    ? [...colunas].sort(porOrdem)
    : CONJUNTOS.completo.estados.map((e, i) => ({ id: `estado:${e}`, nome: ESTADOS[e].rotulo, estado: e, ordem: i, fixa: true }));
  return estados ? daConta.filter(c => estados.includes(c.estado)) : daConta;
}

/**
 * Em qual coluna a tarefa aparece: a dela (coluna_id), se for do mesmo estado;
 * senão a primeira do estado; sem nenhuma, a primeira aberta/fechada como ela.
 */
export function colunaDaTarefa(t, colunas) {
  const propria = t.coluna_id && colunas.find(c => c.id === t.coluna_id);
  if (propria && propria.estado === t.estado) return propria;
  return colunas.find(c => c.estado === t.estado)
    ?? colunas.find(c => estaFechada(c.estado) === estaFechada(t.estado))
    ?? colunas[0] ?? null;
}

/** Escondida na exibição? Exibições antigas guardam o estado: vale para a primeira coluna dele. */
export function colunaEscondida(col, ocultas, colunas) {
  if (ocultas.includes(col.id)) return true;
  return ocultas.includes(col.estado) && colunas.find(c => c.estado === col.estado)?.id === col.id;
}

export function alternarEscondida(col, ocultas, colunas) {
  if (!colunaEscondida(col, ocultas, colunas)) return [...ocultas, col.id];
  const primeira = colunas.find(c => c.estado === col.estado)?.id === col.id;
  return ocultas.filter(x => x !== col.id && !(primeira && x === col.estado));
}

/** Campos da tarefa que entra na coluna (coluna fixa não tem id para guardar). */
export const camposDaColuna = col => (col.fixa ? { estado: col.estado } : { estado: col.estado, coluna_id: col.id });

/* ---------- Exibição, filtros, grupos e ordem ---------- */

export const FORMATOS = { lista: 'Lista', quadro: 'Quadro', linha: 'Linha do tempo' };

/** Exibição com os padrões; um formato que saiu (o antigo calendário) volta para lista. */
export function exibicaoCompleta(salva = {}) {
  const exib = { ...EXIBICAO_PADRAO, ...salva };
  return FORMATOS[exib.formato] ? exib : { ...exib, formato: 'lista' };
}
export const AGRUPAMENTOS = { estado: 'Estado', lista: 'Lista', projeto: 'Projeto', prioridade: 'Prioridade', contexto: 'Contexto', prazo: 'Prazo', nenhum: 'Sem grupos' };
export const ORDENACOES = { prioridade: 'Prioridade', prazo: 'Prazo', novas: 'Mais novas', atualizadas: 'Mexidas por último', titulo: 'Título', manual: 'Manual' };

export const EXIBICAO_PADRAO = {
  formato: 'lista',
  densidade: 'confortavel',      // 'confortavel' | 'compacta'
  agrupar: 'estado',
  ordenar: 'prioridade',
  subtarefas: true,
  concluidas: true,
  escala: 'mes',                 // linha do tempo: 'semana' | 'mes' | 'trimestre'
  colunasOcultas: ['cancelada', 'duplicada'],
};

export const FILTROS_VAZIOS = { estado: [], prioridade: [], rotulo: [], projeto: [], lista: [], contexto: [], prazo: [], origem: [], busca: '' };

export const filtrosAtivos = f => Object.entries(f).reduce((n, [k, v]) => n + (k === 'busca' ? (v ? 1 : 0) : v.length ? 1 : 0), 0);

/** A tarefa entra no filtro de prazo `p`? (Esta semana = domingo a sábado, atrasadas da semana inclusive.) */
function casaPrazo(t, p, hoje) {
  if (p === 'sem') return !t.prazo;
  if (!t.prazo) return false;
  if (p === 'atrasada') return t.prazo < hoje && !estaFechada(t.estado);
  if (p === 'hoje') return t.prazo === hoje;
  const [inicio, fim] = semanaDe(hoje);
  return p === 'semana' && t.prazo >= inicio && t.prazo <= fim;
}

const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Aplica os filtros (cada grupo é "qualquer um destes"; grupos diferentes somam). */
export function filtrarTarefas(tarefas, filtros, { listas = estado.listasTarefas, hoje = hojeIso() } = {}) {
  const f = { ...FILTROS_VAZIOS, ...filtros };
  const busca = semAcento(f.busca).trim();
  const contextoDe = t => listas.find(l => l.id === t.lista_id)?.contexto ?? 'vida';
  return tarefas.filter((t) => {
    if (f.estado.length && !f.estado.includes(t.estado)) return false;
    if (f.prioridade.length && !f.prioridade.includes(t.prioridade)) return false;
    if (f.lista.length && !f.lista.includes(t.lista_id)) return false;
    if (f.projeto.length && !f.projeto.includes(t.projeto_id ?? 'sem')) return false;
    if (f.rotulo.length && !f.rotulo.some(r => t.rotulos.includes(r))) return false;
    if (f.contexto.length && !f.contexto.includes(contextoDe(t))) return false;
    if (f.origem.length && !f.origem.includes(t.origem)) return false;
    if (f.prazo.length && !f.prazo.some(p => casaPrazo(t, p, hoje))) return false;
    if (busca && !semAcento(`${codigo(t, listas)} ${t.titulo} ${t.descricao ?? ''} ${t.rotulos.join(' ')}`).includes(busca)) return false;
    return true;
  });
}

const pesoPrioridade = t => PRIORIDADES[t.prioridade]?.peso ?? 5;
const ordemPrazo = t => t.prazo ?? '9999-12-31';

const COMPARADORES = {
  prioridade: (a, b) => pesoPrioridade(a) - pesoPrioridade(b) || ordemPrazo(a).localeCompare(ordemPrazo(b)) || porOrdem(a, b),
  prazo: (a, b) => ordemPrazo(a).localeCompare(ordemPrazo(b)) || pesoPrioridade(a) - pesoPrioridade(b) || porOrdem(a, b),
  novas: (a, b) => String(b.criado_em).localeCompare(String(a.criado_em)) || porOrdem(a, b),
  atualizadas: (a, b) => String(b.atualizado_em).localeCompare(String(a.atualizado_em)) || porOrdem(a, b),
  titulo: (a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { sensitivity: 'base' }) || porOrdem(a, b),
  manual: porOrdem,
};

export const ordenarTarefas = (tarefas, por = 'prioridade') => [...tarefas].sort(COMPARADORES[por] ?? porOrdem);

/** Tira subtarefas e/ou concluídas conforme a exibição. */
export function aplicarExibicao(tarefas, exibicao) {
  return tarefas.filter(t => (exibicao.subtarefas || !t.pai_id) && (exibicao.concluidas || !estaFechada(t.estado)));
}

/**
 * Grupos na ordem certa: [{ chave, rotulo, tarefas }]. Só grupos com tarefas
 * (menos em 'estado' com `estados`, que mostra todos os pedidos).
 */
export function agruparTarefas(tarefas, por, { listas = estado.listasTarefas, projetos = estado.projetos, hoje = hojeIso(), estados = null } = {}) {
  const grupos = new Map();
  const juntar = (chave, rotulo, t) => {
    if (!grupos.has(chave)) grupos.set(chave, { chave, rotulo, tarefas: [] });
    if (t) grupos.get(chave).tarefas.push(t);
  };
  if (por === 'estado') {
    for (const e of estados ?? Object.keys(ESTADOS)) juntar(e, ESTADOS[e].rotulo);
    for (const t of tarefas) juntar(t.estado, ESTADOS[t.estado]?.rotulo ?? t.estado, t);
  } else if (por === 'prioridade') {
    for (const p of Object.keys(PRIORIDADES)) juntar(p, PRIORIDADES[p].rotulo);
    for (const t of tarefas) juntar(t.prioridade, PRIORIDADES[t.prioridade].rotulo, t);
  } else if (por === 'lista') {
    for (const l of [...listas].sort(porOrdem)) juntar(l.id, l.nome);
    for (const t of tarefas) juntar(t.lista_id, '—', t);
  } else if (por === 'projeto') {
    for (const p of [...projetos].sort(porOrdem)) juntar(p.id, p.nome);
    juntar('sem', 'Sem projeto');
    for (const t of tarefas) juntar(t.projeto_id ?? 'sem', 'Sem projeto', t);
  } else if (por === 'contexto') {
    for (const [c, r] of Object.entries(CONTEXTOS)) juntar(c, r);
    for (const t of tarefas) juntar(listas.find(l => l.id === t.lista_id)?.contexto ?? 'vida', '', t);
  } else if (por === 'prazo') {
    for (const [c, r] of Object.entries(PRAZOS_GRUPO)) juntar(c, r);
    for (const t of tarefas) juntar(grupoDePrazo(t, hoje), '', t);
  } else {
    juntar('todas', 'Todas', null);
    grupos.get('todas').tarefas.push(...tarefas);
  }
  return [...grupos.values()].filter(g => g.tarefas.length || (por === 'estado' && estados));
}

/** Campos que mudam quando a tarefa é solta noutro grupo (null = o grupo não se muda arrastando). */
export function camposDoGrupo(por, chave) {
  if (por === 'estado') return { estado: chave };
  if (por === 'prioridade') return { prioridade: chave };
  if (por === 'projeto') return { projeto_id: chave === 'sem' ? null : chave };
  if (por === 'lista') return { lista_id: chave };
  return null;
}

/** Progresso de um projeto: canceladas e duplicadas não contam. */
export function progressoDoProjeto(projetoId, tarefas = estado.tarefas) {
  const doProjeto = tarefas.filter(t => t.projeto_id === projetoId && !naLixeira(t) && !['cancelada', 'duplicada'].includes(t.estado));
  const feitas = doProjeto.filter(t => t.estado === 'feita').length;
  return { total: doProjeto.length, feitas, pct: doProjeto.length ? Math.round((feitas / doProjeto.length) * 100) : 0 };
}

/** Rótulos usados na conta, do mais usado para o menos. */
export function rotulosDaConta(tarefas = estado.tarefas) {
  const conta = new Map();
  for (const t of tarefas) if (!naLixeira(t)) for (const r of t.rotulos) conta.set(r, (conta.get(r) ?? 0) + 1);
  return [...conta.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([r]) => r);
}

/** Cor estável de um rótulo, pelo nome (as cores antigas das etiquetas mantêm a cor). */
const CORES_ROTULO = ['#0047ba', '#ec7a3c', '#0f9d74', '#7a5ce6', '#e0609a', '#0ea5e9', '#a8561c', '#e0a100', '#9f1239', '#64748b'];
const COR_DO_NOME = { azul: '#0047ba', laranja: '#ec7a3c', celeste: '#38bdf8', amarelo: '#e0a100', violeta: '#7a5ce6', vinho: '#9f1239', marrom: '#a8561c', rosa: '#e0609a' };
export function corDoRotulo(nome) {
  const k = semAcento(nome);
  if (COR_DO_NOME[k]) return COR_DO_NOME[k];
  let h = 0;
  for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CORES_ROTULO[h % CORES_ROTULO.length];
}

/** Abertas com prazo hoje (contagem da prontidão de Treinos). */
export const tarefasDeHoje = (hoje = hojeIso(), tarefas = estado.tarefas) =>
  tarefas.filter(t => ativa(t) && t.prazo === hoje && !estaFechada(t.estado));

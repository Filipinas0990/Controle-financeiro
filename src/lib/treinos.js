import { api } from './api.js';
import { estado } from './estado.js';
import { criarLoja } from './loja.js';
import { deIso, isoLocal, hojeIso, diasEntre } from './datas.js';
import { acharExercicio } from './exercicios.js';
import { PREFERENCIAS_TREINO_PADRAO, TIPOS_TREINO } from '../../api/src/compartilhado/treinos.js';

/* ------------------------------------------------------------------ *
 *  Treinos: dados da conta, contas da tela e o treino ao vivo
 *
 *  Os dados vêm da API (/api/v1/fichas, /treinos, /exercicios,
 *  /preferencias/treinos) numa loja própria, carregada quando a página
 *  abre. As contas (metas do dia, sequência, recordes) saem das sessões.
 *
 *  Só contam as séries concluídas e válidas (marcadas e com repetições).
 * ------------------------------------------------------------------ */

export { TIPOS_TREINO };

const VAZIO = { dono: null, situacao: 'vazio', erro: null, fichas: [], sessoes: [], exercicios: [], preferencias: PREFERENCIAS_TREINO_PADRAO };
export const treinos = criarLoja(VAZIO);

const dono = () => estado.usuario?.id ?? null;

export async function carregarTreinos({ forcar = false } = {}) {
  const atual = treinos.ler();
  if (!forcar && atual.dono === dono() && atual.situacao !== 'erro' && atual.situacao !== 'vazio') return;
  treinos.definir({ ...VAZIO, dono: dono(), situacao: 'carregando' });
  try {
    const [fichas, sessoes, exercicios, preferencias] = await Promise.all([
      api('/fichas'), api('/treinos'), api('/exercicios'), api('/preferencias/treinos'),
    ]);
    treinos.definir({ dono: dono(), situacao: 'pronto', erro: null, fichas, sessoes, exercicios, preferencias });
  } catch (erro) {
    treinos.definir({ ...VAZIO, dono: dono(), situacao: 'erro', erro });
  }
}

const trocar = (lista, item) => lista.map(x => (x.id === item.id ? item : x));
const ordenarSessoes = l => [...l].sort((a, b) => b.data.localeCompare(a.data) || String(b.criado_em).localeCompare(String(a.criado_em)));

export async function criarFicha(dados) {
  const ficha = await api('/fichas', { metodo: 'POST', corpo: dados });
  treinos.definir(s => ({ ...s, fichas: [...s.fichas, ficha] }));
  return ficha;
}
export async function salvarFicha(id, dados) {
  const ficha = await api(`/fichas/${id}`, { metodo: 'PATCH', corpo: dados });
  treinos.definir(s => ({ ...s, fichas: trocar(s.fichas, ficha) }));
  return ficha;
}
export async function apagarFicha(id) {
  await api(`/fichas/${id}`, { metodo: 'DELETE' });
  treinos.definir(s => ({ ...s, fichas: s.fichas.filter(f => f.id !== id), sessoes: s.sessoes.map(x => (x.ficha_id === id ? { ...x, ficha_id: null } : x)) }));
}

export async function criarExercicio(dados) {
  const exercicio = await api('/exercicios', { metodo: 'POST', corpo: dados });
  treinos.definir(s => ({ ...s, exercicios: [...s.exercicios, exercicio] }));
  return exercicio;
}
export async function salvarExercicio(id, dados) {
  const exercicio = await api(`/exercicios/${id}`, { metodo: 'PATCH', corpo: dados });
  treinos.definir(s => ({ ...s, exercicios: trocar(s.exercicios, exercicio) }));
  return exercicio;
}
export async function apagarExercicio(id) {
  await api(`/exercicios/${id}`, { metodo: 'DELETE' });
  treinos.definir(s => ({ ...s, exercicios: s.exercicios.filter(e => e.id !== id) }));
}

export async function registrarTreino(dados) {
  const sessao = await api('/treinos', { metodo: 'POST', corpo: dados });
  treinos.definir(s => ({ ...s, sessoes: ordenarSessoes([sessao, ...s.sessoes]) }));
  return sessao;
}
export async function apagarTreino(id) {
  await api(`/treinos/${id}`, { metodo: 'DELETE' });
  treinos.definir(s => ({ ...s, sessoes: s.sessoes.filter(x => x.id !== id) }));
}

export async function salvarPreferencias(dados) {
  const preferencias = await api('/preferencias/treinos', { metodo: 'PUT', corpo: dados });
  treinos.definir(s => ({ ...s, preferencias }));
  return preferencias;
}

/* ---------- Contas ---------- */

/** 1 = segunda … 7 = domingo (a semana do app começa na segunda). */
export const diaDaSemana = iso => ((deIso(iso).getDay() + 6) % 7) + 1;
export const NOMES_DIAS = ['', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const somarDias = (iso, n) => { const d = deIso(iso); d.setDate(d.getDate() + n); return isoLocal(d); };

/** Série que conta: marcada como feita e com repetições. */
export const serieValida = s => s.feita !== false && s.reps > 0;

/** Totais de um dia, para os anéis: minutos, séries feitas e km. */
export function totaisDoDia(sessoes, iso = hojeIso()) {
  const doDia = sessoes.filter(s => s.data === iso);
  return {
    min: doDia.reduce((t, s) => t + s.duracao_min, 0),
    series: doDia.reduce((t, s) => t + (s.series ?? []).filter(serieValida).length, 0),
    km: +doDia.reduce((t, s) => t + (s.distancia_km ?? 0), 0).toFixed(2),
  };
}

/** Segunda-feira da semana de `iso`. */
export const inicioDaSemana = (iso = hojeIso()) => somarDias(iso, 1 - diaDaSemana(iso));

export function resumoDaSemana(sessoes, hoje = hojeIso()) {
  const inicio = inicioDaSemana(hoje);
  const daSemana = sessoes.filter(s => s.data >= inicio && s.data <= hoje);
  return {
    treinos: daSemana.length,
    dias: new Set(daSemana.map(s => s.data)).size,
    min: daSemana.reduce((t, s) => t + s.duracao_min, 0),
    km: +daSemana.reduce((t, s) => t + (s.distancia_km ?? 0), 0).toFixed(1),
  };
}

/**
 * Sequência de treino: dias seguidos, até hoje, com treino ou descanso
 * planejado. Com fichas que têm dias marcados, dia sem treino que não era
 * dia de treino é descanso (não quebra); dia de treino que passou sem
 * treino quebra. Hoje ainda não conta como falta. Sem nenhum dia planejado,
 * vale só dia com treino. Nunca conta antes do primeiro treino.
 * → { dias, planejada }
 */
export function sequenciaDeTreino(sessoes, fichas, hoje = hojeIso()) {
  if (!sessoes.length) return { dias: 0, planejada: fichas.some(f => f.dias?.length) };
  const comTreino = new Set(sessoes.map(s => s.data));
  const planejados = new Set(fichas.flatMap(f => f.dias ?? []));
  const primeiro = sessoes.reduce((m, s) => (s.data < m ? s.data : m), sessoes[0].data);
  let dias = 0;
  for (let d = hoje; d >= primeiro && dias < 3660; d = somarDias(d, -1)) {
    if (comTreino.has(d)) { dias++; continue; }
    if (d === hoje) continue;                                    // hoje ainda dá tempo
    if (planejados.size && !planejados.has(diaDaSemana(d))) { dias++; continue; }   // descanso planejado
    break;
  }
  return { dias, planejada: planejados.size > 0 };
}

/** Séries feitas por grupo muscular (principal) nos últimos `dias` dias. → [{ grupo, series }] */
export function seriesPorGrupo(sessoes, proprios, hoje = hojeIso(), dias = 7) {
  const desde = somarDias(hoje, 1 - dias);
  const conta = new Map();
  for (const s of sessoes) {
    if (s.data < desde || s.data > hoje) continue;
    for (const serie of s.series ?? []) {
      if (!serieValida(serie)) continue;
      const grupo = serie.grupo ?? acharExercicio(serie.exercicio, proprios)?.grupo;
      if (grupo) conta.set(grupo, (conta.get(grupo) ?? 0) + 1);
    }
  }
  return [...conta].map(([grupo, series]) => ({ grupo, series })).sort((a, b) => b.series - a.series);
}

/** Exercícios que já têm séries feitas: [{ id, nome, vezes, ultima }] (mais recentes primeiro). */
export function exerciciosComHistorico(sessoes) {
  const mapa = new Map();
  for (const s of sessoes) {
    const vistos = new Set();
    for (const serie of s.series ?? []) {
      if (!serieValida(serie) || vistos.has(serie.exercicio)) continue;
      vistos.add(serie.exercicio);
      const atual = mapa.get(serie.exercicio) ?? { id: serie.exercicio, nome: serie.nome, vezes: 0, ultima: s.data };
      atual.vezes++;
      if (s.data > atual.ultima) atual.ultima = s.data;
      mapa.set(serie.exercicio, atual);
    }
  }
  return [...mapa.values()].sort((a, b) => b.ultima.localeCompare(a.ultima));
}

/** Uma linha por sessão (da mais antiga): maior carga, repetições nela e volume (carga × reps). */
export function historicoDoExercicio(sessoes, id) {
  const linhas = [];
  for (const s of sessoes) {
    const series = (s.series ?? []).filter(x => x.exercicio === id && serieValida(x));
    if (!series.length) continue;
    const maior = series.reduce((m, x) => ((x.carga ?? 0) > (m.carga ?? 0) || ((x.carga ?? 0) === (m.carga ?? 0) && x.reps > m.reps) ? x : m));
    linhas.push({
      data: s.data, series: series.length, carga: maior.carga ?? 0, reps: maior.reps,
      volume: Math.round(series.reduce((t, x) => t + (x.carga ?? 0) * x.reps, 0)),
    });
  }
  return linhas.sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Recorde de cada exercício (maior carga; empate: mais repetições), com a
 * data em que foi batido. `novo`: batido nos últimos 7 dias, superando um
 * treino anterior (a primeira vez não é recorde).
 */
export function recordes(sessoes, hoje = hojeIso()) {
  const lista = [];
  for (const { id, nome } of exerciciosComHistorico(sessoes)) {
    const hist = historicoDoExercicio(sessoes, id);
    let melhor = null;
    let antes = null;
    for (const h of hist) {
      if (!melhor || h.carga > melhor.carga || (h.carga === melhor.carga && h.reps > melhor.reps)) { antes = melhor; melhor = h; }
    }
    if (!melhor || !melhor.carga) continue;
    const novo = !!antes && diasEntre(melhor.data, hoje) < 7;
    lista.push({ id, nome, carga: melhor.carga, reps: melhor.reps, data: melhor.data, anterior: antes?.carga ?? null, novo });
  }
  return lista.sort((a, b) => b.data.localeCompare(a.data));
}

/** Ficha do dia (ou a próxima planejada nos próximos 7 dias). → { ficha, data } | null */
export function proximaFicha(fichas, sessoes, hoje = hojeIso()) {
  const feitasHoje = new Set(sessoes.filter(s => s.data === hoje && s.ficha_id).map(s => s.ficha_id));
  for (let i = 0; i < 7; i++) {
    const data = somarDias(hoje, i);
    const ficha = fichas.find(f => f.dias?.includes(diaDaSemana(data)) && !(i === 0 && feitasHoje.has(f.id)));
    if (ficha) return { ficha, data };
  }
  return null;
}

/** Últimas séries feitas de um exercício (para sugerir carga e reps no treino novo). */
export function ultimasSeries(sessoes, id) {
  for (const s of sessoes) {   // sessões já vêm da mais nova para a mais antiga
    const series = (s.series ?? []).filter(x => x.exercicio === id && serieValida(x));
    if (series.length) return series;
  }
  return [];
}

/** Texto curto de uma sessão: "6 exercícios · 18 séries" ou "5,2 km · esforço 7". */
export function resumoDaSessao(s) {
  if (s.tipo === 'forca') {
    const validas = (s.series ?? []).filter(serieValida);
    const exercicios = new Set(validas.map(x => x.exercicio)).size;
    return `${exercicios} ${exercicios === 1 ? 'exercício' : 'exercícios'} · ${validas.length} ${validas.length === 1 ? 'série' : 'séries'}`;
  }
  return [s.distancia_km ? `${String(s.distancia_km).replace('.', ',')} km` : null, s.esforco ? `esforço ${s.esforco}` : null]
    .filter(Boolean).join(' · ') || TIPOS_TREINO[s.tipo];
}

/* ------------------------------------------------------------------ *
 *  Treino ao vivo
 *
 *  Fica no aparelho (localStorage) até terminar: academia sem sinal ou
 *  aba fechada sem querer não perdem nada. Só vai para a API no fim.
 *  { fichaId, nome, inicio, exercicios: [{ chave, exercicio, nome, grupo,
 *    descanso_s, series: [{ carga, reps, feita }] }], descanso: { ate, total } | null }
 * ------------------------------------------------------------------ */

export const aoVivo = criarLoja(null);
const chaveLocal = () => `kelmor:treino-ao-vivo:${dono() ?? 'anonimo'}`;

function guardar(proximo) {
  aoVivo.definir(proximo);
  try {
    const valor = aoVivo.ler();
    if (valor) localStorage.setItem(chaveLocal(), JSON.stringify(valor));
    else localStorage.removeItem(chaveLocal());
  } catch { /* sem espaço ou modo privado: segue só na memória */ }
}

/** Ao abrir a página: retoma o treino que estava em andamento neste aparelho. */
export function retomarAoVivo() {
  if (aoVivo.ler()) return;
  try {
    const salvo = JSON.parse(localStorage.getItem(chaveLocal()) ?? 'null');
    if (salvo?.inicio && Array.isArray(salvo.exercicios)) aoVivo.definir(salvo);
  } catch { /* salvo estragado: ignora */ }
}

let contador = 0;
const novaChave = () => `${Date.now().toString(36)}-${(contador++).toString(36)}`;

/** Monta o exercício com as séries sugeridas: as do último treino dele, ou as da ficha. */
function montarExercicio({ exercicio, nome, grupo, series = 3, reps = '10', carga = null, descanso_s = null }, sessoes) {
  const anteriores = ultimasSeries(sessoes, exercicio);
  const repsFicha = Number(String(reps).match(/\d+/)?.[0] ?? 10);
  return {
    chave: novaChave(), exercicio, nome, grupo, descanso_s,
    series: Array.from({ length: series }, (_, i) => {
      const ant = anteriores[Math.min(i, anteriores.length - 1)];
      return { carga: ant?.carga ?? carga ?? null, reps: ant?.reps ?? repsFicha, feita: false };
    }),
  };
}

/** Começa um treino: de uma ficha, repetindo uma sessão, ou livre (sem nada). */
export function iniciarTreino({ ficha = null, repetir = null } = {}) {
  const { sessoes } = treinos.ler();
  let exercicios = [];
  if (ficha) exercicios = ficha.itens.map(item => montarExercicio(item, sessoes));
  else if (repetir) {
    const porExercicio = new Map();
    for (const s of (repetir.series ?? []).filter(serieValida)) {
      const atual = porExercicio.get(s.exercicio) ?? { exercicio: s.exercicio, nome: s.nome, grupo: s.grupo, series: 0, reps: String(s.reps) };
      atual.series++;
      porExercicio.set(s.exercicio, atual);
    }
    exercicios = [...porExercicio.values()].map(item => montarExercicio(item, sessoes));
  }
  guardar({
    fichaId: ficha?.id ?? repetir?.ficha_id ?? null,
    nome: ficha?.nome ?? repetir?.nome ?? 'Treino livre',
    inicio: Date.now(), exercicios, descanso: null,
  });
}

const mudarExercicio = (chave, fn) => guardar(t => t && ({ ...t, exercicios: t.exercicios.map(e => (e.chave === chave ? fn(e) : e)) }));

export function adicionarExercicioAoVivo(exercicio) {
  const { sessoes } = treinos.ler();
  guardar(t => t && ({ ...t, exercicios: [...t.exercicios, montarExercicio({ exercicio: exercicio.id, nome: exercicio.nome, grupo: exercicio.grupo }, sessoes)] }));
}
export const removerExercicioAoVivo = chave => guardar(t => t && ({ ...t, exercicios: t.exercicios.filter(e => e.chave !== chave) }));

export function alterarSerie(chave, i, campos) {
  mudarExercicio(chave, e => ({ ...e, series: e.series.map((s, j) => (j === i ? { ...s, ...campos } : s)) }));
}
export function adicionarSerie(chave) {
  mudarExercicio(chave, e => ({ ...e, series: [...e.series, { ...(e.series.at(-1) ?? { carga: null, reps: 10 }), feita: false }] }));
}
export function removerSerie(chave, i) {
  mudarExercicio(chave, e => ({ ...e, series: e.series.filter((_, j) => j !== i) }));
}

/** Marca (ou desmarca) a série; ao marcar, começa o descanso. */
export function marcarSerie(chave, i) {
  const t = aoVivo.ler();
  const ex = t?.exercicios.find(e => e.chave === chave);
  if (!ex) return;
  const feita = !ex.series[i].feita;
  alterarSerie(chave, i, { feita });
  const total = ex.descanso_s ?? treinos.ler().preferencias.descanso_s;
  guardar(atual => atual && ({ ...atual, descanso: feita ? { ate: Date.now() + total * 1000, total } : null }));
}
export const mudarDescanso = segundos => guardar(t => t && ({ ...t, descanso: t.descanso ? { ...t.descanso, ate: Math.max(Date.now(), t.descanso.ate + segundos * 1000) } : null }));
export const pularDescanso = () => guardar(t => t && ({ ...t, descanso: null }));

/** Grava na API (só séries feitas) e limpa o aparelho. */
export async function terminarTreino() {
  const t = aoVivo.ler();
  if (!t) return null;
  const series = t.exercicios.flatMap(e => e.series
    .filter(s => s.feita && s.reps > 0)
    .map(s => ({ exercicio: e.exercicio, nome: e.nome, ...(e.grupo && { grupo: e.grupo }), carga: s.carga ?? null, reps: Math.round(s.reps), feita: true })));
  if (!series.length) throw new Error('Marque pelo menos uma série feita para salvar o treino.');
  const sessao = await registrarTreino({
    tipo: 'forca', nome: t.nome, data: isoLocal(new Date(t.inicio)),
    duracao_min: Math.min(1440, Math.max(1, Math.round((Date.now() - t.inicio) / 60000))),
    // A ficha pode ter sido apagada durante o treino: aí ele é salvo sem a ligação.
    ...(t.fichaId && treinos.ler().fichas.some(f => f.id === t.fichaId) && { ficha_id: t.fichaId }), series,
  });
  guardar(null);
  return sessao;
}
export const descartarTreino = () => guardar(null);

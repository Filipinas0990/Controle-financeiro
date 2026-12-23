import { api } from './api.js';
import { estado } from './estado.js';
import { criarLoja } from './loja.js';
import { deIso, isoLocal, hojeIso, diasEntre } from './datas.js';
import { acharExercicio, medicaoDe } from './exercicios.js';
import { PREFERENCIAS_TREINO_PADRAO, TIPOS_TREINO, TIPOS_SERIE } from '../../../backend/src/compartilhado/treinos.js';

/* ------------------------------------------------------------------ *
 *  Treinos: dados da conta, contas da tela e o treino ao vivo
 *
 *  Os dados vêm da API (/api/v1/fichas, /treinos, /exercicios,
 *  /treinos-planejados, /programas, /checkins-treino,
 *  /preferencias/treinos) numa loja própria, carregada quando a página
 *  abre. As contas (anéis, sequência, prontidão, recordes, conquistas)
 *  saem desses dados, aqui no app.
 *
 *  Só contam as séries válidas: feitas, com repetições, tempo ou
 *  distância, e que não são de aquecimento.
 * ------------------------------------------------------------------ */

export { TIPOS_TREINO, TIPOS_SERIE };

const VAZIO = {
  dono: null, situacao: 'vazio', erro: null, modoOffline: false, sincronizando: false,
  fichas: [], sessoes: [], exercicios: [], planejados: [], programas: [], checkins: [],
  preferencias: PREFERENCIAS_TREINO_PADRAO,
};
export const treinos = criarLoja(VAZIO);

const dono = () => estado.usuario?.id ?? null;

/* ---------- Cache e fila offline (localStorage no aparelho) ---------- */

const chaveCache = uid => `kelmor:treinos-cache:${uid ?? 'anonimo'}`;
const chaveFila = uid => `kelmor:treinos-fila:${uid ?? 'anonimo'}`;
const estaSemRede = () => typeof navigator !== 'undefined' && navigator.onLine === false;
const ehSemConexao = erro => erro?.codigo === 'sem_conexao';

function lerJson(chave, padrao) {
  if (typeof localStorage === 'undefined') return padrao;
  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? JSON.parse(bruto) : padrao;
  } catch {
    return padrao;
  }
}

function gravarJson(chave, valor) {
  if (typeof localStorage === 'undefined') return;
  try {
    if (valor == null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, JSON.stringify(valor));
  } catch { /* sem espaço ou modo privado */ }
}

const lerFila = uid => {
  const f = lerJson(chaveFila(uid), []);
  return Array.isArray(f) ? f : [];
};
const salvarFila = (uid, fila) => gravarJson(chaveFila(uid), fila.length ? fila : null);

function salvarCache(uid, d) {
  if (!uid) return;
  gravarJson(chaveCache(uid), {
    fichas: (d.fichas ?? []).filter(x => !x._pendente),
    sessoes: (d.sessoes ?? []).filter(x => !x._pendente),
    exercicios: d.exercicios ?? [],
    planejados: d.planejados ?? [],
    programas: d.programas ?? [],
    checkins: d.checkins ?? [],
    preferencias: d.preferencias ?? PREFERENCIAS_TREINO_PADRAO,
  });
}

function atualizarCacheLocal() {
  const s = treinos.ler();
  if (s.situacao === 'pronto' && s.dono) salvarCache(s.dono, s);
}

const ordenarSessoes = l => [...l].sort((a, b) => b.data.localeCompare(a.data) || String(b.criado_em).localeCompare(String(a.criado_em)));
const ordenarPlanejados = l => [...l].sort((a, b) => (a.data ?? '').localeCompare(b.data ?? '') || String(a.criado_em).localeCompare(String(b.criado_em)));

function mesclarFila(base, fila) {
  const sessoesPendentes = fila
    .filter(item => item.tipo === 'treino')
    .map(item => ({ id: item.id, ...item.dados, criado_em: item.criadoEm, _pendente: true }));
  const fichasPendentes = fila
    .filter(item => item.tipo === 'ficha')
    .map(item => ({ id: item.id, ...item.dados, _pendente: true }));
  return {
    fichas: [...(base.fichas ?? []), ...fichasPendentes],
    sessoes: ordenarSessoes([...sessoesPendentes, ...(base.sessoes ?? [])]),
    exercicios: base.exercicios ?? [],
    planejados: base.planejados ?? [],
    programas: base.programas ?? [],
    checkins: base.checkins ?? [],
    preferencias: { ...PREFERENCIAS_TREINO_PADRAO, ...(base.preferencias ?? {}) },
  };
}

const novoIdOffline = () => `offline-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
export const ehOfflineId = id => String(id ?? '').startsWith('offline-');
export const contarPendentes = (s = treinos.ler()) =>
  (s.sessoes ?? []).filter(x => x._pendente).length + (s.fichas ?? []).filter(x => x._pendente).length;

function hidratarDoCache(uid, { modoOffline = true } = {}) {
  const cache = lerJson(chaveCache(uid), null) ?? {};
  const fila = lerFila(uid);
  const mesclado = mesclarFila(cache, fila);
  treinos.definir({
    ...VAZIO, dono: uid, situacao: 'pronto', erro: null, modoOffline, ...mesclado,
  });
}

export async function carregarTreinos({ forcar = false } = {}) {
  const uid = dono();
  const atual = treinos.ler();
  if (!forcar && atual.dono === uid && atual.situacao !== 'erro' && atual.situacao !== 'vazio') return;
  if (estaSemRede()) {
    hidratarDoCache(uid, { modoOffline: true });
    return;
  }
  treinos.definir({ ...VAZIO, dono: uid, situacao: 'carregando' });
  try {
    const [fichas, sessoes, exercicios, planejados, programas, checkins, preferencias] = await Promise.all([
      api('/fichas'), api('/treinos?desde=2000-01-01'), api('/exercicios'), api('/treinos-planejados'),
      api('/programas'), api('/checkins-treino'), api('/preferencias/treinos'),
    ]);
    const servidor = { fichas, sessoes, exercicios, planejados, programas, checkins, preferencias };
    salvarCache(uid, servidor);
    const fila = lerFila(uid);
    treinos.definir({ ...VAZIO, dono: uid, situacao: 'pronto', erro: null, modoOffline: false, ...mesclarFila(servidor, fila) });
    if (fila.length) sincronizarPendentes().catch(() => {});
  } catch (erro) {
    if (ehSemConexao(erro)) {
      hidratarDoCache(uid, { modoOffline: true });
      return;
    }
    treinos.definir({ ...VAZIO, dono: uid, situacao: 'erro', erro });
  }
}

let sincronizacaoEmCurso = null;

/** Envia para a API os treinos e fichas salvos offline enquanto estava sem sinal. */
export function sincronizarPendentes() {
  if (sincronizacaoEmCurso) return sincronizacaoEmCurso;
  const uid = dono();
  if (!uid || estaSemRede()) return Promise.resolve({ enviados: 0, restantes: uid ? lerFila(uid).length : 0 });

  const fila = lerFila(uid);
  if (!fila.length) return Promise.resolve({ enviados: 0, restantes: 0 });

  sincronizacaoEmCurso = (async () => {
    treinos.definir(s => ({ ...s, sincronizando: true }));
    let enviados = 0;
    const restantes = [];
    let parouSemRede = false;

    for (const item of fila) {
      if (parouSemRede) {
        restantes.push(item);
        continue;
      }
      try {
        if (item.tipo === 'treino') {
          const salvo = await api('/treinos', { metodo: 'POST', corpo: item.dados });
          treinos.definir(s => ({
            ...s,
            sessoes: ordenarSessoes([salvo, ...s.sessoes.filter(x => x.id !== item.id && x.id !== salvo.id)]),
          }));
        } else if (item.tipo === 'ficha') {
          const salva = await api('/fichas', { metodo: 'POST', corpo: item.dados });
          treinos.definir(s => ({
            ...s,
            fichas: [...s.fichas.filter(x => x.id !== item.id && x.id !== salva.id), salva],
          }));
        }
        enviados += 1;
      } catch (erro) {
        restantes.push(item);
        if (ehSemConexao(erro) || erro?.status === 401) parouSemRede = true;
      }
    }

    salvarFila(uid, restantes);
    treinos.definir(s => ({ ...s, sincronizando: false, modoOffline: parouSemRede && estaSemRede() }));
    atualizarCacheLocal();
    return { enviados, restantes: restantes.length };
  })().finally(() => { sincronizacaoEmCurso = null; });

  return sincronizacaoEmCurso;
}

const trocar = (lista, item) => lista.map(x => (x.id === item.id ? item : x));

/* ---------- Fichas e exercícios próprios ---------- */

function enfileirarFicha(dados) {
  const uid = dono();
  const id = novoIdOffline();
  const criadoEm = new Date().toISOString();
  const fila = [...lerFila(uid), { id, tipo: 'ficha', dados, criadoEm }];
  salvarFila(uid, fila);
  const pendente = { id, ...dados, _pendente: true };
  treinos.definir(s => ({ ...s, modoOffline: true, fichas: [...s.fichas, pendente] }));
  return pendente;
}

export async function criarFicha(dados) {
  if (estaSemRede()) return enfileirarFicha(dados);
  try {
    const ficha = await api('/fichas', { metodo: 'POST', corpo: dados });
    treinos.definir(s => ({ ...s, fichas: [...s.fichas, ficha] }));
    atualizarCacheLocal();
    return ficha;
  } catch (erro) {
    if (ehSemConexao(erro)) return enfileirarFicha(dados);
    throw erro;
  }
}
export async function salvarFicha(id, dados) {
  const ficha = await api(`/fichas/${id}`, { metodo: 'PATCH', corpo: dados });
  treinos.definir(s => ({ ...s, fichas: trocar(s.fichas, ficha) }));
  atualizarCacheLocal();
  return ficha;
}
export async function apagarFicha(id) {
  if (ehOfflineId(id)) {
    const uid = dono();
    salvarFila(uid, lerFila(uid).filter(x => x.id !== id));
    treinos.definir(s => ({ ...s, fichas: s.fichas.filter(f => f.id !== id) }));
    return;
  }
  await api(`/fichas/${id}`, { metodo: 'DELETE' });
  const solta = x => (x.ficha_id === id ? { ...x, ficha_id: null } : x);
  treinos.definir(s => ({ ...s, fichas: s.fichas.filter(f => f.id !== id), sessoes: s.sessoes.map(solta), planejados: s.planejados.map(solta) }));
  atualizarCacheLocal();
}

export async function criarExercicio(dados) {
  const exercicio = await api('/exercicios', { metodo: 'POST', corpo: dados });
  treinos.definir(s => ({ ...s, exercicios: [...s.exercicios, exercicio] }));
  atualizarCacheLocal();
  return exercicio;
}
export async function salvarExercicio(id, dados) {
  const exercicio = await api(`/exercicios/${id}`, { metodo: 'PATCH', corpo: dados });
  treinos.definir(s => ({ ...s, exercicios: trocar(s.exercicios, exercicio) }));
  atualizarCacheLocal();
  return exercicio;
}
export async function apagarExercicio(id) {
  await api(`/exercicios/${id}`, { metodo: 'DELETE' });
  treinos.definir(s => ({ ...s, exercicios: s.exercicios.filter(e => e.id !== id) }));
  atualizarCacheLocal();
}

/* ---------- Sessões ---------- */

function enfileirarTreino(dados) {
  const uid = dono();
  const id = novoIdOffline();
  const criadoEm = new Date().toISOString();
  const fila = [...lerFila(uid), { id, tipo: 'treino', dados, criadoEm }];
  salvarFila(uid, fila);
  const pendente = { id, ...dados, criado_em: criadoEm, _pendente: true };
  treinos.definir(s => ({ ...s, modoOffline: true, sessoes: ordenarSessoes([pendente, ...s.sessoes]) }));
  return pendente;
}

export async function registrarTreino(dados) {
  if (estaSemRede()) return enfileirarTreino(dados);
  try {
    const sessao = await api('/treinos', { metodo: 'POST', corpo: dados });
    treinos.definir(s => ({ ...s, sessoes: ordenarSessoes([sessao, ...s.sessoes]) }));
    atualizarCacheLocal();
    return sessao;
  } catch (erro) {
    if (ehSemConexao(erro)) return enfileirarTreino(dados);
    throw erro;
  }
}
export async function salvarTreino(id, dados) {
  const sessao = await api(`/treinos/${id}`, { metodo: 'PATCH', corpo: dados });
  treinos.definir(s => ({ ...s, sessoes: ordenarSessoes(trocar(s.sessoes, sessao)) }));
  atualizarCacheLocal();
  return sessao;
}
export async function apagarTreino(id) {
  if (ehOfflineId(id)) {
    const uid = dono();
    salvarFila(uid, lerFila(uid).filter(x => x.id !== id));
    treinos.definir(s => ({ ...s, sessoes: s.sessoes.filter(x => x.id !== id) }));
    return;
  }
  await api(`/treinos/${id}`, { metodo: 'DELETE' });
  treinos.definir(s => ({ ...s, sessoes: s.sessoes.filter(x => x.id !== id) }));
  atualizarCacheLocal();
}

/* ---------- Plano ---------- */

export async function planejar(dados) {
  const item = await api('/treinos-planejados', { metodo: 'POST', corpo: dados });
  treinos.definir(s => ({ ...s, planejados: ordenarPlanejados([...s.planejados, item]) }));
  return item;
}
export async function salvarPlanejado(id, dados) {
  // Muda na tela antes da resposta (arrastar no calendário fica instantâneo); volta se a API recusar.
  const antes = treinos.ler().planejados;
  treinos.definir(s => ({ ...s, planejados: ordenarPlanejados(s.planejados.map(p => (p.id === id ? { ...p, ...dados } : p))) }));
  try {
    const item = await api(`/treinos-planejados/${id}`, { metodo: 'PATCH', corpo: dados });
    treinos.definir(s => ({ ...s, planejados: ordenarPlanejados(trocar(s.planejados, item)) }));
    return item;
  } catch (falha) {
    treinos.definir(s => ({ ...s, planejados: antes }));
    throw falha;
  }
}
export async function apagarPlanejado(id) {
  await api(`/treinos-planejados/${id}`, { metodo: 'DELETE' });
  treinos.definir(s => ({ ...s, planejados: s.planejados.filter(p => p.id !== id) }));
}

export async function criarPrograma(programa, sessoes) {
  const r = await api('/programas', { metodo: 'POST', corpo: { ...programa, sessoes } });
  treinos.definir(s => ({ ...s, programas: [r.programa, ...s.programas], planejados: ordenarPlanejados([...s.planejados, ...r.sessoes]) }));
  return r.programa;
}
export async function apagarPrograma(id) {
  await api(`/programas/${id}`, { metodo: 'DELETE' });
  treinos.definir(s => ({ ...s, programas: s.programas.filter(p => p.id !== id), planejados: s.planejados.filter(p => p.programa_id !== id) }));
}

/* ---------- Check-in e preferências ---------- */

export async function salvarCheckin(data, respostas, { autorizo = false } = {}) {
  const c = await api(`/checkins-treino/${data}`, { metodo: 'PUT', corpo: { ...respostas, ...(autorizo && { autorizo: true }) } });
  treinos.definir(s => ({
    ...s,
    checkins: [c, ...s.checkins.filter(x => x.data !== c.data)].sort((a, b) => b.data.localeCompare(a.data)),
    preferencias: s.preferencias.saude_autorizada_em ? s.preferencias : { ...s.preferencias, saude_autorizada_em: new Date().toISOString() },
  }));
  return c;
}
export async function apagarCheckins() {
  await api('/checkins-treino', { metodo: 'DELETE' });
  treinos.definir(s => ({ ...s, checkins: [], preferencias: { ...s.preferencias, saude_autorizada_em: null } }));
}

/** Grava só os campos que mudaram (metas, perfil, ajustes do treino ao vivo…). */
export async function salvarPreferencias(campos) {
  const preferencias = await api('/preferencias/treinos', { metodo: 'PATCH', corpo: campos });
  treinos.definir(s => ({ ...s, preferencias }));
  atualizarCacheLocal();
  return preferencias;
}

export function alternarFavorito(id) {
  const { favoritos } = treinos.ler().preferencias;
  const proximos = favoritos.includes(id) ? favoritos.filter(x => x !== id) : [...favoritos, id];
  return salvarPreferencias({ favoritos: proximos });
}

/** Apaga sessões, fichas, exercícios, plano, check-ins e ajustes de Treinos. */
export async function excluirTudoDeTreinos() {
  const uid = dono();
  await api('/modulos/treinos?confirmar=excluir-tudo', { metodo: 'DELETE' });
  descartarTreino();
  gravarJson(chaveCache(uid), null);
  gravarJson(chaveFila(uid), null);
  treinos.definir({ ...VAZIO, dono: uid, situacao: 'pronto' });
}

/* ---------- Contas ---------- */

/** 1 = segunda … 7 = domingo (a semana do app começa na segunda). */
export const diaDaSemana = iso => ((deIso(iso).getDay() + 6) % 7) + 1;
export const NOMES_DIAS = ['', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const somarDias = (iso, n) => { const d = deIso(iso); d.setDate(d.getDate() + n); return isoLocal(d); };

/** Série que conta: feita, não é aquecimento e tem repetições, tempo ou distância. */
export const serieValida = s => s.feita !== false && s.tipo !== 'aquecimento'
  && ((s.reps ?? 0) > 0 || (s.tempo_s ?? 0) > 0 || (s.distancia_m ?? 0) > 0);

const validas = s => (s.series ?? []).filter(serieValida);

/** Volume da sessão: soma de carga × repetições (kg). */
export const volumeDaSessao = s => Math.round(validas(s).reduce((t, x) => t + (x.carga ?? 0) * (x.reps ?? 0), 0));

/** Totais de um dia, para os anéis: minutos, séries feitas e km. */
export function totaisDoDia(sessoes, iso = hojeIso()) {
  const doDia = sessoes.filter(s => s.data === iso);
  return {
    min: doDia.reduce((t, s) => t + s.duracao_min, 0),
    series: doDia.reduce((t, s) => t + validas(s).length, 0),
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

/** Os últimos `dias` dias até hoje: treinos, minutos e séries válidas. */
export function resumoUltimosDias(sessoes, hoje = hojeIso(), dias = 7) {
  const desde = somarDias(hoje, 1 - dias);
  const lista = sessoes.filter(s => s.data >= desde && s.data <= hoje);
  return {
    desde, ate: hoje,
    treinos: lista.length,
    min: lista.reduce((t, s) => t + s.duracao_min, 0),
    series: lista.reduce((t, s) => t + validas(s).length, 0),
  };
}

/**
 * O que cada dia era no plano: 'treino', 'descanso' ou null (sem plano).
 * O calendário manda; sem nada nele naquele dia, valem os dias das fichas.
 */
function leitorDoPlano(fichas, planejados) {
  const doCalendario = new Map();
  for (const p of planejados) {
    if (!p.data) continue;
    const atual = doCalendario.get(p.data);
    if (p.tipo === 'descanso') { if (!atual) doCalendario.set(p.data, 'descanso'); } else doCalendario.set(p.data, 'treino');
  }
  const semanais = new Set(fichas.flatMap(f => f.dias ?? []));
  return {
    temPlano: semanais.size > 0 || doCalendario.size > 0,
    dia(iso) {
      if (doCalendario.has(iso)) return doCalendario.get(iso);
      if (!semanais.size) return null;
      return semanais.has(diaDaSemana(iso)) ? 'treino' : 'descanso';
    },
  };
}

/**
 * Sequência de treino: dias seguidos com treino, descanso planejado ou
 * congelamento. Hoje ainda não conta como falta. Um congelamento por mês
 * cobre sozinho o primeiro dia perdido daquele mês. Nunca começa num
 * descanso nem antes do primeiro treino.
 * → { dias, recorde, planejada, congelamentoLivre, alcancou: { 7: iso, … } }
 */
export function sequenciaDeTreino(sessoes, fichas, hoje = hojeIso(), planejados = []) {
  const plano = leitorDoPlano(fichas, planejados);
  const mesDoHoje = hoje.slice(0, 7);
  if (!sessoes.length) return { dias: 0, recorde: 0, planejada: plano.temPlano, congelamentoLivre: true, alcancou: {} };

  const comTreino = new Set(sessoes.map(s => s.data));
  const primeiro = sessoes.reduce((m, s) => (s.data < m ? s.data : m), sessoes[0].data);
  const congelados = new Set();   // meses que já usaram o congelamento
  const alcancou = {};
  let atual = 0;
  let recorde = 0;
  for (let d = primeiro; d <= hoje; d = somarDias(d, 1)) {
    if (comTreino.has(d)) atual++;
    else if (d === hoje) { /* hoje ainda dá tempo */ } else if (atual > 0 && plano.dia(d) === 'descanso') atual++;
    else if (atual > 0 && !congelados.has(d.slice(0, 7))) { congelados.add(d.slice(0, 7)); atual++; } else atual = 0;
    recorde = Math.max(recorde, atual);
    for (const marco of [7, 30, 100]) if (atual >= marco && !alcancou[marco]) alcancou[marco] = d;
  }
  return { dias: atual, recorde, planejada: plano.temPlano, congelamentoLivre: !congelados.has(mesDoHoje), alcancou };
}

/** Os últimos 7 dias (do mais antigo até hoje): treinou ou não. */
export function ultimaSemana(sessoes, hoje = hojeIso()) {
  const comTreino = new Set(sessoes.map(s => s.data));
  return Array.from({ length: 7 }, (_, i) => {
    const data = somarDias(hoje, i - 6);
    return { data, dia: diaDaSemana(data), treinou: comTreino.has(data), hoje: data === hoje };
  });
}

/** Séries feitas por grupo muscular (principal) nos últimos `dias` dias. → [{ grupo, series }] */
export function seriesPorGrupo(sessoes, proprios, hoje = hojeIso(), dias = 7) {
  const desde = somarDias(hoje, 1 - dias);
  const conta = new Map();
  for (const s of sessoes) {
    if (s.data < desde || s.data > hoje) continue;
    for (const serie of validas(s)) {
      const grupo = serie.grupo ?? acharExercicio(serie.exercicio, proprios)?.grupo;
      if (grupo) conta.set(grupo, (conta.get(grupo) ?? 0) + 1);
    }
  }
  return [...conta].map(([grupo, series]) => ({ grupo, series })).sort((a, b) => b.series - a.series);
}

/** Músculos de uma sessão (séries válidas): principais e auxiliares, para o mapa do corpo. */
export function musculosDaSessao(sessao, proprios = []) {
  const principal = new Set();
  const auxiliar = new Set();
  for (const serie of validas(sessao ?? {})) {
    const ex = acharExercicio(serie.exercicio, proprios);
    const grupo = serie.grupo ?? ex?.grupo;
    if (grupo) principal.add(grupo);
    for (const a of ex?.auxiliares ?? []) auxiliar.add(a);
  }
  for (const g of principal) auxiliar.delete(g);
  return { principal, auxiliar };
}

/** Exercícios que já têm séries feitas: [{ id, nome, vezes, ultima }] (mais recentes primeiro). */
export function exerciciosComHistorico(sessoes) {
  const mapa = new Map();
  for (const s of sessoes) {
    const vistos = new Set();
    for (const serie of validas(s)) {
      if (vistos.has(serie.exercicio)) continue;
      vistos.add(serie.exercicio);
      const atual = mapa.get(serie.exercicio) ?? { id: serie.exercicio, nome: serie.nome, vezes: 0, ultima: s.data };
      atual.vezes++;
      if (s.data > atual.ultima) atual.ultima = s.data;
      mapa.set(serie.exercicio, atual);
    }
  }
  return [...mapa.values()].sort((a, b) => b.ultima.localeCompare(a.ultima));
}

/** 1RM estimado (fórmula de Epley); só faz sentido até umas 12 repetições. */
export function umRmEstimado(carga, reps) {
  if (!carga || !reps || reps > 15) return null;
  return reps === 1 ? carga : Math.round(carga * (1 + reps / 30) * 10) / 10;
}

/**
 * Uma linha por sessão (da mais antiga): maior carga, repetições nela,
 * total de repetições, 1RM estimado, volume, e tempo/distância para
 * exercícios medidos assim.
 */
export function historicoDoExercicio(sessoes, id) {
  const linhas = [];
  for (const s of sessoes) {
    const series = validas(s).filter(x => x.exercicio === id);
    if (!series.length) continue;
    const maior = series.reduce((m, x) => ((x.carga ?? 0) > (m.carga ?? 0) || ((x.carga ?? 0) === (m.carga ?? 0) && (x.reps ?? 0) > (m.reps ?? 0)) ? x : m));
    const rms = series.map(x => umRmEstimado(x.carga, x.reps)).filter(Boolean);
    linhas.push({
      data: s.data, sessao: s.id, series: series.length, carga: maior.carga ?? 0, reps: maior.reps ?? 0,
      repsTotal: series.reduce((t, x) => t + (x.reps ?? 0), 0),
      umRm: rms.length ? Math.max(...rms) : null,
      volume: Math.round(series.reduce((t, x) => t + (x.carga ?? 0) * (x.reps ?? 0), 0)),
      tempo: Math.max(0, ...series.map(x => x.tempo_s ?? 0)),
      distancia: Math.max(0, ...series.map(x => x.distancia_m ?? 0)),
    });
  }
  return linhas.sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Recorde de cada exercício (maior carga; empate: mais repetições), com a
 * data em que foi batido. `novo`: batido nos últimos 7 dias, superando um
 * treino anterior (a primeira vez não é recorde). `primeiraVez`: a data
 * do primeiro recorde de verdade (superando um anterior), para conquistas.
 */
export function recordes(sessoes, hoje = hojeIso()) {
  const lista = [];
  for (const { id, nome } of exerciciosComHistorico(sessoes)) {
    const hist = historicoDoExercicio(sessoes, id);
    let melhor = null;
    let antes = null;
    let primeiraVez = null;
    for (const h of hist) {
      if (!melhor || h.carga > melhor.carga || (h.carga === melhor.carga && h.reps > melhor.reps)) {
        if (melhor && h.carga && !primeiraVez) primeiraVez = h.data;
        antes = melhor; melhor = h;
      }
    }
    if (!melhor || !melhor.carga) continue;
    const novo = !!antes && diasEntre(melhor.data, hoje) < 7;
    const umRm = Math.max(0, ...hist.map(h => h.umRm ?? 0)) || null;
    lista.push({ id, nome, carga: melhor.carga, reps: melhor.reps, data: melhor.data, anterior: antes?.carga ?? null, novo, umRm, primeiraVez });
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
    const series = validas(s).filter(x => x.exercicio === id);
    if (series.length) return series;
  }
  return [];
}

/** Texto curto de uma sessão: "6 exercícios · 18 séries" ou "5,2 km · esforço 7". */
export function resumoDaSessao(s) {
  if (s.tipo === 'forca') {
    const lista = validas(s);
    const exercicios = new Set(lista.map(x => x.exercicio)).size;
    return `${exercicios} ${exercicios === 1 ? 'exercício' : 'exercícios'} · ${lista.length} ${lista.length === 1 ? 'série' : 'séries'}`;
  }
  return [s.distancia_km ? `${String(s.distancia_km).replace('.', ',')} km` : null, s.esforco ? `esforço ${s.esforco}` : null]
    .filter(Boolean).join(' · ') || TIPOS_TREINO[s.tipo];
}

/** As últimas `n` semanas (segunda a domingo), da mais antiga: treinos, minutos, séries e km. */
export function semanasRecentes(sessoes, hoje = hojeIso(), n = 12) {
  const atual = inicioDaSemana(hoje);
  return Array.from({ length: n }, (_, i) => {
    const inicio = somarDias(atual, (i - n + 1) * 7);
    const fim = somarDias(inicio, 6);
    const lista = sessoes.filter(s => s.data >= inicio && s.data <= fim);
    return {
      inicio,
      treinos: lista.length,
      min: lista.reduce((t, s) => t + s.duracao_min, 0),
      series: lista.reduce((t, s) => t + validas(s).length, 0),
      km: +lista.reduce((t, s) => t + (s.distancia_km ?? 0), 0).toFixed(1),
    };
  });
}

/* ---------- Prontidão ---------- */

/** Pontos da agenda (peso 10): dia leve vale tudo, dia cheio vale pouco. */
const pontosDaAgenda = n => (n <= 2 ? 1 : n <= 4 ? 0.6 : n <= 6 ? 0.3 : 0);

/**
 * Prontidão do dia, de 0 a 100: sono e energia (30 cada), estresse (20),
 * dores (10) e o tamanho da agenda (10, só a contagem de compromissos e
 * tarefas). O que não foi respondido sai da conta e o peso se espalha
 * pelo resto. Sem check-in: null (o treino segue normal).
 * → { pontos, faixa: 'alta' | 'media' | 'baixa' } | null
 */
export function calcularProntidao(checkin, { agenda = null } = {}) {
  if (!checkin) return null;
  const partes = [];
  if (checkin.sono != null) partes.push([30, (checkin.sono - 1) / 4]);
  if (checkin.energia != null) partes.push([30, (checkin.energia - 1) / 4]);
  if (checkin.estresse != null) partes.push([20, (5 - checkin.estresse) / 4]);
  partes.push([10, Math.max(0, 1 - (checkin.dores?.length ?? 0) * 0.34)]);
  if (agenda != null) partes.push([10, pontosDaAgenda(agenda)]);
  const peso = partes.reduce((t, [p]) => t + p, 0);
  const pontos = Math.round((100 * partes.reduce((t, [p, v]) => t + p * v, 0)) / peso);
  return { pontos, faixa: pontos >= 75 ? 'alta' : pontos >= 50 ? 'media' : 'baixa' };
}

export const checkinDe = (checkins, iso = hojeIso()) => checkins.find(c => c.data === iso) ?? null;

/* ---------- Conquistas ---------- */

/**
 * Catálogo de conquistas, calculado das sessões. Cada uma:
 * { id, nome, descricao, atual, meta, unidade, data (quando conquistou) | null }
 */
export function conquistas(sessoes, fichas = [], hoje = hojeIso(), planejados = []) {
  const ordem = [...sessoes].sort((a, b) => a.data.localeCompare(b.data) || String(a.criado_em).localeCompare(String(b.criado_em)));
  const seq = sequenciaDeTreino(sessoes, fichas, hoje, planejados);
  const nEsima = n => ordem[n - 1]?.data ?? null;
  const distancia = km => ordem.find(s => (s.distancia_km ?? 0) >= km)?.data ?? null;
  const maiorDistancia = Math.max(0, ...sessoes.map(s => s.distancia_km ?? 0));
  const primeiroRecorde = recordes(sessoes, hoje).map(r => r.primeiraVez).filter(Boolean).sort()[0] ?? null;

  // Séries por mês: a data em que algum mês chegou a 100.
  const porMes = new Map();
  let cemNoMes = null;
  for (const s of ordem) {
    const mes = s.data.slice(0, 7);
    porMes.set(mes, (porMes.get(mes) ?? 0) + validas(s).length);
    if (!cemNoMes && porMes.get(mes) >= 100) cemNoMes = s.data;
  }
  const mesAtual = porMes.get(hoje.slice(0, 7)) ?? 0;
  const tonelada = ordem.find(s => volumeDaSessao(s) >= 1000)?.data ?? null;
  const maiorVolume = Math.max(0, ...sessoes.map(volumeDaSessao));

  return [
    { id: 'primeiro-treino', nome: 'Primeiro treino', descricao: 'Registrar o primeiro treino.', atual: Math.min(1, sessoes.length), meta: 1, unidade: 'treino', data: nEsima(1) },
    { id: 'dez-treinos', nome: '10 treinos', descricao: 'Chegar a 10 treinos registrados.', atual: Math.min(10, sessoes.length), meta: 10, unidade: 'treinos', data: nEsima(10) },
    { id: 'cinquenta-treinos', nome: '50 treinos', descricao: 'Chegar a 50 treinos registrados.', atual: Math.min(50, sessoes.length), meta: 50, unidade: 'treinos', data: nEsima(50) },
    { id: 'sequencia-7', nome: 'Uma semana seguida', descricao: '7 dias de sequência.', atual: Math.min(7, seq.recorde), meta: 7, unidade: 'dias', data: seq.alcancou[7] ?? null },
    { id: 'sequencia-30', nome: 'Um mês seguido', descricao: '30 dias de sequência.', atual: Math.min(30, seq.recorde), meta: 30, unidade: 'dias', data: seq.alcancou[30] ?? null },
    { id: 'sequencia-100', nome: 'Cem dias', descricao: '100 dias de sequência.', atual: Math.min(100, seq.recorde), meta: 100, unidade: 'dias', data: seq.alcancou[100] ?? null },
    { id: 'primeiro-recorde', nome: 'Primeiro recorde', descricao: 'Levantar mais do que já levantou num exercício.', atual: primeiroRecorde ? 1 : 0, meta: 1, unidade: 'recorde', data: primeiroRecorde },
    { id: 'tonelada', nome: 'Uma tonelada', descricao: '1.000 kg de volume num treino só.', atual: Math.min(1000, maiorVolume), meta: 1000, unidade: 'kg', data: tonelada },
    { id: 'cem-series', nome: '100 séries no mês', descricao: '100 séries válidas dentro do mesmo mês.', atual: Math.min(100, cemNoMes ? 100 : mesAtual), meta: 100, unidade: 'séries', data: cemNoMes },
    { id: 'cinco-km', nome: 'Primeiros 5 km', descricao: '5 km numa atividade só.', atual: Math.min(5, maiorDistancia), meta: 5, unidade: 'km', data: distancia(5) },
    { id: 'dez-km', nome: 'Primeiros 10 km', descricao: '10 km numa atividade só.', atual: Math.min(10, maiorDistancia), meta: 10, unidade: 'km', data: distancia(10) },
    { id: 'meia', nome: 'Meia maratona', descricao: '21 km numa atividade só.', atual: Math.min(21.1, maiorDistancia), meta: 21.1, unidade: 'km', data: distancia(21.1) },
  ];
}

/* ------------------------------------------------------------------ *
 *  Treino ao vivo
 *
 *  Fica no aparelho (localStorage) até terminar: academia sem sinal ou
 *  aba fechada sem querer não perdem nada. Só vai para a API no fim.
 *  { fichaId, planejadoId, nome, inicio, data?, notas, exercicios: [{ chave,
 *    exercicio, nome, grupo, medicao, descanso_s, notas, series: [{ tipo,
 *    carga, reps, tempo_s, distancia_m, feita }] }], descanso: { ate, total } | null }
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

const primeiroNumero = (texto, padrao) => Number(String(texto ?? '').match(/\d+/)?.[0] ?? padrao);

/** Monta o exercício com as séries sugeridas: as do último treino dele, ou as da ficha. */
function montarExercicio({ exercicio, nome, grupo, series = 3, reps = '10', carga = null, descanso_s = null, notas = null }, sessoes, proprios) {
  const anteriores = ultimasSeries(sessoes, exercicio);
  const medicao = medicaoDe(exercicio, proprios);
  const tipo = treinos.ler().preferencias.serie_padrao ?? 'normal';
  return {
    chave: novaChave(), exercicio, nome, grupo, medicao, descanso_s, notas,
    series: Array.from({ length: series }, (_, i) => {
      const ant = anteriores[Math.min(i, anteriores.length - 1)];
      if (medicao === 'tempo') return { tipo, tempo_s: ant?.tempo_s ?? primeiroNumero(reps, 30), feita: false };
      if (medicao === 'distancia') return { tipo, distancia_m: ant?.distancia_m ?? primeiroNumero(reps, 500), feita: false };
      return { tipo, carga: medicao === 'reps' ? null : (ant?.carga ?? carga ?? null), reps: ant?.reps ?? primeiroNumero(reps, 10), feita: false };
    }),
  };
}

/**
 * Começa um treino: de uma ficha, repetindo uma sessão, de uma lista de
 * itens (gerador ou dia planejado com foco) ou livre. `data`: para
 * registrar um treino de outro dia; `planejado`: o item do calendário.
 */
export function iniciarTreino({ ficha = null, repetir = null, itens = null, nome = null, data = null, planejado = null } = {}) {
  const { sessoes, exercicios: proprios } = treinos.ler();
  let lista = [];
  if (ficha) lista = ficha.itens.map(item => montarExercicio(item, sessoes, proprios));
  else if (itens) lista = itens.map(item => montarExercicio(item, sessoes, proprios));
  else if (repetir) {
    const porExercicio = new Map();
    for (const s of validas(repetir)) {
      const atual = porExercicio.get(s.exercicio) ?? { exercicio: s.exercicio, nome: s.nome, grupo: s.grupo, series: 0, reps: String(s.reps ?? s.tempo_s ?? 10) };
      atual.series++;
      porExercicio.set(s.exercicio, atual);
    }
    lista = [...porExercicio.values()].map(item => montarExercicio(item, sessoes, proprios));
  }
  guardar({
    fichaId: ficha?.id ?? planejado?.ficha_id ?? repetir?.ficha_id ?? null,
    planejadoId: planejado?.id ?? null,
    nome: nome ?? ficha?.nome ?? planejado?.nome ?? repetir?.nome ?? 'Treino livre',
    inicio: Date.now(), data: data && data !== hojeIso() ? data : null, notas: '',
    exercicios: lista, descanso: null,
  });
}

const mudarExercicio = (chave, fn) => guardar(t => t && ({ ...t, exercicios: t.exercicios.map(e => (e.chave === chave ? fn(e) : e)) }));

export function adicionarExercicioAoVivo(exercicio) {
  const { sessoes, exercicios: proprios } = treinos.ler();
  guardar(t => t && ({ ...t, exercicios: [...t.exercicios, montarExercicio({ exercicio: exercicio.id, nome: exercicio.nome, grupo: exercicio.grupo }, sessoes, proprios)] }));
}
export const removerExercicioAoVivo = chave => guardar(t => t && ({ ...t, exercicios: t.exercicios.filter(e => e.chave !== chave) }));
export const mudarNotasAoVivo = notas => guardar(t => t && ({ ...t, notas }));
export const mudarNomeAoVivo = nome => guardar(t => t && ({ ...t, nome }));
export const mudarNotasDoExercicio = (chave, notas) => mudarExercicio(chave, e => ({ ...e, notas }));
export function moverExercicioAoVivo(chave, passo) {
  guardar(t => {
    if (!t) return t;
    const lista = [...t.exercicios];
    const i = lista.findIndex(e => e.chave === chave);
    const j = i + passo;
    if (i < 0 || j < 0 || j >= lista.length) return t;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    return { ...t, exercicios: lista };
  });
}

export function alterarSerie(chave, i, campos) {
  mudarExercicio(chave, e => ({ ...e, series: e.series.map((s, j) => (j === i ? { ...s, ...campos } : s)) }));
}
export function adicionarSerie(chave) {
  mudarExercicio(chave, e => ({ ...e, series: [...e.series, { ...(e.series.at(-1) ?? { tipo: 'normal', carga: null, reps: 10 }), feita: false }] }));
}
export function removerSerie(chave, i) {
  mudarExercicio(chave, e => ({ ...e, series: e.series.filter((_, j) => j !== i) }));
}

/** Marca todas as séries de um exercício como feitas (ou desmarca, se todas já estiverem). */
export function marcarTodasSeries(chave) {
  mudarExercicio(chave, e => {
    const todasFeitas = e.series.length > 0 && e.series.every(s => s.feita);
    return { ...e, series: e.series.map(s => ({ ...s, feita: !todasFeitas })) };
  });
}

/** Copia carga, repetições, tempo ou distância da primeira série para as demais do exercício. */
export function repetirPrimeiraSerie(chave) {
  mudarExercicio(chave, e => {
    const primeira = e.series[0];
    if (!primeira || e.series.length <= 1) return e;
    const { carga, reps, tempo_s, distancia_m } = primeira;
    return {
      ...e,
      series: e.series.map((s, idx) => (idx === 0 ? s : {
        ...s,
        ...(carga !== undefined && { carga }),
        ...(reps !== undefined && { reps }),
        ...(tempo_s !== undefined && { tempo_s }),
        ...(distancia_m !== undefined && { distancia_m }),
      })),
    };
  });
}

/** Normal → aquecimento → drop → até a falha → normal. */
const PROXIMO_TIPO = { normal: 'aquecimento', aquecimento: 'drop', drop: 'falha', falha: 'normal' };
export function alternarTipoSerie(chave, i) {
  mudarExercicio(chave, e => ({ ...e, series: e.series.map((s, j) => (j === i ? { ...s, tipo: PROXIMO_TIPO[s.tipo ?? 'normal'] } : s)) }));
}

/** Marca (ou desmarca) a série; ao marcar, começa o descanso (só no treino ao vivo e se ligado nos ajustes). */
export function marcarSerie(chave, i) {
  const t = aoVivo.ler();
  const ex = t?.exercicios.find(e => e.chave === chave);
  if (!ex) return;
  const feita = !ex.series[i].feita;
  alterarSerie(chave, i, { feita });
  const { descanso_s, descanso_auto } = treinos.ler().preferencias;
  const total = ex.descanso_s ?? descanso_s;
  if (feita && (!descanso_auto || t.data)) return;
  guardar(atual => atual && ({ ...atual, descanso: feita ? { ate: Date.now() + total * 1000, total } : null }));
}
export const iniciarDescanso = (total = treinos.ler().preferencias.descanso_s) =>
  guardar(t => t && ({ ...t, descanso: { ate: Date.now() + total * 1000, total } }));
export const mudarDescanso = segundos => guardar(t => t && ({ ...t, descanso: t.descanso ? { ...t.descanso, ate: Math.max(Date.now(), t.descanso.ate + segundos * 1000) } : null }));
export const pularDescanso = () => guardar(t => t && ({ ...t, descanso: null }));

/** Séries do treino ao vivo no formato da API (só as feitas e com algo medido). */
export function seriesParaSalvar(t) {
  return t.exercicios.flatMap(e => e.series
    .filter(s => s.feita && ((s.reps ?? 0) > 0 || (s.tempo_s ?? 0) > 0 || (s.distancia_m ?? 0) > 0))
    .map(s => ({
      exercicio: e.exercicio, nome: e.nome, ...(e.grupo && { grupo: e.grupo }),
      tipo: s.tipo ?? 'normal', carga: s.carga ?? null,
      ...(s.reps != null && { reps: Math.round(s.reps) }),
      ...(s.tempo_s != null && { tempo_s: Math.round(s.tempo_s) }),
      ...(s.distancia_m != null && { distancia_m: s.distancia_m }),
      feita: true,
    })));
}

/** Grava na API (ou na fila offline) e limpa o aparelho. extra: { esforco, notas, duracaoMin }. */
export async function terminarTreino({ esforco = null, notas = null, duracaoMin = null } = {}) {
  const t = aoVivo.ler();
  if (!t) return null;
  const series = seriesParaSalvar(t);
  if (!series.length) throw new Error('Marque pelo menos uma série feita para salvar o treino.');
  // As notas de cada exercício vão junto com as do treino ("Supino: banco no 3").
  const doExercicio = t.exercicios.filter(e => e.notas?.trim()).map(e => `${e.nome}: ${e.notas.trim()}`);
  const texto = [(notas ?? t.notas ?? '').trim(), ...doExercicio].filter(Boolean).join('\n');
  const minutosCalculados = Math.round((Date.now() - t.inicio) / 60000);
  const duracao = Math.min(1440, Math.max(1, Math.round(duracaoMin ?? minutosCalculados)));
  const sessao = await registrarTreino({
    tipo: 'forca', nome: t.nome.trim().slice(0, 60) || 'Treino', data: t.data ?? isoLocal(new Date(t.inicio)),
    duracao_min: duracao,
    // A ficha pode ter sido apagada durante o treino ou criada offline (ainda sem UUID do servidor).
    ...(t.fichaId && !ehOfflineId(t.fichaId) && treinos.ler().fichas.some(f => f.id === t.fichaId) && { ficha_id: t.fichaId }),
    ...(esforco && { esforco }), ...(texto && { notas: texto.slice(0, 1000) }), series,
  });
  guardar(null);
  return sessao;
}
export const descartarTreino = () => guardar(null);

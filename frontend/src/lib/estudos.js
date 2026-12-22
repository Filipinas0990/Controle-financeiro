import { api } from './api.js';
import { estado } from './estado.js';
import { criarLoja } from './loja.js';
import { deIso, isoLocal, hojeIso } from './datas.js';
import {
  CORES_MATERIA, NOTAS, PREFERENCIAS_ESTUDO_PADRAO, agendarCartao,
} from '../../../backend/src/compartilhado/estudos.js';

/* ------------------------------------------------------------------ *
 *  Estudos: dados da conta, contas da tela e o timer de foco
 *
 *  Os dados vêm da API (/api/v1/materias, /sessoes-estudo, /baralhos,
 *  /revisoes, /preferencias/estudos) numa loja própria. Os cartões de
 *  cada baralho só vêm quando o baralho é aberto.
 * ------------------------------------------------------------------ */

export { CORES_MATERIA, NOTAS, agendarCartao };

const VAZIO = {
  dono: null, situacao: 'vazio', erro: null,
  materias: [], sessoes: [], baralhos: [], revisoes: [], preferencias: PREFERENCIAS_ESTUDO_PADRAO,
};
export const estudos = criarLoja(VAZIO);

const dono = () => estado.usuario?.id ?? null;

export async function carregarEstudos({ forcar = false } = {}) {
  const atual = estudos.ler();
  if (!forcar && atual.dono === dono() && atual.situacao !== 'erro' && atual.situacao !== 'vazio') return;
  estudos.definir({ ...VAZIO, dono: dono(), situacao: 'carregando' });
  try {
    const [materias, sessoes, baralhos, revisoes, preferencias] = await Promise.all([
      api('/materias'), api('/sessoes-estudo'), api(`/baralhos?hoje=${hojeIso()}`), api('/revisoes'), api('/preferencias/estudos'),
    ]);
    estudos.definir({ dono: dono(), situacao: 'pronto', erro: null, materias, sessoes, baralhos, revisoes, preferencias });
    enviarPendentes();
  } catch (erro) {
    estudos.definir({ ...VAZIO, dono: dono(), situacao: 'erro', erro });
  }
}

/** Recarrega só as contagens dos baralhos (depois de revisar ou importar). */
export async function atualizarBaralhos() {
  const baralhos = await api(`/baralhos?hoje=${hojeIso()}`);
  estudos.definir(s => ({ ...s, baralhos }));
}

const trocar = (lista, item) => lista.map(x => (x.id === item.id ? { ...x, ...item } : x));
const ordenarSessoes = l => [...l].sort((a, b) => b.data.localeCompare(a.data) || String(b.criado_em).localeCompare(String(a.criado_em)));
const ordenarMaterias = l => [...l].sort((a, b) => Number(a.arquivada) - Number(b.arquivada) || a.nome.localeCompare(b.nome, 'pt-BR'));

/* ---------- Matérias ---------- */

export async function criarMateria(dados) {
  const materia = await api('/materias', { metodo: 'POST', corpo: dados });
  estudos.definir(s => ({ ...s, materias: ordenarMaterias([...s.materias, materia]) }));
  return materia;
}
export async function salvarMateria(id, dados) {
  const materia = await api(`/materias/${id}`, { metodo: 'PATCH', corpo: dados });
  estudos.definir(s => ({ ...s, materias: ordenarMaterias(trocar(s.materias, materia)) }));
  return materia;
}
export async function apagarMateria(id) {
  await api(`/materias/${id}`, { metodo: 'DELETE' });
  const solta = x => (x.materia_id === id ? { ...x, materia_id: null } : x);
  estudos.definir(s => ({
    ...s, materias: s.materias.filter(m => m.id !== id), sessoes: s.sessoes.map(solta), baralhos: s.baralhos.map(solta),
  }));
}

export const materiaPorId = (materias, id) => materias.find(m => m.id === id) ?? null;

/* ---------- Sessões ---------- */

export async function registrarEstudo(dados) {
  const sessao = await api('/sessoes-estudo', { metodo: 'POST', corpo: dados });
  estudos.definir(s => ({ ...s, sessoes: ordenarSessoes([sessao, ...s.sessoes]) }));
  return sessao;
}
export async function salvarSessaoEstudo(id, dados) {
  const sessao = await api(`/sessoes-estudo/${id}`, { metodo: 'PATCH', corpo: dados });
  estudos.definir(s => ({ ...s, sessoes: ordenarSessoes(trocar(s.sessoes, sessao)) }));
  return sessao;
}
export async function apagarSessaoEstudo(id) {
  await api(`/sessoes-estudo/${id}`, { metodo: 'DELETE' });
  estudos.definir(s => ({ ...s, sessoes: s.sessoes.filter(x => x.id !== id) }));
}

/* ---------- Baralhos e cartões ---------- */

export async function criarBaralho(dados) {
  const baralho = await api('/baralhos', { metodo: 'POST', corpo: dados });
  estudos.definir(s => ({ ...s, baralhos: [...s.baralhos, baralho] }));
  return baralho;
}
export async function salvarBaralho(id, dados) {
  const baralho = await api(`/baralhos/${id}`, { metodo: 'PATCH', corpo: dados });
  estudos.definir(s => ({ ...s, baralhos: trocar(s.baralhos, baralho) }));
  return baralho;
}
export async function apagarBaralho(id) {
  await api(`/baralhos/${id}`, { metodo: 'DELETE' });
  estudos.definir(s => ({ ...s, baralhos: s.baralhos.filter(b => b.id !== id) }));
}

const somarNoBaralho = (id, delta) => estudos.definir(s => ({
  ...s,
  baralhos: s.baralhos.map(b => (b.id === id
    ? { ...b, total: b.total + (delta.total ?? 0), para_hoje: Math.max(0, b.para_hoje + (delta.para_hoje ?? 0)), novos: Math.max(0, b.novos + (delta.novos ?? 0)) }
    : b)),
}));

export const listarCartoes = baralhoId => api(`/baralhos/${baralhoId}/cartoes`);

/** Cria um ou vários cartões (importar). Novos já entram na revisão de hoje. */
export async function criarCartoes(baralhoId, cartoes) {
  const criados = await api(`/baralhos/${baralhoId}/cartoes`, { metodo: 'POST', corpo: { cartoes } });
  somarNoBaralho(baralhoId, { total: criados.length, para_hoje: criados.length, novos: criados.length });
  return criados;
}
export const salvarCartao = (id, dados) => api(`/cartoes-revisao/${id}`, { metodo: 'PATCH', corpo: dados });

export async function apagarCartao(cartao, hoje = hojeIso()) {
  await api(`/cartoes-revisao/${cartao.id}`, { metodo: 'DELETE' });
  somarNoBaralho(cartao.baralho_id, { total: -1, para_hoje: cartao.vence_em <= hoje ? -1 : 0, novos: cartao.revisado_em ? 0 : -1 });
}

/** Cartões que vencem até hoje (de um baralho ou de todos). */
export function cartoesParaRevisar(baralhoId = null) {
  const filtro = baralhoId ? `&baralho_id=${baralhoId}` : '';
  return api(`/cartoes-revisao?hoje=${hojeIso()}${filtro}`);
}

/** Responde um cartão: a API decide quando ele volta e soma no placar do dia. */
export async function responderCartao(cartao, nota, hoje = hojeIso()) {
  const novo = await api(`/cartoes-revisao/${cartao.id}/respostas`, { metodo: 'POST', corpo: { nota, data: hoje } });
  const acerto = nota === 'errei' ? 0 : 1;
  estudos.definir(s => {
    const existe = s.revisoes.some(r => r.data === hoje);
    const revisoes = existe
      ? s.revisoes.map(r => (r.data === hoje ? { ...r, total: r.total + 1, acertos: r.acertos + acerto } : r))
      : [{ data: hoje, total: 1, acertos: acerto }, ...s.revisoes];
    return { ...s, revisoes };
  });
  somarNoBaralho(cartao.baralho_id, { para_hoje: novo.vence_em > hoje ? -1 : 0, novos: cartao.revisado_em ? 0 : -1 });
  return novo;
}

/** "hoje", "1 dia", "12 dias", "3 meses", "1 ano": quando o cartão volta. */
export function fmtIntervalo(dias) {
  if (dias <= 0) return 'hoje';
  if (dias === 1) return '1 dia';
  if (dias < 30) return `${dias} dias`;
  if (dias < 365) { const m = Math.round(dias / 30); return m === 1 ? '1 mês' : `${m} meses`; }
  return '1 ano';
}

/**
 * Lê cartões colados como texto: um por linha, frente e verso separados
 * por tabulação (planilha), ponto e vírgula ou " | ".
 */
export function lerCartoesDeTexto(texto) {
  const cartoes = [];
  let ignoradas = 0;
  for (const linha of texto.split(/\r?\n/)) {
    if (!linha.trim()) continue;
    const sep = linha.includes('\t') ? '\t' : linha.includes(';') ? ';' : linha.includes(' | ') ? ' | ' : null;
    const i = sep ? linha.indexOf(sep) : -1;
    const frente = i >= 0 ? linha.slice(0, i).trim() : '';
    const verso = i >= 0 ? linha.slice(i + sep.length).trim() : '';
    if (frente && verso && frente.length <= 500 && verso.length <= 1000) cartoes.push({ frente, verso });
    else ignoradas++;
  }
  return { cartoes, ignoradas };
}

/* ---------- Preferências ---------- */

export async function salvarPreferenciasEstudo(dados) {
  const preferencias = await api('/preferencias/estudos', { metodo: 'PUT', corpo: dados });
  estudos.definir(s => ({ ...s, preferencias }));
  return preferencias;
}

/* ---------- Contas ---------- */

const somarDias = (iso, n) => { const d = deIso(iso); d.setDate(d.getDate() + n); return isoLocal(d); };
const diaDaSemana = iso => ((deIso(iso).getDay() + 6) % 7) + 1;   // 1 = segunda
export const inicioDaSemana = (iso = hojeIso()) => somarDias(iso, 1 - diaDaSemana(iso));

export const minutosDoDia = (sessoes, iso = hojeIso()) => sessoes.reduce((t, s) => t + (s.data === iso ? s.minutos : 0), 0);
export const revisoesDoDia = (revisoes, iso = hojeIso()) => revisoes.find(r => r.data === iso) ?? { data: iso, total: 0, acertos: 0 };

/** Dias seguidos com estudo (sessão ou revisão). Hoje ainda vazio não quebra. */
export function sequenciaDeEstudo(sessoes, revisoes, hoje = hojeIso()) {
  const dias = new Set([...sessoes.map(s => s.data), ...revisoes.filter(r => r.total > 0).map(r => r.data)]);
  let dia = dias.has(hoje) ? hoje : somarDias(hoje, -1);
  let n = 0;
  while (dias.has(dia)) { n++; dia = somarDias(dia, -1); }
  return n;
}

/** A semana (desde segunda): minutos, dias com estudo e cartões revisados. */
export function resumoDaSemana(sessoes, revisoes, hoje = hojeIso()) {
  const inicio = inicioDaSemana(hoje);
  const daSemana = sessoes.filter(s => s.data >= inicio && s.data <= hoje);
  const revs = revisoes.filter(r => r.data >= inicio && r.data <= hoje);
  const dias = new Set([...daSemana.map(s => s.data), ...revs.filter(r => r.total > 0).map(r => r.data)]);
  return {
    min: daSemana.reduce((t, s) => t + s.minutos, 0),
    dias: dias.size,
    cartoes: revs.reduce((t, r) => t + r.total, 0),
  };
}

/** Os últimos 7 dias, do mais antigo a hoje: minutos e cartões de cada um. */
export function ultimosDias(sessoes, revisoes, hoje = hojeIso(), n = 7) {
  return Array.from({ length: n }, (_, i) => {
    const data = somarDias(hoje, i - n + 1);
    return { data, min: minutosDoDia(sessoes, data), cartoes: revisoesDoDia(revisoes, data).total };
  });
}

/** Minutos por matéria desde `desde`, do maior para o menor (sem matéria fica no fim). */
export function minutosPorMateria(sessoes, materias, desde) {
  const soma = new Map();
  for (const s of sessoes) {
    if (s.data < desde) continue;
    const chave = materiaPorId(materias, s.materia_id) ? s.materia_id : null;
    soma.set(chave, (soma.get(chave) ?? 0) + s.minutos);
  }
  return [...soma.entries()]
    .map(([id, min]) => ({ materia: materiaPorId(materias, id), min }))
    .sort((a, b) => (a.materia ? 0 : 1) - (b.materia ? 0 : 1) || b.min - a.min);
}

/** Metas da semana por matéria: quanto já foi e quanto falta. */
export function metasDaSemana(materias, sessoes, hoje = hojeIso()) {
  const inicio = inicioDaSemana(hoje);
  return materias
    .filter(m => !m.arquivada && m.meta_semana_min)
    .map(m => ({
      materia: m,
      min: sessoes.reduce((t, s) => t + (s.materia_id === m.id && s.data >= inicio && s.data <= hoje ? s.minutos : 0), 0),
      meta: m.meta_semana_min,
    }));
}

/* ------------------------------------------------------------------ *
 *  Timer de foco
 *
 *  Foco (25 min) → pausa (5 min) → espera o próximo. Fica no aparelho
 *  (localStorage): fechar a aba não perde a contagem. Quando o foco
 *  termina, a sessão vai sozinha para o histórico; sem internet, fica na
 *  fila do aparelho e sobe quando a conexão voltar.
 *  { fase: 'foco'|'pausa'|'espera', materia_id, assunto, total_s,
 *    fim (ms) | null se pausado, restante_s (se pausado), ciclos }
 * ------------------------------------------------------------------ */

export const foco = criarLoja(null);
const chaveFoco = () => `kelmor:foco:${dono() ?? 'anonimo'}`;
const chavePendentes = () => `kelmor:estudos-pendentes:${dono() ?? 'anonimo'}`;

function guardarFoco(proximo) {
  foco.definir(proximo);
  try {
    const valor = foco.ler();
    if (valor) localStorage.setItem(chaveFoco(), JSON.stringify(valor));
    else localStorage.removeItem(chaveFoco());
  } catch { /* sem espaço ou modo privado: segue só na memória */ }
}

export function retomarFoco() {
  if (foco.ler()) return;
  try {
    const salvo = JSON.parse(localStorage.getItem(chaveFoco()) ?? 'null');
    if (salvo?.fase && salvo.total_s > 0) foco.definir(salvo);
  } catch { /* salvo estragado: ignora */ }
}

const prefs = () => estudos.ler().preferencias ?? PREFERENCIAS_ESTUDO_PADRAO;

export function iniciarFoco({ materia_id = null, assunto = '' } = {}, agora = Date.now()) {
  const atual = foco.ler();
  const total = prefs().foco_min * 60;
  guardarFoco({
    fase: 'foco', materia_id, assunto: assunto.trim(), total_s: total,
    fim: agora + total * 1000, restante_s: null, ciclos: atual?.ciclos ?? 0,
  });
}

/** Segundos que faltam na fase atual. */
export const restanteDoFoco = (f, agora = Date.now()) =>
  (f.fim ? Math.max(0, Math.ceil((f.fim - agora) / 1000)) : f.restante_s ?? f.total_s);

export function pausarFoco(agora = Date.now()) {
  const f = foco.ler();
  if (!f?.fim) return;
  guardarFoco({ ...f, fim: null, restante_s: restanteDoFoco(f, agora) });
}

export function continuarFoco(agora = Date.now()) {
  const f = foco.ler();
  if (!f || f.fim || f.fase === 'espera') return;
  guardarFoco({ ...f, fim: agora + (f.restante_s ?? f.total_s) * 1000, restante_s: null });
}

export function mudarAssuntoDoFoco(campos) {
  const f = foco.ler();
  if (f) guardarFoco({ ...f, ...campos });
}

/** Pula a pausa (ou a espera) e já começa o próximo foco. */
export function proximoFoco(agora = Date.now()) {
  const f = foco.ler();
  iniciarFoco({ materia_id: f?.materia_id ?? null, assunto: f?.assunto ?? '' }, agora);
}

/**
 * Para o timer. No meio de um foco, `salvar` guarda os minutos já feitos
 * (a partir de 1 min). Devolve a sessão salva, se houver.
 */
export async function pararFoco({ salvar = false } = {}, agora = Date.now()) {
  const f = foco.ler();
  guardarFoco(null);
  if (!f || f.fase !== 'foco' || !salvar) return null;
  const minutos = Math.floor((f.total_s - restanteDoFoco(f, agora)) / 60);
  if (minutos < 1) return null;
  return enviarSessao({ materia_id: f.materia_id, assunto: f.assunto, origem: 'foco', minutos, data: isoLocal(new Date(agora)) });
}

/** Minutos de foco já feitos na fase atual (para perguntar se salva ao parar). */
export const minutosFeitos = (f, agora = Date.now()) =>
  (f?.fase === 'foco' ? Math.floor((f.total_s - restanteDoFoco(f, agora)) / 60) : 0);

let verificando = false;

/**
 * Chamado a cada segundo pelo vigia: se a fase acabou, passa para a
 * próxima. Fim do foco grava a sessão. Devolve o que aconteceu.
 */
export async function verificarFoco(agora = Date.now()) {
  const f = foco.ler();
  if (!f?.fim || agora < f.fim || verificando) return null;
  verificando = true;
  try {
    if (f.fase === 'foco') {
      const pausa = prefs().pausa_min * 60;
      // A pausa conta do fim do foco: se a aba ficou fechada, o tempo passou igual.
      guardarFoco({ ...f, fase: 'pausa', total_s: pausa, fim: f.fim + pausa * 1000, restante_s: null, ciclos: f.ciclos + 1 });
      const sessao = await enviarSessao({
        materia_id: f.materia_id, assunto: f.assunto, origem: 'foco',
        minutos: Math.round(f.total_s / 60), data: isoLocal(new Date(f.fim)),
      });
      return { evento: 'fim-do-foco', sessao };
    }
    if (f.fase === 'pausa') {
      guardarFoco({ ...f, fase: 'espera', fim: null, restante_s: 0 });
      return { evento: 'fim-da-pausa' };
    }
    return null;
  } finally {
    verificando = false;
  }
}

/* Fila do aparelho: sessões de foco que não subiram (sem internet). */

function lerPendentes() {
  try { return JSON.parse(localStorage.getItem(chavePendentes()) ?? '[]'); } catch { return []; }
}
function gravarPendentes(lista) {
  try {
    if (lista.length) localStorage.setItem(chavePendentes(), JSON.stringify(lista));
    else localStorage.removeItem(chavePendentes());
  } catch { /* sem espaço: perde a fila */ }
}

/** Dados que a API recusaria (matéria apagada) saem da fila; queda de rede fica. */
const definitivo = falha => falha?.status >= 400 && falha.status < 500 && falha.status !== 429;

async function enviarSessao(dados) {
  const corpo = { ...dados, assunto: dados.assunto || null };
  try {
    return await registrarEstudo(corpo);
  } catch (falha) {
    if (falha?.status === 404 && corpo.materia_id) return registrarEstudo({ ...corpo, materia_id: null }).catch(() => null);
    if (!definitivo(falha)) gravarPendentes([...lerPendentes(), corpo]);
    return null;
  }
}

let enviando = false;
export async function enviarPendentes() {
  if (enviando) return;
  const fila = lerPendentes();
  if (!fila.length) return;
  enviando = true;
  const sobra = [];
  for (const item of fila) {
    try { await registrarEstudo(item); } catch (falha) { if (!definitivo(falha)) sobra.push(item); }
  }
  gravarPendentes(sobra);
  enviando = false;
}

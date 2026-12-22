import { api } from './api.js';
import { estado, avisarMudanca } from './estado.js';
import { hojeIso, diasEntre } from './datas.js';
import { fmt } from './formato.js';
import {
  CONTEXTOS_META, FORMATOS_META, HORIZONTES, ESTADOS_META, ESTADOS_ABERTOS, AREAS_RODA, NOTA_INICIAL, FONTES, METRICAS, MOVIMENTOS,
  LIMITES_METAS, periodoDe, intervaloDoPeriodo, prazoDoPeriodo, andarPeriodo, rotuloDoPeriodo, trechoDoPeriodo,
  progressoDaMeta, metaCumprida, revisaoDaVez, situacaoDaRevisao, rotuloDaRevisao, intervaloDaRevisao, somarDias,
  DIAS_SEMANA_REVISAO, DIAS_MES_REVISAO,
} from '../../../backend/src/compartilhado/metas.js';

export {
  CONTEXTOS_META, FORMATOS_META, HORIZONTES, ESTADOS_META, ESTADOS_ABERTOS, AREAS_RODA, NOTA_INICIAL, FONTES, METRICAS, MOVIMENTOS,
  LIMITES_METAS, periodoDe, intervaloDoPeriodo, prazoDoPeriodo, andarPeriodo, rotuloDoPeriodo, trechoDoPeriodo,
  progressoDaMeta, metaCumprida, rotuloDaRevisao, intervaloDaRevisao, somarDias, DIAS_SEMANA_REVISAO, DIAS_MES_REVISAO,
};

/* ------------------------------------------------------------------ *
 *  Metas: carga, ações e as contas das telas
 *
 *  Tudo da conta vem de uma vez (metas com resultados e marcos, notas
 *  da roda, revisões e preferências). O número das metas com fonte já
 *  chega calculado pela API. Histórico e "o que andou" são lidos na hora.
 *  As funções de filtro, ritmo e roda são puras, para testar sem tela.
 * ------------------------------------------------------------------ */

export const PREFS_METAS_PADRAO = { formato_padrao: 'personalizado', dia_semana: 0, dia_mes: 'ultimo', areas: {}, atalhos: true };

export async function carregarMetas() {
  const [metas, roda, revisoes, prefs] = await Promise.all([
    api('/metas'), api('/roda-da-vida'), api('/revisoes-metas'), api('/preferencias/metas'),
  ]);
  return { metas, roda, revisoes, prefs };
}

export function aplicarMetas(d) {
  estado.metas = d.metas;
  estado.rodaNotas = d.roda;
  estado.revisoesMetas = d.revisoes;
  estado.prefsMetas = { ...PREFS_METAS_PADRAO, ...d.prefs };
  estado.metasCarregadas = true;
}

/* ---------- Ações ---------- */

const trocarMeta = (meta) => {
  const existe = estado.metas.some(m => m.id === meta.id);
  estado.metas = existe ? estado.metas.map(m => (m.id === meta.id ? meta : m)) : [...estado.metas, meta];
  avisarMudanca();
  return meta;
};

export const acharMeta = id => estado.metas.find(m => m.id === id) ?? null;

export const criarMeta = async dados => trocarMeta(await api('/metas', { metodo: 'POST', corpo: dados }));
export const salvarMeta = async (id, campos) => trocarMeta(await api(`/metas/${id}`, { metodo: 'PATCH', corpo: campos }));

export async function apagarMeta(id) {
  await api(`/metas/${id}`, { metodo: 'DELETE' });
  estado.metas = estado.metas.filter(m => m.id !== id);
  avisarMudanca();
}

export const criarResultado = async (metaId, dados) => trocarMeta(await api(`/metas/${metaId}/resultados`, { metodo: 'POST', corpo: dados }));
export const salvarResultado = async (metaId, id, campos) => trocarMeta(await api(`/metas/${metaId}/resultados/${id}`, { metodo: 'PATCH', corpo: campos }));
export const apagarResultado = async (metaId, id) => trocarMeta(await api(`/metas/${metaId}/resultados/${id}`, { metodo: 'DELETE' }));

export const criarMarco = async (metaId, titulo) => trocarMeta(await api(`/metas/${metaId}/marcos`, { metodo: 'POST', corpo: { titulo } }));
export const salvarMarco = async (metaId, id, campos) => trocarMeta(await api(`/metas/${metaId}/marcos/${id}`, { metodo: 'PATCH', corpo: campos }));
export const apagarMarco = async (metaId, id) => trocarMeta(await api(`/metas/${metaId}/marcos/${id}`, { metodo: 'DELETE' }));

export const lerAtividades = metaId => api(`/metas/${metaId}/atividades`);
export const lerAndamento = (de, ate) => api(`/metas/andamento?de=${de}&ate=${ate}`);

export async function gravarNotas(data, notas) {
  const linha = await api(`/roda-da-vida/${data}`, { metodo: 'PUT', corpo: { notas } });
  estado.rodaNotas = [linha, ...estado.rodaNotas.filter(r => r.data !== linha.data)].sort((a, b) => b.data.localeCompare(a.data));
  avisarMudanca();
  return linha;
}

export async function gravarRevisao(tipo, periodo, corpo) {
  const linha = await api(`/revisoes-metas/${tipo}/${periodo}`, { metodo: 'PUT', corpo });
  estado.revisoesMetas = [linha, ...estado.revisoesMetas.filter(r => !(r.tipo === tipo && r.periodo === periodo))];
  avisarMudanca();
  return linha;
}

export async function salvarPrefsMetas(campos) {
  estado.prefsMetas = { ...PREFS_METAS_PADRAO, ...(await api('/preferencias/metas', { metodo: 'PATCH', corpo: campos })) };
  avisarMudanca();
}

/* ---------- Números ---------- */

const NUM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

/** Unidade no singular quando o número é 1 ("1 livro", "1 vez"); o resto fica como a pessoa escreveu. */
export function unidadeNo(n, unidade) {
  if (!unidade || Number(n) !== 1) return unidade;
  return unidade.replace(/zes$/, 'z').replace(/ões$/, 'ão').replace(/ais$/, 'al').replace(/([rsz])es$/, '$1').replace(/([^s])s$/, '$1');
}

/** "R$ 2.500,00", "12 livros", "3,5 km". */
export function fmtValor(valor, { dinheiro = false, unidade = null } = {}) {
  if (dinheiro) return fmt(valor);
  const n = NUM.format(Number(valor) || 0);
  return unidade ? `${n} ${unidadeNo(valor, unidade)}` : n;
}

/** Unidade que a fonte mede (quando a pessoa não escreveu outra). */
export const unidadeDaFonte = fonte => (fonte ? METRICAS[fonte.tipo]?.[fonte.metrica] ?? null : null);

/** "Treinos · corrida, natação · km" */
export function descreverFonte(fonte, nomes = {}) {
  if (!fonte) return 'Atualizada por você';
  const partes = [FONTES[fonte.tipo].rotulo];
  const filtros = [
    ...(fonte.listas ?? []).map(id => nomes.listas?.[id]), ...(fonte.projetos ?? []).map(id => nomes.projetos?.[id]),
    ...(fonte.tipos ?? []).map(t => nomes.tipos?.[t]), ...(fonte.materias ?? []).map(id => nomes.materias?.[id]),
    ...(fonte.categorias ?? []).map(c => nomes.categorias?.[c] ?? c),
  ].filter(Boolean);
  if (fonte.tipo === 'financas') partes.push(MOVIMENTOS[fonte.movimento].toLowerCase());
  if (filtros.length) partes.push(filtros.length > 2 ? `${filtros.slice(0, 2).join(', ')} +${filtros.length - 2}` : filtros.join(', '));
  const medida = METRICAS[fonte.tipo][fonte.metrica];
  if (fonte.tipo !== 'financas' && fonte.tipo !== 'tarefas' && medida !== FONTES[fonte.tipo].rotulo.toLowerCase()) partes.push(medida);
  return partes.join(' · ');
}

/* ---------- Filtros e ordem ---------- */

export const abertas = metas => metas.filter(m => ESTADOS_ABERTOS.includes(m.estado));
export const metasDoContexto = (metas, ctx) => (ctx === 'tudo' ? metas : metas.filter(m => m.contexto === ctx));

/** Fontes da meta (no OKR, as dos resultados-chave). */
export const fontesDe = m => (m.formato === 'okr' ? (m.resultados ?? []).map(r => r.fonte) : [m.fonte]).filter(Boolean).map(f => f.tipo);

const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** filtro: { estado: 'ativa'|'pausada', area, horizonte, origem: 'manual'|tipo de fonte|'dinheiro', busca } */
export function filtrarMetas(metas, f = {}) {
  return metas.filter((m) => {
    if (f.estado && m.estado !== f.estado) return false;
    if (f.area && m.area !== f.area) return false;
    if (f.horizonte && m.horizonte !== f.horizonte) return false;
    if (f.origem === 'manual' && fontesDe(m).length) return false;
    if (f.origem === 'dinheiro' && !(m.dinheiro || (m.resultados ?? []).some(r => r.dinheiro))) return false;
    if (f.origem && !['manual', 'dinheiro'].includes(f.origem) && !fontesDe(m).includes(f.origem)) return false;
    if (f.busca) {
      const b = norm(f.busca);
      if (!norm(m.titulo).includes(b) && !norm(m.descricao).includes(b) && !(m.resultados ?? []).some(r => norm(r.titulo).includes(b))) return false;
    }
    return true;
  });
}

/** Prazo mais perto primeiro; sem prazo no fim; empate pela mais antiga. */
export const ordenarMetas = metas => [...metas].sort((a, b) =>
  String(a.prazo ?? '9999').localeCompare(String(b.prazo ?? '9999')) || String(a.criado_em).localeCompare(String(b.criado_em)));

/* ---------- Ritmo e próximo passo ---------- */

/**
 * Como a meta está em relação ao tempo que passou, sem cobrança:
 * { tom: 'feita'|'adiantada'|'no_ritmo'|'atras'|'passou'|'sem_prazo', texto, esperado }
 * esperado = % que estaria feito num ritmo constante entre o início e o prazo.
 */
export function ritmoDaMeta(meta, hoje = hojeIso()) {
  const pct = progressoDaMeta(meta);
  if (pct >= 100) return { tom: 'feita', texto: 'Alvo alcançado', esperado: 100 };
  if (!meta.prazo) return { tom: 'sem_prazo', texto: 'Sem prazo', esperado: null };
  if (hoje > meta.prazo) return { tom: 'passou', texto: 'O prazo passou', esperado: 100 };
  const total = Math.max(1, diasEntre(meta.inicio, meta.prazo) + 1);
  const passados = Math.min(total, Math.max(0, diasEntre(meta.inicio, hoje) + 1));
  const esperado = Math.round((passados / total) * 100);
  if (pct >= esperado + 10) return { tom: 'adiantada', texto: 'Adiantada', esperado };
  if (pct >= esperado - 10) return { tom: 'no_ritmo', texto: 'No ritmo', esperado };
  return { tom: 'atras', texto: 'Um pouco atrás', esperado };
}

/** Quanto falta e quanto dá por semana até o prazo (meta de alvo único). */
export function faltaDaMeta(meta, hoje = hojeIso()) {
  if (meta.formato === 'okr' || meta.alvo == null) return null;
  const falta = Math.max(0, meta.alvo - meta.atual);
  if (!falta || !meta.prazo || hoje > meta.prazo) return { falta, porSemana: null };
  const semanas = Math.max(1, (diasEntre(hoje, meta.prazo) + 1) / 7);
  return { falta, porSemana: falta / semanas };
}

/** Uma sugestão curta do que fazer agora. */
export function proximoPasso(meta, hoje = hojeIso()) {
  if (!ESTADOS_ABERTOS.includes(meta.estado)) return null;
  if (meta.estado === 'pausada') return 'A meta está pausada. Retome quando fizer sentido; o prazo continua o mesmo.';
  if (metaCumprida(meta)) return 'Você chegou ao alvo. Marque como concluída para guardar a conquista.';
  const marco = (meta.marcos ?? []).find(x => !x.concluido_em);
  if (marco) return `Próximo marco: ${marco.titulo}.`;
  if (meta.formato === 'okr') {
    const pior = [...(meta.resultados ?? [])].sort((a, b) => a.atual / a.alvo - b.atual / b.alvo)[0];
    return pior ? `O resultado-chave mais longe do alvo: ${pior.titulo ?? fmtValor(pior.alvo, pior)}.` : null;
  }
  const f = faltaDaMeta(meta, hoje);
  const opcoes = { dinheiro: meta.dinheiro, unidade: meta.unidade ?? unidadeDaFonte(meta.fonte) };
  const faltam = f.falta === 1 ? 'Falta' : 'Faltam';
  if (meta.prazo && hoje > meta.prazo) return `${faltam} ${fmtValor(f.falta, opcoes)}. Que tal escolher um prazo novo?`;
  if (f?.porSemana) return `${faltam} ${fmtValor(f.falta, opcoes)}: cerca de ${fmtValor(Math.ceil(f.porSemana * 100) / 100, opcoes)} por semana até o prazo.`;
  return `${faltam} ${fmtValor(f.falta, opcoes)}. Um prazo ajuda a ver o ritmo.`;
}

/* ---------- Roda da vida ---------- */

/** Áreas na ordem, com o nome que a pessoa deu; sem as escondidas (a não ser que peça). */
export function areasDaRoda(prefs = estado.prefsMetas, { escondidas = false } = {}) {
  return Object.entries(AREAS_RODA)
    .map(([chave, nome]) => ({ chave, nome: prefs?.areas?.[chave]?.nome || nome, oculta: !!prefs?.areas?.[chave]?.oculta }))
    .filter(a => escondidas || !a.oculta);
}

export const nomeDaArea = (chave, prefs = estado.prefsMetas) => (chave ? prefs?.areas?.[chave]?.nome || AREAS_RODA[chave] : null);

/** Notas mais recentes até a data (cada área vale a última nota dada; sem nota, 5). */
export function notasAte(fotos, data = null) {
  const ordenadas = [...fotos].filter(f => !data || f.data <= data).sort((a, b) => a.data.localeCompare(b.data));
  const notas = Object.fromEntries(Object.keys(AREAS_RODA).map(k => [k, NOTA_INICIAL]));
  for (const f of ordenadas) Object.assign(notas, f.notas);
  return notas;
}

/** Pontos do polígono do radar (centro 0,0), um por área, começando no alto, sentido horário. */
export function pontosDoRadar(valores, raio, max = 10) {
  const n = valores.length;
  return valores.map((v, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const r = (Math.max(0, Math.min(max, v)) / max) * raio;
    return [+(Math.cos(ang) * r).toFixed(2), +(Math.sin(ang) * r).toFixed(2)];
  });
}

/* ---------- Revisões ---------- */

/** As revisões da vez (semana e mês), com a situação de cada uma. */
export function revisoesDaVez(prefs = estado.prefsMetas, gravadas = estado.revisoesMetas, hoje = hojeIso()) {
  return ['semana', 'mes'].map(tipo => revisaoDaVez(tipo, prefs, hoje)).filter(Boolean)
    .map(r => ({ ...r, situacao: situacaoDaRevisao(r, gravadas, hoje), gravada: gravadas.find(g => g.tipo === r.tipo && g.periodo === r.periodo) ?? null }));
}

/** Quantas pedem atenção agora (pendente ou rascunho). */
export const revisoesPendentes = (...args) => revisoesDaVez(...args).filter(r => ['pendente', 'rascunho'].includes(r.situacao));

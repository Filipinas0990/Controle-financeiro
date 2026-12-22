/* ------------------------------------------------------------------ *
 *  Metas: regras que a API e a tela usam iguais
 *
 *  Datas em texto ISO (aaaa-mm-dd), contadas no calendário local, sem
 *  fuso: as contas usam Date.UTC só para somar dias sem pular horário
 *  de verão.
 * ------------------------------------------------------------------ */

export const CONTEXTOS_META = { vida: 'Vida', trabalho: 'Trabalho' };

export const FORMATOS_META = {
  personalizado: { rotulo: 'Personalizado', frase: 'Um alvo, uma unidade e um prazo. O jeito mais rápido.' },
  smart:         { rotulo: 'SMART',         frase: 'Cinco perguntas que deixam a meta clara.' },
  okr:           { rotulo: 'OKR',           frase: 'Um objetivo, que é a direção, e de 2 a 5 resultados-chave, que são o número.' },
};

export const HORIZONTES = { personalizado: 'Sem horizonte', ano: 'Ano', trimestre: 'Trimestre', mes: 'Mês' };

export const ESTADOS_META = { ativa: 'Ativa', pausada: 'Pausada', concluida: 'Concluída', arquivada: 'Arquivada' };
export const ESTADOS_ABERTOS = ['ativa', 'pausada'];

/** As 8 áreas da roda da vida (a pessoa pode renomear e esconder). */
export const AREAS_RODA = {
  carreira:        'Carreira e trabalho',
  financas:        'Finanças',
  saude:           'Saúde e corpo',
  familia:         'Família',
  relacionamentos: 'Relacionamentos',
  desenvolvimento: 'Desenvolvimento pessoal',
  lazer:           'Lazer e diversão',
  ambiente:        'Ambiente e entorno',
};
export const NOTA_INICIAL = 5;

/** De onde o número pode vir sozinho. */
export const FONTES = {
  tarefas:  { rotulo: 'Tarefas',  frase: 'tarefas concluídas' },
  treinos:  { rotulo: 'Treinos',  frase: 'seus treinos' },
  estudos:  { rotulo: 'Estudos',  frase: 'suas sessões de estudo' },
  financas: { rotulo: 'Finanças', frase: 'seus lançamentos' },
};
export const METRICAS = {
  treinos:  { sessoes: 'treinos', minutos: 'minutos', km: 'km' },
  estudos:  { minutos: 'minutos', horas: 'horas', sessoes: 'sessões' },
  tarefas:  { feitas: 'tarefas' },
  financas: { valor: 'reais' },
};
export const MOVIMENTOS = { saida: 'Saídas', entrada: 'Entradas' };

export const LIMITES_METAS = { abertas: 100, total: 500, resultadosMin: 2, resultadosMax: 5, marcos: 30 };

/* ---------- Datas ---------- */

const doIso = iso => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d); };
const paraIso = ms => new Date(ms).toISOString().slice(0, 10);
export const somarDias = (iso, n) => paraIso(doIso(iso) + n * 864e5);
const diaDaSemana = iso => new Date(doIso(iso)).getUTCDay();   // 0 = domingo
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();   // mes 1..12
const dois = n => String(n).padStart(2, '0');

const MESES_NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/* ---------- Horizontes ---------- */

/** Período do horizonte que contém a data: '2026', '2026-T4', '2026-12' (personalizado: null). */
export function periodoDe(horizonte, iso) {
  const [a, m] = iso.split('-').map(Number);
  if (horizonte === 'ano') return String(a);
  if (horizonte === 'trimestre') return `${a}-T${Math.ceil(m / 3)}`;
  if (horizonte === 'mes') return `${a}-${dois(m)}`;
  return null;
}

/** [primeiro dia, último dia] do período. */
export function intervaloDoPeriodo(horizonte, periodo) {
  const a = Number(periodo.slice(0, 4));
  if (horizonte === 'ano') return [`${a}-01-01`, `${a}-12-31`];
  if (horizonte === 'trimestre') {
    const t = Number(periodo.slice(-1));
    const mi = (t - 1) * 3 + 1;
    return [`${a}-${dois(mi)}-01`, `${a}-${dois(mi + 2)}-${ultimoDia(a, mi + 2)}`];
  }
  const m = Number(periodo.slice(5, 7));
  return [`${a}-${dois(m)}-01`, `${a}-${dois(m)}-${ultimoDia(a, m)}`];
}

/** Prazo que o horizonte sugere: o último dia do período. */
export const prazoDoPeriodo = (horizonte, periodo) => intervaloDoPeriodo(horizonte, periodo)[1];

/** Anda n períodos para frente (ou para trás, com n negativo). */
export function andarPeriodo(horizonte, periodo, n) {
  const a = Number(periodo.slice(0, 4));
  if (horizonte === 'ano') return String(a + n);
  if (horizonte === 'trimestre') {
    const i = a * 4 + Number(periodo.slice(-1)) - 1 + n;
    return `${Math.floor(i / 4)}-T${(i % 4) + 1}`;
  }
  const i = a * 12 + Number(periodo.slice(5, 7)) - 1 + n;
  return `${Math.floor(i / 12)}-${dois((i % 12) + 1)}`;
}

/** "2026", "4º trimestre de 2026", "dezembro de 2026". */
export function rotuloDoPeriodo(horizonte, periodo) {
  if (!periodo) return HORIZONTES.personalizado;
  const a = periodo.slice(0, 4);
  if (horizonte === 'ano') return a;
  if (horizonte === 'trimestre') return `${periodo.slice(-1)}º trimestre de ${a}`;
  return `${MESES_NOMES[Number(periodo.slice(5, 7)) - 1]} de ${a}`;
}

/** "out a dez de 2026" (trimestre), "1 a 31 de dezembro" (mês), "jan a dez" (ano). */
export function trechoDoPeriodo(horizonte, periodo) {
  const [ini, fim] = intervaloDoPeriodo(horizonte, periodo);
  const mi = Number(ini.slice(5, 7)) - 1;
  const mf = Number(fim.slice(5, 7)) - 1;
  if (horizonte === 'mes') return `1 a ${Number(fim.slice(8))} de ${MESES_NOMES[mf]}`;
  return `${MESES_CURTOS[mi]} a ${MESES_CURTOS[mf]} de ${periodo.slice(0, 4)}`;
}

/* ---------- Progresso ---------- */

const fracao = (atual, alvo) => (alvo > 0 ? Math.min(1, Math.max(0, Number(atual) || 0) / Number(alvo)) : 0);

/** Percentual (0 a 100) da meta. OKR: a média dos resultados-chave (cada um vale no máximo 100%). */
export function progressoDaMeta(meta) {
  if (meta.formato === 'okr') {
    const r = meta.resultados ?? [];
    if (!r.length) return 0;
    return Math.round((r.reduce((s, k) => s + fracao(k.atual, k.alvo), 0) / r.length) * 100);
  }
  return Math.round(fracao(meta.atual, meta.alvo) * 100);
}

export const metaCumprida = meta => progressoDaMeta(meta) >= 100;

/* ---------- Revisões ---------- */

/** Segunda-feira da semana da data (a semana da revisão vai de segunda a domingo). */
export function segundaDe(iso) {
  const d = diaDaSemana(iso);
  return somarDias(iso, d === 0 ? -6 : 1 - d);
}

/**
 * Dia em que a revisão da semana (que começa na segunda `inicio`) fica pendente.
 * diaSemana 0 (domingo): o próprio domingo da semana. 1 a 6: esse dia da semana seguinte.
 */
export const pendenteDesdeSemana = (inicio, diaSemana) => somarDias(inicio, diaSemana === 0 ? 6 : 6 + diaSemana);

/** Dia em que a revisão do mês ('2026-11') fica pendente: o último dia ou o dia 1, 5 ou 15 do mês seguinte. */
export function pendenteDesdeMes(periodo, diaMes) {
  const [a, m] = periodo.split('-').map(Number);
  if (diaMes === 'ultimo') return `${periodo}-${ultimoDia(a, m)}`;
  const [na, nm] = m === 12 ? [a + 1, 1] : [a, m + 1];
  return `${na}-${dois(nm)}-${dois(Number(diaMes))}`;
}

/**
 * A revisão que está na vez (a mais recente cujo dia já chegou). Só existe uma
 * de cada tipo: as anteriores não acumulam. → { tipo, periodo, desde }
 */
export function revisaoDaVez(tipo, { dia_semana = 0, dia_mes = 'ultimo' } = {}, hoje) {
  if (tipo === 'semana') {
    let inicio = segundaDe(hoje);
    for (let i = 0; i < 3; i++, inicio = somarDias(inicio, -7)) {
      const desde = pendenteDesdeSemana(inicio, dia_semana);
      if (desde <= hoje) return { tipo, periodo: inicio, desde };
    }
    return null;
  }
  let periodo = hoje.slice(0, 7);
  for (let i = 0; i < 3; i++, periodo = andarPeriodo('mes', periodo, -1)) {
    const desde = pendenteDesdeMes(periodo, dia_mes);
    if (desde <= hoje) return { tipo, periodo, desde };
  }
  return null;
}

/**
 * Situação da revisão da vez, olhando o que já foi gravado:
 * 'pendente' | 'rascunho' | 'adiada' (até adiada_ate) | 'feita' | 'dispensada'.
 */
export function situacaoDaRevisao(daVez, gravadas, hoje) {
  if (!daVez) return null;
  const g = gravadas.find(r => r.tipo === daVez.tipo && r.periodo === daVez.periodo);
  if (!g) return 'pendente';
  if (g.estado === 'adiada' && g.adiada_ate && g.adiada_ate <= hoje) return Object.keys(g.respostas ?? {}).length ? 'rascunho' : 'pendente';
  return g.estado;
}

/** "Semana de 14 a 20/12" ou "Novembro de 2026". */
export function rotuloDaRevisao(tipo, periodo) {
  if (tipo === 'mes') {
    const t = rotuloDoPeriodo('mes', periodo);
    return t[0].toUpperCase() + t.slice(1);
  }
  const fim = somarDias(periodo, 6);
  const [d1, m1] = [Number(periodo.slice(8)), periodo.slice(5, 7)];
  const [d2, m2] = [Number(fim.slice(8)), fim.slice(5, 7)];
  return m1 === m2 ? `Semana de ${d1} a ${d2}/${m2}` : `Semana de ${d1}/${m1} a ${d2}/${m2}`;
}

/** [início, fim] do período revisado (para listar o que andou). */
export const intervaloDaRevisao = (tipo, periodo) =>
  (tipo === 'semana' ? [periodo, somarDias(periodo, 6)] : intervaloDoPeriodo('mes', periodo));

export const DIAS_SEMANA_REVISAO = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const DIAS_MES_REVISAO = {
  ultimo: 'Último dia do mês',
  1: 'Dia 1 do mês seguinte',
  5: 'Dia 5 do mês seguinte',
  15: 'Dia 15 do mês seguinte',
};

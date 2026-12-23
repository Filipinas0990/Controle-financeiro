/* ------------------------------------------------------------------ *
 *  Tarefas: listas, estados, prioridades e limites (API e app)
 *
 *  Os valores aqui são os mesmos dos checks da migração 018.
 * ------------------------------------------------------------------ */

/** Estados na ordem em que aparecem (lista, quadro, filtro). */
export const ESTADOS = {
  triagem:      { rotulo: 'Triagem',      grupo: 'entrada' },
  backlog:      { rotulo: 'Backlog',      grupo: 'aberta' },
  a_fazer:      { rotulo: 'A fazer',      grupo: 'aberta' },
  em_andamento: { rotulo: 'Em andamento', grupo: 'aberta' },
  em_revisao:   { rotulo: 'Em revisão',   grupo: 'aberta' },
  feita:        { rotulo: 'Feita',        grupo: 'fechada' },
  cancelada:    { rotulo: 'Cancelada',    grupo: 'fechada' },
  duplicada:    { rotulo: 'Duplicada',    grupo: 'fechada' },
};

/** Conjuntos de estados de uma lista. Triagem vale nos dois. */
export const CONJUNTOS = {
  enxuto:   { rotulo: 'Enxuto',   estados: ['triagem', 'a_fazer', 'em_andamento', 'feita', 'cancelada'] },
  completo: { rotulo: 'Completo', estados: ['triagem', 'backlog', 'a_fazer', 'em_andamento', 'em_revisao', 'feita', 'cancelada', 'duplicada'] },
};

/** Estado equivalente quando a tarefa vai para uma lista enxuta. */
const NO_ENXUTO = { backlog: 'a_fazer', em_revisao: 'em_andamento', duplicada: 'cancelada' };

export function estadoNoConjunto(estado, conjunto) {
  if (CONJUNTOS[conjunto]?.estados.includes(estado)) return estado;
  return NO_ENXUTO[estado] ?? 'a_fazer';
}

/** Colunas do quadro de uma conta nova: uma por estado, na ordem de sempre. */
export const COLUNAS_PADRAO = CONJUNTOS.completo.estados.map(estado => ({ nome: ESTADOS[estado].rotulo, estado }));

export const ESTADOS_FECHADOS = ['feita', 'cancelada', 'duplicada'];
export const estaFechada = estado => ESTADOS_FECHADOS.includes(estado);

/** Prioridade: 'nenhuma' fica por último ao ordenar. */
export const PRIORIDADES = {
  urgente: { rotulo: 'Urgente', peso: 1 },
  alta:    { rotulo: 'Alta',    peso: 2 },
  media:   { rotulo: 'Média',   peso: 3 },
  baixa:   { rotulo: 'Baixa',   peso: 4 },
  nenhuma: { rotulo: 'Sem prioridade', peso: 5 },
};

export const CONTEXTOS = { vida: 'Vida', trabalho: 'Trabalho' };

export const ESTADOS_PROJETO = {
  ideia:        'Ideia',
  planejado:    'Planejado',
  em_andamento: 'Em andamento',
  pausado:      'Pausado',
  concluido:    'Concluído',
  cancelado:    'Cancelado',
};

export const ESTADOS_INICIATIVA = { planejada: 'Planejada', ativa: 'Ativa', concluida: 'Concluída' };

/** Relações guardadas (a "é bloqueada por" é a mesma "bloqueia", vista do outro lado). */
export const TIPOS_RELACAO = { bloqueia: 'Bloqueia', duplica: 'Duplica', relacionada: 'Relacionada a' };

export const REPETICOES = { nao: 'Não repete', diario: 'Todo dia', semanal: 'Toda semana', mensal: 'Todo mês', anual: 'Todo ano' };

export const LIMITES_TAREFAS = {
  listas: 20,
  tarefas: 2000,          // fora as que estão na lixeira
  projetos: 100,
  marcos: 50,             // por projeto
  iniciativas: 30,
  visoes: 30,
  colunas: 20,            // do quadro
  comentarios: 200,       // por tarefa
  relacoes: 50,           // por tarefa
};

export const DIAS_NA_LIXEIRA = 30;
export const DIAS_DE_ATIVIDADE = 30;

/** Chave de lista: 2 a 5 letras maiúsculas, sem acento. */
export const CHAVE_LISTA = '^[A-Z]{2,5}$';

/** "Trabalho de casa" → "TRA". Sugestão para a chave a partir do nome. */
export function sugerirChave(nome) {
  const letras = String(nome ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z]/g, '').toUpperCase();
  return letras.length >= 2 ? letras.slice(0, 3) : '';
}

/** Próximo prazo de uma tarefa que repete (AAAA-MM-DD). Fim de mês fica no último dia do mês seguinte. */
export function proximoPrazo(iso, repetir) {
  const [a, m, d] = iso.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d));
  if (repetir === 'diario') data.setUTCDate(d + 1);
  else if (repetir === 'semanal') data.setUTCDate(d + 7);
  else if (repetir === 'mensal' || repetir === 'anual') {
    const alvoAno = repetir === 'anual' ? a + 1 : a + (m === 12 ? 1 : 0);
    const alvoMes = repetir === 'anual' ? m - 1 : m % 12;
    const ultimo = new Date(Date.UTC(alvoAno, alvoMes + 1, 0)).getUTCDate();
    return new Date(Date.UTC(alvoAno, alvoMes, Math.min(d, ultimo))).toISOString().slice(0, 10);
  } else return null;
  return data.toISOString().slice(0, 10);
}

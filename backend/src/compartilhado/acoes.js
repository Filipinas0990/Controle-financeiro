import { PRIORIDADES } from './tarefas.js';

/* ------------------------------------------------------------------ *
 *  Ações do assistente fora das finanças (servidor, app e Telegram)
 *
 *  Um cartão do assistente pode misturar lançamentos (itens sem "acao")
 *  com tarefas, compromissos, treinos, estudos e números de metas (item
 *  com acao). Aqui fica o nome de cada uma e o jeito de descrever um
 *  item em texto puro: o cartão do app e o resumo do Telegram usam o
 *  mesmo texto.
 * ------------------------------------------------------------------ */

/** area: a área do menu que precisa estar ligada para o assistente oferecer a ação. */
export const ACOES = {
  tarefa:      { area: 'tarefas', um: 'tarefa',      varios: 'tarefas',      icone: 'tarefas',    emoji: '📝' },
  compromisso: { area: 'agenda',  um: 'compromisso', varios: 'compromissos', icone: 'calendario', emoji: '📅' },
  treino:      { area: 'treinos', um: 'treino',      varios: 'treinos',      icone: 'haltere',    emoji: '💪' },
  estudo:      { area: 'estudos', um: 'estudo',      varios: 'estudos',      icone: 'capelo',     emoji: '📚' },
  meta:        { area: 'metas',   um: 'meta',        varios: 'metas',        icone: 'alvo',       emoji: '🎯' },
};

export const ehAcao = item => !!item && Object.hasOwn(ACOES, item.acao);

const REPETIR = { semana: 'toda semana', mes: 'todo mês', ano: 'todo ano' };
const LEMBRETE = { 15: 'avisa 15 min antes', 60: 'avisa 1 h antes', 1440: 'avisa 1 dia antes' };

const ddmm = iso => `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}`;
const numero = v => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/** Valor de uma meta: em reais quando é dinheiro; senão o número e a unidade. */
export function valorDaMeta(v, { dinheiro = false, unidade = '' } = {}) {
  if (dinheiro) return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return unidade ? `${numero(v)} ${unidade}` : numero(v);
}

/** { titulo, detalhes: ['até 20/12', 'Alta', …] } de um item com acao. */
export function descreverAcao(i) {
  switch (i.acao) {
    case 'tarefa':
      return {
        titulo: i.titulo,
        detalhes: [i.prazo && `até ${ddmm(i.prazo)}`, i.prioridade && i.prioridade !== 'nenhuma' && PRIORIDADES[i.prioridade]?.rotulo, i.lista].filter(Boolean),
      };
    case 'compromisso':
      return {
        titulo: i.titulo,
        detalhes: [`${ddmm(i.data)}${i.hora ? ` às ${i.hora}` : ''}`, i.local, REPETIR[i.repetir], LEMBRETE[i.lembrete]].filter(Boolean),
      };
    case 'treino':
      return {
        titulo: i.nome,
        detalhes: [`${i.duracao_min} min`, i.distancia_km && `${numero(i.distancia_km)} km`, i.esforco && `esforço ${i.esforco}/10`, ddmm(i.data)].filter(Boolean),
      };
    case 'estudo':
      return {
        titulo: i.materia || i.assunto || 'Estudo',
        detalhes: [i.materia && i.assunto, `${i.minutos} min`, ddmm(i.data)].filter(Boolean),
      };
    case 'meta':
      return {
        titulo: i.titulo,
        detalhes: [`${valorDaMeta(i.de, i)} → ${valorDaMeta(i.para, i)}`],
      };
    default:
      return { titulo: String(i.titulo ?? ''), detalhes: [] };
  }
}

/** "1 lançamento, 1 treino e 2 tarefas": o que um cartão tem (só os itens passados). */
export function resumoDosItens(itens) {
  const contagem = new Map();
  for (const i of itens) {
    const chave = ehAcao(i) ? i.acao : 'lancamento';
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }
  const partes = [...contagem].map(([chave, n]) => {
    const nomes = chave === 'lancamento' ? { um: 'lançamento', varios: 'lançamentos' } : ACOES[chave];
    return `${n} ${n === 1 ? nomes.um : nomes.varios}`;
  });
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : (partes[0] ?? '');
}

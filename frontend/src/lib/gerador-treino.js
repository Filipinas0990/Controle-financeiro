import { CATALOGO, GRUPOS } from './exercicios.js';
import { FOCOS } from '../../../backend/src/compartilhado/treinos.js';

/* ------------------------------------------------------------------ *
 *  Gerador de treino por regras
 *
 *  Sem IA e sem rede: tudo roda aqui, com o catálogo do app. As mesmas
 *  respostas no mesmo dia dão o mesmo treino; "trocar" pula para outra
 *  combinação. Usa só o equipamento marcado e deixa de fora o que mexe
 *  com as regiões a poupar (perfil) e com as dores do check-in.
 * ------------------------------------------------------------------ */

export { FOCOS };

/** A ordem dos músculos em cada foco: os compostos (mais pesados) primeiro. */
const ROTEIROS = {
  corpo:    ['quadriceps', 'peito', 'costas', 'posterior', 'ombros', 'gluteos', 'abdomen', 'biceps', 'triceps'],
  superior: ['peito', 'costas', 'ombros', 'costas', 'peito', 'biceps', 'triceps', 'ombros'],
  inferior: ['quadriceps', 'posterior', 'gluteos', 'quadriceps', 'panturrilha', 'abdutores', 'abdomen'],
  empurrar: ['peito', 'ombros', 'peito', 'triceps', 'ombros', 'triceps', 'abdomen'],
  puxar:    ['costas', 'costas', 'biceps', 'ombros', 'trapezio', 'biceps', 'lombar'],
  pernas:   ['quadriceps', 'posterior', 'gluteos', 'quadriceps', 'panturrilha', 'adutores', 'abdomen'],
};

export const TEMPOS = [20, 30, 45, 60];
export const SENSACOES = { leve: 'Disposto', normal: 'Normal', cansado: 'Cansado' };

/** Equipamentos da pergunta do gerador (o peso do corpo entra quando marcado). */
export const EQUIPAMENTOS_GERADOR = ['barra', 'halteres', 'polia', 'maquina', 'elastico', 'kettlebell', 'peso-corporal'];

/** Repetições e descanso pelo objetivo do perfil (sem perfil: o meio-termo de quem está começando). */
const POR_OBJETIVO = {
  forca:           { reps: '5-8',   descanso: 150 },
  massa:           { reps: '8-12',  descanso: 90 },
  saude:           { reps: '10-15', descanso: 60 },
  corrida:         { reps: '10-15', descanso: 60 },
  condicionamento: { reps: '12-15', descanso: 45 },
};
const SEM_OBJETIVO = { reps: '10-12', descanso: 75 };

const NIVEIS_ACEITOS = {
  iniciante:     ['iniciante'],
  intermediario: ['iniciante', 'intermediario'],
  avancado:      ['iniciante', 'intermediario', 'avancado'],
};

const SEGUNDOS_POR_SERIE = 40;
const AQUECIMENTO_MIN = 5;

/** Número estável a partir de um texto (o mesmo texto dá sempre o mesmo número). */
function hash(texto) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Minutos estimados: aquecimento + séries × (execução + descanso). */
export function estimarMinutos(itens) {
  const segundos = itens.reduce((t, i) => t + i.series * (SEGUNDOS_POR_SERIE + (i.descanso_s ?? 60)), 0);
  return Math.round(AQUECIMENTO_MIN + segundos / 60);
}

/**
 * Monta o treino.
 * respostas: { minutos, foco, equipamentos: [], sensacao }
 * contexto:  { nivel, objetivo, poupar: [], dores: [], semente, troca }
 * → { nome, foco, itens: [{ exercicio, nome, grupo, series, reps, descanso_s }], estimado_min, avisos: [] }
 */
export function gerarTreino(respostas, contexto = {}) {
  const { minutos = 45, foco = 'corpo', sensacao = 'normal' } = respostas;
  const equipamentos = respostas.equipamentos?.length ? respostas.equipamentos : ['peso-corporal'];
  const { nivel = null, objetivo = null, poupar = [], dores = [], semente = '', troca = 0 } = contexto;

  const evitar = new Set([...poupar, ...dores]);
  const niveis = NIVEIS_ACEITOS[nivel ?? 'iniciante'];
  const { reps, descanso } = POR_OBJETIVO[objetivo] ?? SEM_OBJETIVO;

  let series = nivel === 'avancado' ? 4 : 3;
  let descansoS = descanso;
  if (sensacao === 'cansado') { series = Math.max(2, series - 1); descansoS += 15; }

  const podeUsar = e => e.categoria === 'musculacao'
    && equipamentos.includes(e.equipamento)
    && niveis.includes(e.nivel)
    && !evitar.has(e.grupo) && !e.auxiliares.some(a => evitar.has(a));

  const avisos = [];
  const usados = new Set();
  const itens = [];
  const roteiro = ROTEIROS[foco] ?? ROTEIROS.corpo;
  const semCandidato = new Set();

  roteiro.forEach((grupo, posicao) => {
    if (evitar.has(grupo)) return;
    // Compostos (com mais músculos auxiliares) primeiro na lista; o hash escolhe entre os melhores.
    const candidatos = CATALOGO.filter(e => e.grupo === grupo && !usados.has(e.id) && podeUsar(e))
      .sort((a, b) => b.auxiliares.length - a.auxiliares.length || a.id.localeCompare(b.id));
    if (!candidatos.length) { semCandidato.add(grupo); return; }
    const faixa = posicao < 2 ? Math.min(3, candidatos.length) : candidatos.length;
    const escolhido = candidatos[hash(`${semente}|${foco}|${posicao}|${troca}`) % faixa];
    usados.add(escolhido.id);
    const tempo = escolhido.medicao === 'tempo';
    itens.push({
      exercicio: escolhido.id, nome: escolhido.nome, grupo: escolhido.grupo,
      series: series + (sensacao === 'leve' && itens.length === 0 ? 1 : 0),
      reps: tempo ? '30-45' : reps, descanso_s: Math.min(600, descansoS),
    });
  });

  // Corta do fim (os isolados) até caber no tempo; nunca menos de 2 exercícios.
  while (itens.length > 2 && estimarMinutos(itens) > minutos) itens.pop();

  const poupados = [...evitar].filter(g => GRUPOS[g]);
  if (poupados.length) avisos.push(`Fora do treino: ${poupados.map(g => GRUPOS[g].toLowerCase()).join(', ')}.`);
  if (semCandidato.size) {
    avisos.push(`Sem exercício com esse equipamento para ${[...semCandidato].map(g => GRUPOS[g].toLowerCase()).join(', ')}.`);
  }
  if (sensacao === 'cansado') avisos.push('Dia cansado: uma série a menos e um pouco mais de descanso.');
  if (!nivel) avisos.push('Sem perfil preenchido: treino pensado para quem está começando.');

  return { nome: `${FOCOS[foco] ?? 'Treino'} · ${minutos} min`, foco, itens, estimado_min: estimarMinutos(itens), avisos };
}

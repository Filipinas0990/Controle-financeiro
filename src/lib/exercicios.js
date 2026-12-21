import { GRUPOS, EQUIPAMENTOS } from '../../api/src/compartilhado/treinos.js';

/* ------------------------------------------------------------------ *
 *  Biblioteca de exercícios prontos
 *
 *  O id é fixo (vai gravado nas fichas e no histórico): para renomear,
 *  mude só o nome. Os exercícios próprios da conta vêm da API e usam o
 *  uuid como id; os dois tipos aparecem juntos na biblioteca.
 * ------------------------------------------------------------------ */

export { GRUPOS, EQUIPAMENTOS };

const ex = (id, nome, grupo, equipamento, secundarios = []) => ({ id, nome, grupo, equipamento, secundarios, pronto: true });

export const CATALOGO = [
  // Peito
  ex('supino-reto-barra', 'Supino reto com barra', 'peito', 'barra', ['triceps', 'ombros']),
  ex('supino-reto-halteres', 'Supino reto com halteres', 'peito', 'halteres', ['triceps', 'ombros']),
  ex('supino-inclinado-barra', 'Supino inclinado com barra', 'peito', 'barra', ['ombros', 'triceps']),
  ex('supino-inclinado-halteres', 'Supino inclinado com halteres', 'peito', 'halteres', ['ombros', 'triceps']),
  ex('supino-declinado', 'Supino declinado', 'peito', 'barra', ['triceps']),
  ex('crucifixo-halteres', 'Crucifixo com halteres', 'peito', 'halteres'),
  ex('crossover', 'Crossover na polia', 'peito', 'polia'),
  ex('peck-deck', 'Voador (peck deck)', 'peito', 'maquina'),
  ex('flexao', 'Flexão de braço', 'peito', 'peso-corporal', ['triceps', 'ombros']),
  // Costas
  ex('puxada-frente', 'Puxada na frente', 'costas', 'polia', ['biceps']),
  ex('barra-fixa', 'Barra fixa', 'costas', 'peso-corporal', ['biceps']),
  ex('remada-curvada', 'Remada curvada com barra', 'costas', 'barra', ['biceps', 'lombar']),
  ex('remada-unilateral', 'Remada unilateral com halter', 'costas', 'halteres', ['biceps']),
  ex('remada-baixa', 'Remada baixa na polia', 'costas', 'polia', ['biceps']),
  ex('remada-maquina', 'Remada na máquina', 'costas', 'maquina', ['biceps']),
  ex('pulldown', 'Pulldown com braço estendido', 'costas', 'polia'),
  // Ombros e trapézio
  ex('desenvolvimento-halteres', 'Desenvolvimento com halteres', 'ombros', 'halteres', ['triceps']),
  ex('desenvolvimento-barra', 'Desenvolvimento militar com barra', 'ombros', 'barra', ['triceps']),
  ex('elevacao-lateral', 'Elevação lateral', 'ombros', 'halteres'),
  ex('elevacao-frontal', 'Elevação frontal', 'ombros', 'halteres'),
  ex('crucifixo-inverso', 'Crucifixo inverso', 'ombros', 'halteres', ['costas']),
  ex('face-pull', 'Face pull na polia', 'ombros', 'polia', ['trapezio']),
  ex('encolhimento', 'Encolhimento com halteres', 'trapezio', 'halteres'),
  // Braços
  ex('rosca-direta', 'Rosca direta com barra', 'biceps', 'barra', ['antebraco']),
  ex('rosca-alternada', 'Rosca alternada com halteres', 'biceps', 'halteres', ['antebraco']),
  ex('rosca-martelo', 'Rosca martelo', 'biceps', 'halteres', ['antebraco']),
  ex('rosca-scott', 'Rosca Scott', 'biceps', 'maquina'),
  ex('triceps-polia', 'Tríceps na polia', 'triceps', 'polia'),
  ex('triceps-corda', 'Tríceps com corda', 'triceps', 'polia'),
  ex('triceps-testa', 'Tríceps testa', 'triceps', 'barra'),
  ex('triceps-frances', 'Tríceps francês com halter', 'triceps', 'halteres'),
  ex('mergulho', 'Mergulho nas paralelas', 'triceps', 'peso-corporal', ['peito', 'ombros']),
  ex('rosca-punho', 'Rosca de punho', 'antebraco', 'barra'),
  // Pernas
  ex('agachamento-livre', 'Agachamento livre', 'quadriceps', 'barra', ['gluteos', 'posterior']),
  ex('agachamento-goblet', 'Agachamento goblet', 'quadriceps', 'kettlebell', ['gluteos']),
  ex('leg-press', 'Leg press', 'quadriceps', 'maquina', ['gluteos']),
  ex('cadeira-extensora', 'Cadeira extensora', 'quadriceps', 'maquina'),
  ex('afundo', 'Afundo com halteres', 'quadriceps', 'halteres', ['gluteos']),
  ex('bulgaro', 'Agachamento búlgaro', 'quadriceps', 'halteres', ['gluteos']),
  ex('hack', 'Agachamento hack', 'quadriceps', 'maquina', ['gluteos']),
  ex('stiff', 'Stiff', 'posterior', 'barra', ['gluteos', 'lombar']),
  ex('mesa-flexora', 'Mesa flexora', 'posterior', 'maquina'),
  ex('cadeira-flexora', 'Cadeira flexora', 'posterior', 'maquina'),
  ex('levantamento-terra', 'Levantamento terra', 'posterior', 'barra', ['costas', 'gluteos', 'lombar']),
  ex('elevacao-pelvica', 'Elevação pélvica', 'gluteos', 'barra', ['posterior']),
  ex('abducao', 'Cadeira abdutora', 'gluteos', 'maquina'),
  ex('gluteo-polia', 'Glúteo na polia', 'gluteos', 'polia'),
  ex('panturrilha-em-pe', 'Panturrilha em pé', 'panturrilha', 'maquina'),
  ex('panturrilha-sentado', 'Panturrilha sentado', 'panturrilha', 'maquina'),
  // Abdômen e lombar
  ex('prancha', 'Prancha (reps = segundos)', 'abdomen', 'peso-corporal'),
  ex('abdominal-supra', 'Abdominal supra', 'abdomen', 'peso-corporal'),
  ex('abdominal-infra', 'Abdominal infra', 'abdomen', 'peso-corporal'),
  ex('abdominal-polia', 'Abdominal na polia', 'abdomen', 'polia'),
  ex('elevacao-pernas', 'Elevação de pernas', 'abdomen', 'peso-corporal'),
  ex('extensao-lombar', 'Extensão lombar (banco romano)', 'lombar', 'peso-corporal', ['gluteos']),
  // Corpo todo
  ex('burpee', 'Burpee', 'corpo-todo', 'peso-corporal'),
  ex('kettlebell-swing', 'Kettlebell swing', 'corpo-todo', 'kettlebell', ['gluteos', 'posterior']),
  ex('thruster', 'Thruster', 'corpo-todo', 'barra', ['quadriceps', 'ombros']),
];

const POR_ID = new Map(CATALOGO.map(e => [e.id, e]));

/** Biblioteca completa: prontos + próprios (os próprios primeiro dentro de cada grupo). */
export function biblioteca(proprios = []) {
  const meus = proprios.map(e => ({ ...e, secundarios: [], pronto: false }));
  return [...meus, ...CATALOGO];
}

/** Acha pelo id (pronto ou próprio). Exercício apagado: null (o histórico usa o nome guardado). */
export function acharExercicio(id, proprios = []) {
  return POR_ID.get(id) ?? proprios.find(e => e.id === id) ?? null;
}

/** Busca sem acento e sem diferença de maiúsculas, por nome ou grupo. */
export function filtrarExercicios(lista, { texto = '', grupo = '' } = {}) {
  const limpar = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = limpar(texto.trim());
  return lista.filter(e => (!grupo || e.grupo === grupo)
    && (!q || limpar(e.nome).includes(q) || limpar(GRUPOS[e.grupo] ?? '').includes(q)));
}

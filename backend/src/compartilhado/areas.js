/* ------------------------------------------------------------------ *
 *  Áreas do menu que cada conta pode ligar ou desligar
 *
 *  Visão geral e Ajustes ficam sempre. Desligar uma área só a tira do
 *  menu: nada é apagado e o link direto continua abrindo.
 *  A conta guarda as desligadas (usuarios.areas_ocultas); área nova
 *  que entrar no app aparece ligada.
 * ------------------------------------------------------------------ */

export const GRUPOS_AREAS = {
  financas:    'Finanças',
  organizacao: 'Organização',
  vida:        'Corpo e mente',
};

export const AREAS = {
  transacoes: { rotulo: 'Transações',    grupo: 'financas',    descricao: 'Entradas, saídas, cartões e o botão de nova transação' },
  limites:    { rotulo: 'Limites',       grupo: 'financas',    descricao: 'Teto de gastos do mês por categoria' },
  projecoes:  { rotulo: 'Projeções',     grupo: 'financas',    descricao: 'Como o saldo fica nos próximos meses' },
  relatorios: { rotulo: 'Relatórios',    grupo: 'financas',    descricao: 'Para onde o dinheiro foi' },
  agenda:     { rotulo: 'Agenda',        grupo: 'organizacao', descricao: 'Compromissos e lembretes' },
  tarefas:    { rotulo: 'Tarefas',       grupo: 'organizacao', descricao: 'Listas, projetos e roteiro do que fazer' },
  metas:      { rotulo: 'Metas',         grupo: 'organizacao', descricao: 'Alvos com prazo, roda da vida e revisões' },
  assistente: { rotulo: 'Assistente IA', grupo: 'organizacao', descricao: 'Conversa com a IA e leitura de extratos' },
  treinos:    { rotulo: 'Treinos',       grupo: 'vida',        descricao: 'Fichas, treino ao vivo e evolução' },
  estudos:    { rotulo: 'Estudos',       grupo: 'vida',        descricao: 'Foco, cartões de revisão e matérias' },
};

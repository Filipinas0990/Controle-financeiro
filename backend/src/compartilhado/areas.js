/* ------------------------------------------------------------------ *
 *  Áreas do menu que cada conta pode ligar ou desligar
 *
 *  Visão geral e Ajustes ficam sempre. Desligar uma área só a tira do
 *  menu: nada é apagado e o link direto continua abrindo.
 *  A conta guarda as desligadas (usuarios.areas_ocultas); área nova
 *  que entrar no app aparece ligada.
 *  Área com so: 'empresa' ou 'pessoal' só existe nesse tipo de conta.
 * ------------------------------------------------------------------ */

export const GRUPOS_AREAS = {
  empresa:     'Empresa',
  financas:    'Finanças',
  organizacao: 'Organização',
  vida:        'Corpo e mente',
};

export const AREAS = {
  transacoes: { rotulo: 'Transações',    grupo: 'financas',    descricao: 'Entradas, saídas, cartões e o botão de nova transação' },
  projecoes:  { rotulo: 'Projeções',     grupo: 'financas',    descricao: 'Como o saldo fica nos próximos meses' },
  relatorios: { rotulo: 'Relatórios',    grupo: 'financas', so: 'pessoal', descricao: 'Para onde o dinheiro foi' },
  lojas:      { rotulo: 'Lojas',          grupo: 'empresa', so: 'empresa', descricao: 'Lucro ou prejuízo de cada loja e fechamento do mês' },
  dre:        { rotulo: 'DRE',            grupo: 'empresa', so: 'empresa', descricao: 'Resultado do mês e ponto de equilíbrio' },
  caixa:      { rotulo: 'Fluxo de caixa', grupo: 'empresa', so: 'empresa', descricao: 'O que entrou e saiu, e os próximos 6 meses' },
  vendas:     { rotulo: 'Vendas',         grupo: 'empresa', so: 'empresa', descricao: 'Vendas à mão, por planilha ou direto do PDV' },
  clientes:   { rotulo: 'Clientes',       grupo: 'empresa', so: 'empresa', descricao: 'Cadastro e quanto cada um comprou' },
  equipe:     { rotulo: 'Equipe',         grupo: 'empresa', so: 'empresa', descricao: 'Comissões, metas, bônus, ranking e 13º' },
  agenda:     { rotulo: 'Agenda',        grupo: 'organizacao', descricao: 'Compromissos e lembretes' },
  tarefas:    { rotulo: 'Tarefas',       grupo: 'organizacao', descricao: 'Listas, projetos e roteiro do que fazer' },
  metas:      { rotulo: 'Metas',         grupo: 'organizacao', so: 'pessoal', descricao: 'Alvos com prazo, roda da vida e revisões' },
  assistente: { rotulo: 'Assistente IA', grupo: 'organizacao', descricao: 'Conversa com a IA e leitura de extratos' },
  treinos:    { rotulo: 'Treinos',       grupo: 'vida', so: 'pessoal', descricao: 'Fichas, treino ao vivo e evolução' },
  estudos:    { rotulo: 'Estudos',       grupo: 'vida', so: 'pessoal', descricao: 'Foco, cartões de revisão e matérias' },
};

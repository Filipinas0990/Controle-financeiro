/* ------------------------------------------------------------------ *
 *  Categorias prontas: compartilhadas entre a API e a tela
 *
 *  A tela (src/lib/categorias.js) junta estas com o que a pessoa mudou;
 *  a API (src/categorias-conta.js) faz o mesmo para dar à IA as categorias
 *  visíveis da conta. Só dados aqui, sem dependências.
 *
 *  A ordem das cores é fixa e validada para daltonismo (pares vizinhos
 *  distinguíveis, no tema claro e no escuro). A cor acompanha a categoria, nunca a posição no ranking.
 * ------------------------------------------------------------------ */

export const P = ['#3f7fe0', '#d9692b', '#0e9fae', '#c4415f', '#b08400', '#d4508f', '#8a6ee8', '#3d9b6d'];
export const COR_NEUTRA     = '#a3abb8';

/* Ícone de cada categoria pelo id (desenhos em src/componentes/icones.js). */
export const ICONE_CATEGORIA = {
  // despesas pessoais
  moradia: 'casa', alimentacao: 'talheres', compras: 'sacola', saude: 'saude', transporte: 'carro',
  contas: 'fatura', lazer: 'ingresso', educacao: 'livro', outros: 'etiqueta',
  // despesas da empresa
  fornecedores: 'caixa', impostos: 'percentual', folha: 'pessoas', estrutura: 'predio',
  marketing: 'megafone', software: 'monitor', servicos: 'maleta', taxas: 'banco',
  // receitas
  salario: 'carteira', freelance: 'maleta', investimentos: 'projecoes', reembolso: 'repetir',
  vendas: 'sacola', aportes: 'banco',
};
export const ICONE_PADRAO = 'etiqueta';

const cat = (id, rotulo, cor, palavras = []) => ({ id, rotulo, cor, palavras, icone: ICONE_CATEGORIA[id] || ICONE_PADRAO });

export const CATEGORIAS = {
  pessoal: {
    saida: [
      cat('moradia',     'Moradia',      P[0], ['aluguel', 'condominio', 'iptu', 'luz', 'energia', 'agua', 'gas', 'reforma']),
      cat('alimentacao', 'Alimentação',  P[1], ['mercado', 'supermercado', 'restaurante', 'ifood', 'padaria', 'lanche', 'almoco', 'jantar', 'feira', 'acougue', 'cafe']),
      cat('compras',     'Compras',      P[2], ['shopping', 'roupa', 'amazon', 'shopee', 'loja', 'presente', 'compras']),
      cat('saude',       'Saúde',        P[3], ['farmacia', 'remedio', 'medico', 'consulta', 'plano de saude', 'dentista', 'academia', 'exame', 'terapia']),
      cat('transporte',  'Transporte',   P[4], ['uber', 'combustivel', 'gasolina', 'etanol', 'onibus', 'metro', 'estacionamento', 'pedagio', 'ipva', 'oficina', 'taxi']),
      cat('contas',      'Contas e assinaturas', P[5], ['internet', 'celular', 'telefone', 'netflix', 'spotify', 'assinatura', 'streaming', 'fatura', 'seguro']),
      cat('lazer',       'Lazer',        P[6], ['cinema', 'viagem', 'show', 'bar', 'passeio', 'jogo', 'hotel', 'ingresso']),
      cat('educacao',    'Educação',     P[7], ['curso', 'faculdade', 'escola', 'livro', 'mensalidade', 'material']),
      cat('outros',      'Outros',       COR_NEUTRA),
    ],
    entrada: [
      cat('salario',       'Salário',       P[0], ['salario', 'pagamento', 'holerite', 'adiantamento', '13']),
      cat('freelance',     'Freelance',     P[1], ['freela', 'freelance', 'projeto', 'job', 'servico']),
      cat('investimentos', 'Investimentos', P[2], ['dividendo', 'rendimento', 'juros', 'investimento', 'cdb', 'tesouro']),
      cat('reembolso',     'Reembolso',     P[3], ['reembolso', 'devolucao', 'estorno', 'pix de']),
      cat('outros',        'Outros',        COR_NEUTRA),
    ],
  },
  empresa: {
    saida: [
      cat('fornecedores', 'Fornecedores',         P[0], ['fornecedor', 'materia', 'estoque', 'insumo', 'mercadoria']),
      cat('impostos',     'Impostos',             P[1], ['das', 'imposto', 'simples', 'iss', 'icms', 'inss', 'darf', 'tributo']),
      cat('folha',        'Folha e pró-labore',   P[2], ['folha', 'salario', 'pro-labore', 'pro labore', 'prolabore', 'fgts', 'beneficio']),
      cat('estrutura',    'Aluguel e estrutura',  P[3], ['aluguel', 'sala', 'energia', 'luz', 'agua', 'condominio', 'limpeza']),
      cat('marketing',    'Marketing',            P[4], ['anuncio', 'ads', 'marketing', 'propaganda', 'impulsionamento']),
      cat('software',     'Software e ferramentas', P[5], ['software', 'sistema', 'assinatura', 'licenca', 'hospedagem', 'dominio', 'saas']),
      cat('servicos',     'Serviços terceirizados', P[6], ['contador', 'contabilidade', 'advogado', 'consultoria', 'freelancer', 'terceirizado']),
      cat('taxas',        'Taxas bancárias',      P[7], ['tarifa', 'taxa', 'maquininha', 'banco', 'iof']),
      cat('outros',       'Outros',               COR_NEUTRA),
    ],
    entrada: [
      cat('vendas',   'Vendas',            P[0], ['venda', 'pedido', 'loja']),
      cat('servicos', 'Serviços prestados', P[1], ['servico', 'consultoria', 'projeto', 'contrato', 'mensalidade']),
      cat('aportes',  'Aportes',           P[2], ['aporte', 'emprestimo', 'investimento']),
      cat('outros',   'Outros',            COR_NEUTRA),
    ],
  },
};

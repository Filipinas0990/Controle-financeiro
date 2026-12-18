import { semAcento, capitalizar } from './formato.js';

/* ------------------------------------------------------------------ *
 *  Categorias
 *
 *  A ordem das cores é fixa e validada para daltonismo (pares vizinhos
 *  distinguíveis). A cor acompanha a categoria, nunca a posição no ranking.
 *  O que fica de fora vai para "Outros", em cinza.
 * ------------------------------------------------------------------ */

const P = ['#0047ba', '#ec7a3c', '#38bdf8', '#e0a100', '#7a5ce6', '#9f1239', '#a8561c', '#e0609a'];
export const COR_NEUTRA     = '#a3abb8';
export const COR_SEM_CATEG  = '#cfd5df';
// Par receitas/despesas: os mesmos dois primeiros tons, que passam juntos no teste de daltonismo.
export const COR_RECEITA    = P[0];
export const COR_DESPESA    = P[1];

/* Ícone de cada categoria pelo id (desenhos em componentes/icones.js). */
const ICONE_CATEGORIA = {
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
const ICONE_PADRAO = 'etiqueta';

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

const SEM_CATEGORIA = { id: '', rotulo: 'Sem categoria', cor: COR_SEM_CATEG, palavras: [], icone: ICONE_PADRAO };

export function categoriasDe(contexto, tipo) {
  return CATEGORIAS[contexto]?.[tipo] || [];
}

export function infoCategoria(id, contexto, tipo) {
  if (!id) return SEM_CATEGORIA;
  const achar = lista => lista.find(c => c.id === id);
  return achar(categoriasDe(contexto, tipo))
      || achar([...categoriasDe(contexto, 'saida'), ...categoriasDe(contexto, 'entrada')])
      || { id, rotulo: capitalizar(id), cor: COR_NEUTRA, palavras: [], icone: ICONE_PADRAO };
}

/** Sugere a categoria pela descrição ("Supermercado" → Alimentação). */
export function sugerirCategoria(descricao, contexto, tipo) {
  const texto = ` ${semAcento(String(descricao).toLowerCase())} `;
  if (texto.trim().length < 3) return null;
  return categoriasDe(contexto, tipo).find(c => c.palavras.some(p => texto.includes(` ${p}`)))?.id || null;
}

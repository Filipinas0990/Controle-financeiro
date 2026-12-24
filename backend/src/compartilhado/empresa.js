import { chaveDoIso } from './meses.js';

/* ------------------------------------------------------------------ *
 *  Contas da empresa: compartilhadas entre a API (assistente) e a tela
 *
 *  Só JavaScript puro. Entrada de quase tudo: lançamentos no formato
 *    { tipo, categoria, valor, chave, loja_id }
 *  valor = o que conta (valor_restante); chave = mês (ano * 12 + mês).
 *
 *  O DRE é gerencial: entra pago e pendente, no mês da data de cada um.
 *  Aportes e empréstimos entram no caixa, mas não são resultado.
 * ------------------------------------------------------------------ */

export const CARGOS = { vendedor: 'Vendedor(a)', gerente: 'Gerente', caixa: 'Caixa', outro: 'Outro' };
export const REGIMES = { mei: 'MEI', simples: 'Simples Nacional', presumido: 'Lucro Presumido', real: 'Lucro Real' };
export const PAGAMENTOS = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito', boleto: 'Boleto', outro: 'Outro' };
export const LIMITES_EMPRESA = { lojas: 200, equipe: 1000, clientes: 20_000, integracoes: 20 };

/* ---------- DRE ---------- */

const GRUPO_SAIDA = { impostos: 'impostos', fornecedores: 'custos', taxas: 'financeiras' };

/** Linha do DRE de um lançamento: sai da categoria, sem ninguém classificar nada. null = fora do DRE. */
export function grupoDre(tipo, categoria) {
  if (tipo === 'entrada') return categoria === 'aportes' ? null : 'receitas';
  return GRUPO_SAIDA[categoria] ?? 'operacionais';
}

export function montarDre(lancamentos) {
  const grupos = { receitas: new Map(), impostos: new Map(), custos: new Map(), operacionais: new Map(), financeiras: new Map() };
  let aportes = 0;
  for (const l of lancamentos) {
    const grupo = grupoDre(l.tipo, l.categoria);
    if (!grupo) { aportes += l.valor; continue; }
    const id = l.categoria || '';
    grupos[grupo].set(id, (grupos[grupo].get(id) ?? 0) + l.valor);
  }
  const soma = g => [...grupos[g].values()].reduce((a, v) => a + v, 0);
  const receita = soma('receitas'), impostos = soma('impostos'), custos = soma('custos');
  const operacionais = soma('operacionais'), financeiras = soma('financeiras');
  const resultado = receita - impostos - custos - operacionais - financeiras;
  const detalhes = Object.fromEntries(Object.entries(grupos).map(([g, mapa]) =>
    [g, [...mapa].map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor)]));
  return {
    receita, impostos, receitaLiquida: receita - impostos, custos, lucroBruto: receita - impostos - custos,
    operacionais, resultadoOperacional: receita - impostos - custos - operacionais, financeiras, resultado,
    margem: receita > 0 ? (resultado / receita) * 100 : null,
    despesas: impostos + custos + operacionais + financeiras,
    aportes, detalhes,
  };
}

/**
 * Quanto precisa vender para se pagar. Impostos, fornecedores e taxas crescem
 * com a venda (variáveis); o resto é fixo. ponto null = cada venda já dá
 * prejuízo (ou não houve venda): vender mais não resolve.
 */
export function pontoDeEquilibrio(dre) {
  const fixos = dre.operacionais;
  const variaveis = dre.impostos + dre.custos + dre.financeiras;
  const indice = dre.receita > 0 ? (dre.receita - variaveis) / dre.receita : null;
  const ponto = indice > 0 ? fixos / indice : null;
  return { fixos, variaveis, indice, ponto, falta: ponto == null ? null : Math.max(0, ponto - dre.receita) };
}

/* ---------- Lojas ---------- */

function agrupar(lista, chaveDe) {
  const mapa = new Map();
  for (const item of lista) {
    const k = chaveDe(item);
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(item);
  }
  return mapa;
}

/**
 * Resultado de cada loja. A despesa sem loja é dividida mês a mês: pelo
 * faturamento do mês (ou por igual, se escolhido ou se ninguém vendeu).
 * Receita sem loja não dá para dividir: volta em semLoja, para avisar.
 */
export function resultadoPorLoja(lancamentos, lojas, { rateio = 'faturamento' } = {}) {
  const conhecidas = new Set(lojas.map(l => l.id));
  const porLoja = new Map(lojas.map(l => [l.id, { proprios: [], rateados: [] }]));
  let semLoja = 0;

  for (const [chave, doMes] of agrupar(lancamentos, l => l.chave)) {
    const receita = new Map();
    const comuns = [];
    for (const l of doMes) {
      if (conhecidas.has(l.loja_id)) {
        porLoja.get(l.loja_id).proprios.push(l);
        if (grupoDre(l.tipo, l.categoria) === 'receitas') receita.set(l.loja_id, (receita.get(l.loja_id) ?? 0) + l.valor);
      } else if (l.tipo === 'saida') comuns.push(l);
      else if (grupoDre(l.tipo, l.categoria)) semLoja += l.valor;
    }
    if (!comuns.length) continue;
    // Loja desativada só entra na divisão dos meses em que teve movimento.
    const comMovimento = new Set(doMes.map(l => l.loja_id));
    const participam = lojas.filter(l => l.ativa !== false || comMovimento.has(l.id));
    const total = [...receita.values()].reduce((a, v) => a + v, 0);
    for (const loja of participam) {
      const peso = rateio === 'igual' || total <= 0 ? 1 / participam.length : (receita.get(loja.id) ?? 0) / total;
      if (peso <= 0) continue;
      for (const l of comuns) porLoja.get(loja.id).rateados.push({ ...l, chave, loja_id: loja.id, valor: l.valor * peso });
    }
  }

  const resultado = lojas.map((loja) => {
    const { proprios, rateados } = porLoja.get(loja.id);
    const todos = [...proprios, ...rateados];
    const dre = montarDre(todos);
    return {
      loja, dre, equilibrio: pontoDeEquilibrio(dre),
      rateado: rateados.reduce((a, l) => a + l.valor, 0),
      porMes: new Map([...agrupar(todos, l => l.chave)].map(([k, ls]) => [k, montarDre(ls)])),
    };
  });
  return { lojas: resultado, semLoja };
}

/** Quantos meses seguidos, terminando em `chave`, a loja fechou no prejuízo. */
export function mesesNoVermelho(porMes, chave) {
  let n = 0;
  while (porMes.get(chave - n)?.resultado < -0.005) n++;
  return n;
}

const DICAS = {
  fornecedores: 'Renegocie com fornecedores e reveja o preço dos itens de menor margem.',
  folha: 'Compare a escala com o movimento de cada horário antes de repor vagas.',
  estrutura: 'Renegocie o aluguel e confira os contratos de energia e serviços do ponto.',
  marketing: 'Corte os anúncios que não trazem venda e concentre no que dá retorno.',
  impostos: 'Peça ao contador para rever o enquadramento e os créditos.',
  taxas: 'Compare as taxas da maquininha e incentive o Pix.',
  software: 'Cancele sistemas pouco usados ou repetidos.',
  servicos: 'Reveja os contratos de terceiros: escopo e preço.',
};
const DICA_GERAL = 'Abra os lançamentos dessa categoria e veja o que dá para cortar ou adiar.';

/**
 * Lojas no prejuízo em `chave`: há quantos meses, as despesas que mais pesam
 * (com a média das outras lojas, em % da receita) e o que fazer.
 */
export function diagnosticarLojas(lojas, chave) {
  const doMes = lojas.map(l => ({ ...l, mes: l.porMes.get(chave) })).filter(l => l.mes);
  const gastos = dre => ['impostos', 'custos', 'operacionais', 'financeiras'].flatMap(g => dre.detalhes[g]);
  const peso = (dre, categoria) => (dre.receita > 0 ? ((gastos(dre).find(d => d.categoria === categoria)?.valor ?? 0) / dre.receita) * 100 : null);

  return doMes.filter(l => l.mes.resultado < -0.005).map((l) => {
    const outras = doMes.filter(o => o !== l && o.mes.receita > 0);
    const pesam = gastos(l.mes).sort((a, b) => b.valor - a.valor).slice(0, 3).map(({ categoria, valor }) => ({
      categoria, valor,
      pct: peso(l.mes, categoria),
      pctOutras: outras.length ? outras.reduce((a, o) => a + peso(o.mes, categoria), 0) / outras.length : null,
    }));
    const eq = pontoDeEquilibrio(l.mes);
    const sugestoes = [];
    if (l.mes.receita <= 0) sugestoes.push('Não houve venda no mês: confira se as receitas foram lançadas nesta loja.');
    else if (eq.ponto == null) sugestoes.push('Cada venda já sai no prejuízo: acerte preço e custo antes de tentar vender mais.');
    // Primeiro o que está acima das outras lojas; sem isso, a maior despesa.
    const acima = pesam.filter(p => p.pct != null && p.pctOutras != null && p.pct > p.pctOutras + 3);
    for (const p of (acima.length ? acima : pesam.slice(0, 1))) sugestoes.push(DICAS[p.categoria] ?? DICA_GERAL);
    return {
      loja: l.loja, resultado: l.mes.resultado, receita: l.mes.receita, rateado: l.rateado,
      meses: mesesNoVermelho(l.porMes, chave), pesam, falta: eq.falta, sugestoes: [...new Set(sugestoes)],
    };
  }).sort((a, b) => a.resultado - b.resultado);
}

/* ---------- Previsão ---------- */

const AMORTECER = 0.8;   // a tendência perde força a cada mês: ninguém cresce em linha reta

/** Projeta uma série: média dos 3 últimos meses + a tendência dos 6 últimos, amortecida. */
export function projetar(valores, meses = 6) {
  const serie = valores.slice(-6);
  const n = serie.length;
  if (!n) return Array(meses).fill(0);
  const recentes = serie.slice(-3);
  const base = recentes.reduce((a, v) => a + v, 0) / recentes.length;
  let inclinacao = 0;
  if (n >= 3) {
    const mx = (n - 1) / 2;
    const my = serie.reduce((a, v) => a + v, 0) / n;
    const cima = serie.reduce((a, v, i) => a + (i - mx) * (v - my), 0);
    const baixo = serie.reduce((a, _, i) => a + (i - mx) ** 2, 0);
    // Um mês fora da curva não pode dobrar a previsão: no máximo 10% da base por mês.
    inclinacao = Math.max(-0.1 * base, Math.min(0.1 * base, cima / baixo));
  }
  let acumulado = 0;
  return Array.from({ length: meses }, (_, i) => {
    acumulado += inclinacao * AMORTECER ** i;
    return Math.max(0, base + acumulado);
  });
}

/**
 * Os próximos meses depois de `chave` (o mês aberto, que não entra no
 * histórico por ainda estar em andamento). null com menos de 2 meses de
 * histórico. A despesa já lançada para um mês futuro é o piso dele.
 */
export function preverMeses(lancamentos, chave, meses = 6) {
  const doDre = lancamentos.filter(l => grupoDre(l.tipo, l.categoria));
  const passados = doDre.filter(l => l.chave < chave && l.chave >= chave - 6);
  if (!passados.length) return null;
  const inicio = Math.min(...passados.map(l => l.chave));
  const quantos = chave - inicio;
  if (quantos < 2) return null;

  const idDe = l => (l.tipo === 'entrada' ? '+' : `-${l.categoria || ''}`);   // receitas juntas; despesas por categoria
  const series = new Map();
  for (const l of passados) {
    const id = idDe(l);
    if (!series.has(id)) series.set(id, Array(quantos).fill(0));
    series.get(id)[l.chave - inicio] += l.valor;
  }
  const lancado = new Map();
  for (const l of doDre) {
    if (l.chave <= chave || l.chave > chave + meses) continue;
    const id = `${idDe(l)}@${l.chave}`;
    lancado.set(id, (lancado.get(id) ?? 0) + l.valor);
    if (!series.has(idDe(l))) series.set(idDe(l), Array(quantos).fill(0));
  }

  const media = serie => { const r = serie.slice(-3); return r.reduce((a, v) => a + v, 0) / r.length; };
  const projecoes = new Map([...series].map(([id, serie]) => [id, projetar(serie, meses)
    .map((v, i) => Math.max(v, lancado.get(`${id}@${chave + 1 + i}`) ?? 0))]));

  const linhas = Array.from({ length: meses }, (_, i) => {
    let receitas = 0, despesas = 0;
    for (const [id, valores] of projecoes) if (id === '+') receitas += valores[i]; else despesas += valores[i];
    return { chave: chave + 1 + i, receitas, despesas, resultado: receitas - despesas };
  });

  const baseReceitas = series.has('+') ? media(series.get('+')) : 0;
  const baseDespesas = [...series].filter(([id]) => id !== '+').reduce((a, [, s]) => a + media(s), 0);
  const base = { receitas: baseReceitas, despesas: baseDespesas, resultado: baseReceitas - baseDespesas };

  // O que muda, em média por mês, contra os últimos 3 meses. Positivo ajuda o resultado.
  const efeitos = [...projecoes].map(([id, valores]) => {
    const diferenca = valores.reduce((a, v) => a + v, 0) / meses - media(series.get(id));
    return { tipo: id === '+' ? 'entrada' : 'saida', categoria: id === '+' ? '' : id.slice(1), efeito: id === '+' ? diferenca : -diferenca };
  }).filter(e => Math.abs(e.efeito) >= 1).sort((a, b) => a.efeito - b.efeito);

  const total = linhas.reduce((a, l) => a + l.resultado, 0);
  const mediaPrevista = total / meses;
  const despesaMensal = linhas.reduce((a, l) => a + l.despesas, 0) / meses;
  const variacao = mediaPrevista - base.resultado;
  const folga = Math.max(1, Math.abs(base.resultado) * 0.03);
  const tendencia = variacao < -folga ? 'queda' : variacao > folga ? 'crescimento' : 'estavel';
  return {
    linhas, base, tendencia, variacao, total, historico: quantos, efeitos,
    // Ajuste por mês: para sair do prejuízo ou, no azul, para manter o resultado de hoje.
    ajuste: mediaPrevista < 0 ? -mediaPrevista : tendencia === 'queda' ? -variacao : 0,
    // Livre para retirar ou investir: a sobra dos meses menos uma reserva de um mês de despesas.
    reserva: despesaMensal,
    disponivel: Math.max(0, total - despesaMensal),
  };
}

/* ---------- Equipe ---------- */

/** Total vendido que conta para a pessoa num mês. resumo: [{ mes: 'AAAA-MM', loja_id, vendedor_id, total }] */
export function vendasDaPessoa(pessoa, resumo, mes) {
  return resumo.filter(r => r.mes === mes && (pessoa.comissao_de === 'loja'
    ? (!pessoa.loja_id || r.loja_id === pessoa.loja_id)
    : r.vendedor_id === pessoa.id)).reduce((a, r) => a + r.total, 0);
}

const centavos = v => Math.round((v + Number.EPSILON) * 100) / 100;

/** Pagamento de uma pessoa no mês: salário + comissão + bônus (se bateu a meta). */
export function pagamentoDoMes(pessoa, resumo, mes) {
  const vendido = vendasDaPessoa(pessoa, resumo, mes);
  const comissao = centavos(vendido * Number(pessoa.comissao_pct || 0) / 100);
  const meta = Number(pessoa.meta) || 0;
  const bateu = meta > 0 && vendido >= meta;
  const bonus = bateu ? Number(pessoa.bonus || 0) : 0;
  const salario = Number(pessoa.salario || 0);
  return { vendido, comissao, bonus, salario, meta, bateu, pctMeta: meta ? (vendido / meta) * 100 : null, total: centavos(salario + comissao + bonus) };
}

/** Meses do ano que contam para o 13º até `mes` (1–12): 15 dias ou mais de trabalho no mês. */
export function mesesTrabalhados(admissao, ano, ate = 12) {
  if (!admissao) return ate;
  const [a, m, d] = String(admissao).slice(0, 10).split('-').map(Number);
  if (a > ano) return 0;
  if (a < ano) return ate;
  const diasNoMes = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const primeiro = diasNoMes - d + 1 >= 15 ? m : m + 1;
  return Math.max(0, ate - primeiro + 1);
}

/** 13º até o mês: (salário + média de comissões e bônus dos meses trabalhados) × meses ÷ 12. */
export function decimoTerceiro(pessoa, resumo, ano, ate = 12) {
  const meses = mesesTrabalhados(pessoa.admissao, ano, ate);
  if (!meses) return { meses: 0, media: 0, valor: 0 };
  let variavel = 0;
  for (let m = ate - meses + 1; m <= ate; m++) {
    const p = pagamentoDoMes(pessoa, resumo, `${ano}-${String(m).padStart(2, '0')}`);
    variavel += p.comissao + p.bonus;
  }
  const media = variavel / meses;
  return { meses, media: centavos(media), valor: centavos((Number(pessoa.salario || 0) + media) * meses / 12) };
}

/* ---------- Vendas de qualquer PDV ---------- */

/* Nomes que cada sistema usa para o mesmo campo (sem acento, espaço nem símbolo). */
const APELIDOS = {
  codigo:    ['codigo', 'codigovenda', 'numero', 'numerovenda', 'numvenda', 'nvenda', 'idvenda', 'vendaid', 'venda', 'pedido', 'numeropedido', 'cupom', 'nfce', 'id', 'saleid', 'orderid', 'code', 'number'],
  data:      ['data', 'datavenda', 'datadavenda', 'dataemissao', 'emissao', 'datahora', 'dtvenda', 'date', 'saledate', 'createdat', 'criadoem'],
  valor:     ['valor', 'valortotal', 'total', 'totalvenda', 'valorvenda', 'valorliquido', 'totalliquido', 'vltotal', 'amount', 'totalamount', 'price'],
  loja:      ['loja', 'nomeloja', 'filial', 'unidade', 'estabelecimento', 'store', 'storename', 'branch'],
  vendedor:  ['vendedor', 'nomevendedor', 'vendedora', 'atendente', 'operador', 'funcionario', 'seller', 'salesperson'],
  cliente:   ['cliente', 'nomecliente', 'consumidor', 'customer', 'customername'],
  documento: ['documento', 'cpf', 'cnpj', 'cpfcnpj', 'documentocliente', 'cpfcliente', 'customerdocument'],
  pagamento: ['pagamento', 'formapagamento', 'formadepagamento', 'meiopagamento', 'tipopagamento', 'payment', 'paymentmethod'],
  situacao:  ['situacao', 'status', 'statusvenda', 'state'],
  descricao: ['descricao', 'observacao', 'obs', 'produtos', 'description', 'note'],
};
const CAMPO_DE = new Map(Object.entries(APELIDOS).flatMap(([campo, nomes]) => nomes.map((n, i) => [n, { campo, ordem: i }])));
export const semAcento = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const chaveCampo = t => semAcento(t).toLowerCase().replace(/[^a-z0-9]/g, '');
/** Compara nomes de loja, vendedor e cliente sem ligar para acento, maiúscula e espaço. */
export const nomeSimples = t => semAcento(t).toLowerCase().replace(/\s+/g, ' ').trim();

/** 1234.5, "1234.50", "1.234,50" e "R$ 1.234,50" → número (ou NaN). */
export function lerNumero(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? centavos(v) : NaN;
  let t = String(v ?? '').replace(/[R$\s\u00a0]/g, '');
  if (t.includes(',') && t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.');
  else if (t.includes(',')) t = t.replace(/,/g, '');                       // 1,234.50
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');      // 1.234 = mil duzentos e trinta e quatro
  return /^-?\d+(\.\d+)?$/.test(t) ? centavos(Number(t)) : NaN;
}

const dataReal = (a, m, d) => {
  const x = new Date(Date.UTC(a, m - 1, d));
  return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === d
    ? x.toISOString().slice(0, 10) : null;
};

/** "2026-12-24", "24/12/2026 18:30" ou "2026-12-25T01:00:00Z" → '2026-12-24' (dia no Brasil). null se inválida. */
export function lerData(v) {
  const t = String(v ?? '').trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/.exec(t);
  if (m) return dataReal(+m[3], +m[2], +m[1]);
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (!m) return null;
  // Com fuso, o dia é o do Brasil: 01:00Z ainda é a noite anterior aqui.
  if (/T.*(Z|[+-]\d{2}:?\d{2})$/i.test(t)) {
    const x = new Date(t);
    return Number.isNaN(x.getTime()) ? null : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(x);
  }
  return dataReal(+m[1], +m[2], +m[3]);
}

function lerPagamento(v) {
  const t = nomeSimples(v);
  if (/pix/.test(t)) return 'pix';
  if (/debit/.test(t)) return 'debito';
  if (/credit/.test(t)) return 'credito';
  if (/dinheiro|especie|cash/.test(t)) return 'dinheiro';
  if (/boleto/.test(t)) return 'boleto';
  return 'outro';
}

/**
 * Venda de qualquer sistema (JSON ou linha de CSV) → o formato do app.
 * Acha cada campo pelos apelidos. Devolve { venda } ou { erro }.
 */
export function normalizarVenda(bruta) {
  if (!bruta || typeof bruta !== 'object' || Array.isArray(bruta)) return { erro: 'Formato de venda inválido.' };
  const achados = {};
  for (const [nome, valor] of Object.entries(bruta)) {
    if (valor == null || valor === '') continue;
    const alvo = CAMPO_DE.get(chaveCampo(nome));
    if (alvo && !(achados[alvo.campo]?.ordem <= alvo.ordem)) achados[alvo.campo] = { valor, ordem: alvo.ordem };
  }
  const pegar = campo => achados[campo]?.valor;
  // loja, vendedor e cliente podem vir como objeto: { nome, documento }.
  const nomeDe = v => (v && typeof v === 'object' ? v.nome ?? v.name ?? '' : v ?? '');
  const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null;

  const data = lerData(pegar('data'));
  if (!data) return { erro: 'Data ausente ou inválida.' };
  const valor = lerNumero(pegar('valor'));
  if (!(valor > 0) || valor > 9_999_999_999) return { erro: 'Valor ausente ou inválido.' };
  const cliente = pegar('cliente');
  const documento = pegar('documento') ?? cliente?.documento ?? cliente?.cpf ?? cliente?.cnpj ?? cliente?.document;
  return {
    venda: {
      codigo: texto(pegar('codigo'), 80), data, valor,
      loja: texto(nomeDe(pegar('loja')), 60), vendedor: texto(nomeDe(pegar('vendedor')), 80),
      cliente: texto(nomeDe(cliente), 120), documento: limparDocumento(documento),
      pagamento: lerPagamento(nomeDe(pegar('pagamento'))),
      situacao: /cancel|estorn|devolv|refund|void/.test(nomeSimples(nomeDe(pegar('situacao')))) ? 'cancelada' : 'concluida',
      descricao: typeof pegar('descricao') === 'object' ? null : texto(pegar('descricao'), 200),
    },
  };
}

export const limparDocumento = v => String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 20) || null;

/** CSV (separador ; , ou tab, com aspas) → [{ coluna: valor }]. */
export function lerCsv(texto) {
  const t = String(texto).replace(/^\uFEFF/, '');
  const primeira = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = [';', '\t', ','].map(s => [s, primeira.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const linhas = [];
  let linha = [], campo = '', aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c !== '"') campo += c;
      else if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false;
    } else if (c === '"' && !campo) aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n') { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); }
  const [cabecalho, ...resto] = linhas.filter(l => l.some(c => c.trim()));
  return (cabecalho ? resto : []).map(l => Object.fromEntries(cabecalho.map((nome, i) => [nome.trim(), (l[i] ?? '').trim()])));
}

/** Linha da tabela transacoes → lançamento para as contas daqui. */
export const paraConta = t => ({
  tipo: t.tipo, categoria: t.categoria, valor: Number(t.valor_restante ?? t.valor),
  chave: t.chave ?? chaveDoIso(t.data), loja_id: t.loja_id ?? null,
});

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { gerarDadosDemo } from './demo.js';

/* ------------------------------------------------------------------ *
 *  Conexão com o Supabase
 *
 *  A publishable key pode ficar no código: quem protege os dados é o
 *  RLS definido em supabase/schema.sql.
 * ------------------------------------------------------------------ */

const SUPABASE_URL = 'https://nnhkwboesvjvmezageqw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_aEQ5CDsX45NAV_lplHYA1w_oVvHNnkZ';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

/* ------------------------------------------------------------------ *
 *  Estado global
 *
 *  Tudo é carregado de uma vez (meses + transações dos dois espaços) e
 *  filtrado em memória: trocar de mês ou de espaço é instantâneo.
 * ------------------------------------------------------------------ */

export const estado = {
  usuario:       null,          // { id, email, nome }
  demo:          false,         // true = dados de exemplo, nada vai para o banco
  contexto:      lerPreferencia('contexto') === 'empresa' ? 'empresa' : 'pessoal',
  mesSel:        chaveDe(new Date()),
  view:          'visao-geral',
  meses:         [],            // linhas de "meses" + { chave }
  transacoes:    [],            // linhas de "transacoes" + { dataEf, chave, contexto }
  carregado:     false,
  precisaMigrar: false,         // banco sem as colunas novas
  filtros:       { tipo: 'todas', busca: '', categoria: '' },
};

function lerPreferencia(chave) {
  try { return localStorage.getItem(`cf:${chave}`); } catch { return null; }
}

export function salvarPreferencia(chave, valor) {
  try { localStorage.setItem(`cf:${chave}`, valor); } catch { /* modo privado */ }
}

/* ------------------------------------------------------------------ *
 *  Formatação
 * ------------------------------------------------------------------ */

export function fmt(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Eixos e rótulos curtos: 950 · 2,5 mil · 1,2 mi */
export function fmtCompacto(v) {
  const abs = Math.abs(v);
  if (abs >= 1e6) return `${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (abs >= 1e3) return `${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return Math.round(v).toLocaleString('pt-BR');
}

export function pct(parte, total) {
  if (!total) return 0;
  return +((parte / total) * 100).toFixed(1);
}

export function fmtPct(v) {
  return `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

export function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export function plural(n, singular, pluralTexto) {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

export function semAcento(texto) {
  return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const capitalizar = t => t.charAt(0).toUpperCase() + t.slice(1);

/** Aceita "1.234,56", "1234,56" e "1234.56". */
export function lerValor(texto) {
  let t = String(texto || '').trim().replace(/[R$\s]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(t);
  return Number.isFinite(n) ? +n.toFixed(2) : NaN;
}

/** Valor que conta nos cálculos: o restante depois dos abatimentos. */
export function valorEfetivo(t) {
  return Number(t.valor_restante ?? t.valor);
}

/* ------------------------------------------------------------------ *
 *  Datas
 *
 *  "chave" de mês = ano * 12 + índice do mês (0 a 11). Somar 1 avança um
 *  mês, inclusive na virada do ano.
 * ------------------------------------------------------------------ */

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
                      'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const pad = n => String(n).padStart(2, '0');

export function chaveDe(data)     { return data.getFullYear() * 12 + data.getMonth(); }
export function chaveHoje()       { return chaveDe(new Date()); }
export function anoDe(chave)      { return Math.floor(chave / 12); }
export function mesDe(chave)      { return ((chave % 12) + 12) % 12; }
export function diasNoMes(chave)  { return new Date(anoDe(chave), mesDe(chave) + 1, 0).getDate(); }
export function rotuloMes(chave)  { return `${capitalizar(MESES[mesDe(chave)])} de ${anoDe(chave)}`; }
export function nomeMes(chave)    { return capitalizar(MESES[mesDe(chave)]); }
export function mesCurto(chave)   { return MESES_CURTOS[mesDe(chave)]; }
/** Nome padrão das linhas da tabela "meses" — o mesmo formato que chaveDoNome entende. */
export function nomeContainer(chave) { return `${nomeMes(chave)} ${anoDe(chave)}`; }

export function isoLocal(data) {
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`;
}

export function deIso(iso) {
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function hojeIso()          { return isoLocal(new Date()); }
export function chaveDoIso(iso)    { const [a, m] = String(iso).split('-').map(Number); return a * 12 + m - 1; }
export function diaDoIso(iso)      { return Number(String(iso).slice(8, 10)); }

/** Diferença em dias de calendário (b - a). */
export function diasEntre(isoA, isoB) {
  return Math.round((deIso(isoB) - deIso(isoA)) / 864e5);
}

/** Mesmo dia n meses depois; dia 31 vira o último dia do mês quando ele for mais curto. */
export function somarMeses(data, n) {
  const ano = data.getFullYear(), mes = data.getMonth() + n;
  const dia = Math.min(data.getDate(), new Date(ano, mes + 1, 0).getDate());
  return new Date(ano, mes, dia);
}

/** "12 dez" */
export function dataCurta(iso) {
  return `${pad(diaDoIso(iso))} ${MESES_CURTOS[deIso(iso).getMonth()]}`;
}

/** "sex, 12 de dezembro" */
export function dataLonga(iso) {
  const d = deIso(iso);
  return `${DIAS_SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

/** "vence hoje", "venceu há 3 dias", "vence em 2 dias" */
export function prazo(iso, tipo = 'saida') {
  const dif = diasEntre(hojeIso(), iso);
  const verbo = tipo === 'entrada' ? ['entra', 'era para entrar'] : ['vence', 'venceu'];
  if (dif === 0)  return `${verbo[0]} hoje`;
  if (dif === 1)  return `${verbo[0]} amanhã`;
  if (dif > 1)    return `${verbo[0]} em ${dif} dias`;
  if (dif === -1) return `${verbo[1]} ontem`;
  return `${verbo[1]} há ${-dif} dias`;
}

const MESES_POR_NOME = {
  janeiro: 0, jan: 0, fevereiro: 1, fev: 1, marco: 2, mar: 2, abril: 3, abr: 3,
  maio: 4, mai: 4, junho: 5, jun: 5, julho: 6, jul: 6, agosto: 7, ago: 7,
  setembro: 8, set: 8, outubro: 9, out: 9, novembro: 10, nov: 10, dezembro: 11, dez: 11,
};

/**
 * Lê o mês do nome livre que a versão antiga deixava digitar.
 * Entende "Janeiro 2025", "jan/25", "Mês de março 2025", "03/2025" e "2025-03".
 * Devolve null quando não dá para saber o ano e o mês.
 */
export function chaveDoNome(nome) {
  const limpo = semAcento(String(nome || '').toLowerCase());

  const mes = (limpo.match(/[a-z]+/g) || []).map(p => MESES_POR_NOME[p]).find(v => v !== undefined);
  if (mes !== undefined) {
    const ano4 = limpo.match(/\b(\d{4})\b/);
    const ano2 = limpo.match(/[a-z]\s*[\/\-]?\s*(\d{2})\b/);
    let ano = ano4 ? Number(ano4[1]) : ano2 ? Number(ano2[1]) + 2000 : null;
    return ano ? ano * 12 + mes : null;
  }

  const mmAaaa = limpo.match(/\b(\d{1,2})\s*[\/\-]\s*(\d{4})\b/);
  if (mmAaaa && +mmAaaa[1] >= 1 && +mmAaaa[1] <= 12) return Number(mmAaaa[2]) * 12 + Number(mmAaaa[1]) - 1;

  const aaaaMm = limpo.match(/\b(\d{4})\s*[\/\-]\s*(\d{1,2})\b/);
  if (aaaaMm && +aaaaMm[2] >= 1 && +aaaaMm[2] <= 12) return Number(aaaaMm[1]) * 12 + Number(aaaaMm[2]) - 1;

  return null;
}

/* ------------------------------------------------------------------ *
 *  Categorias
 *
 *  A ordem das cores é fixa e validada para daltonismo (pares vizinhos
 *  distinguíveis). A cor acompanha a categoria, nunca a posição no ranking.
 *  O que fica de fora vai para "Outros", em cinza.
 * ------------------------------------------------------------------ */

const P = ['#23815a', '#ec7a3c', '#3f7fe0', '#e0a100', '#7a5ce6', '#00a5a8', '#a8561c', '#e0609a'];
export const COR_NEUTRA     = '#a3b3aa';
export const COR_SEM_CATEG  = '#cfd7d2';
// Par receitas/despesas: os mesmos dois primeiros tons, que passam juntos no teste de daltonismo.
export const COR_RECEITA    = P[0];
export const COR_DESPESA    = P[1];

const cat = (id, rotulo, cor, palavras = []) => ({ id, rotulo, cor, palavras });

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

const SEM_CATEGORIA = { id: '', rotulo: 'Sem categoria', cor: COR_SEM_CATEG, palavras: [] };

export function categoriasDe(contexto, tipo) {
  return CATEGORIAS[contexto]?.[tipo] || [];
}

export function infoCategoria(id, contexto, tipo) {
  if (!id) return SEM_CATEGORIA;
  const achar = lista => lista.find(c => c.id === id);
  return achar(categoriasDe(contexto, tipo))
      || achar([...categoriasDe(contexto, 'saida'), ...categoriasDe(contexto, 'entrada')])
      || { id, rotulo: capitalizar(id), cor: COR_NEUTRA, palavras: [] };
}

/** Sugere a categoria pela descrição ("Supermercado" → Alimentação). */
export function sugerirCategoria(descricao, contexto, tipo) {
  const texto = ` ${semAcento(String(descricao).toLowerCase())} `;
  if (texto.trim().length < 3) return null;
  return categoriasDe(contexto, tipo).find(c => c.palavras.some(p => texto.includes(` ${p}`)))?.id || null;
}

/* ------------------------------------------------------------------ *
 *  Seleções e resumos (sempre sobre o espaço atual)
 * ------------------------------------------------------------------ */

export function doContexto(contexto = estado.contexto) {
  return estado.transacoes.filter(t => t.contexto === contexto);
}

export function doMes(chave = estado.mesSel, contexto = estado.contexto) {
  return doContexto(contexto).filter(t => t.chave === chave);
}

export function ordenarPorData(lista, desc = true) {
  const s = desc ? -1 : 1;
  return [...lista].sort((a, b) =>
    a.dataEf === b.dataEf
      ? s * String(a.criado_em).localeCompare(String(b.criado_em))
      : s * a.dataEf.localeCompare(b.dataEf));
}

/**
 * Números de um conjunto de lançamentos.
 * Saldo e totais "do mês" consideram só o que foi pago/recebido;
 * o que está pendente aparece em separado.
 */
export function resumir(lista) {
  const r = {
    receitas: 0, despesas: 0, qtdReceitas: 0, qtdDespesas: 0,
    aPagar: 0, qtdAPagar: 0, aReceber: 0, qtdAReceber: 0, vencidas: 0,
  };
  const hoje = hojeIso();
  lista.forEach(t => {
    const v = valorEfetivo(t);
    if (t.status === 'pendente') {
      if (t.tipo === 'saida') { r.aPagar += v; r.qtdAPagar++; if (t.dataEf < hoje) r.vencidas++; }
      else                    { r.aReceber += v; r.qtdAReceber++; }
    } else if (t.tipo === 'entrada') { r.receitas += v; r.qtdReceitas++; }
    else                             { r.despesas += v; r.qtdDespesas++; }
  });
  r.saldo          = r.receitas - r.despesas;
  r.receitasTotal  = r.receitas + r.aReceber;
  r.despesasTotal  = r.despesas + r.aPagar;
  r.saldoPrevisto  = r.receitasTotal - r.despesasTotal;
  return r;
}

/** Renda de referência (regra 50-30-20) definida para o mês, se houver. */
export function metaDoMes(chave, contexto = estado.contexto) {
  const mes = estado.meses.find(m => m.contexto === contexto && m.chave === chave && Number(m.meta_renda) > 0);
  return mes ? Number(mes.meta_renda) : null;
}

/** Pendentes do espaço, do mais antigo para o mais novo. */
export function pendentes(contexto = estado.contexto) {
  return ordenarPorData(doContexto(contexto).filter(t => t.status === 'pendente'), false);
}

/* ------------------------------------------------------------------ *
 *  Erros
 * ------------------------------------------------------------------ */

function ehErroDeColuna(erro) {
  const msg = String(erro?.message || '');
  return erro?.code === '42703' || erro?.code === 'PGRST204'
      || /column .* does not exist|could not find the .* column/i.test(msg);
}

// O Supabase devolve mensagens em inglês; aqui viram texto de gente.
export function traduzirErro(erro) {
  if (ehErroDeColuna(erro)) return 'O banco precisa ser atualizado: rode o arquivo supabase/schema.sql no SQL Editor do Supabase.';
  const msg = String(erro?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials'))    return 'E-mail ou senha incorretos.';
  if (msg.includes('email not confirmed'))          return 'Confirme seu e-mail antes de entrar.';
  if (msg.includes('unable to validate email') ||
      msg.includes('invalid email'))                return 'E-mail inválido.';
  if (msg.includes('rate limit') ||
      msg.includes('too many requests'))            return 'Muitas tentativas. Aguarde um pouco.';
  if (msg.includes('failed to fetch'))              return 'Sem conexão com o servidor.';
  return erro?.message || 'Erro inesperado. Tente novamente.';
}

/* ------------------------------------------------------------------ *
 *  Acesso aos dados
 *
 *  Duas implementações com a mesma interface: o Supabase e a memória
 *  (modo demonstração). O resto do app não sabe qual está em uso.
 * ------------------------------------------------------------------ */

const PAGINA = 1000; // limite padrão de linhas por resposta do Supabase

const remoto = {
  async listarTudo(tabela) {
    const linhas = [];
    for (let de = 0; ; de += PAGINA) {
      const { data, error } = await supabase.from(tabela).select('*')
        .order('criado_em').order('id').range(de, de + PAGINA - 1);
      if (error) throw error;
      linhas.push(...data);
      if (data.length < PAGINA) return linhas;
    }
  },
  async listar(tabela, campo, valores) {
    if (!valores.length) return [];
    const { data, error } = await supabase.from(tabela).select('*')
      .in(campo, valores).order('criado_em', { ascending: false });
    if (error) throw error;
    return data;
  },
  async inserir(tabela, linhas) {
    const { data, error } = await supabase.from(tabela).insert(linhas).select();
    if (error) throw error;
    return data;
  },
  async atualizar(tabela, id, campos) {
    const { error } = await supabase.from(tabela).update(campos).eq('id', id);
    if (error) throw error;
  },
  async remover(tabela, id) {
    const { error } = await supabase.from(tabela).delete().eq('id', id);
    if (error) throw error;
  },
};

const memoria = {
  banco: { meses: [], transacoes: [], abatimentos: [], logs: [] },
  async listarTudo(tabela) { return this.banco[tabela].map(l => ({ ...l })); },
  async listar(tabela, campo, valores) {
    return this.banco[tabela].filter(l => valores.includes(l[campo]))
      .sort((a, b) => b.criado_em.localeCompare(a.criado_em)).map(l => ({ ...l }));
  },
  async inserir(tabela, linhas) {
    const novas = [].concat(linhas).map(l => ({ id: crypto.randomUUID(), criado_em: new Date().toISOString(), ...l }));
    this.banco[tabela].push(...novas);
    return novas.map(l => ({ ...l }));
  },
  async atualizar(tabela, id, campos) {
    const linha = this.banco[tabela].find(l => l.id === id);
    if (linha) Object.assign(linha, campos);
  },
  async remover(tabela, id) {
    this.banco[tabela] = this.banco[tabela].filter(l => l.id !== id);
    // Imita o ON DELETE CASCADE do banco.
    if (tabela === 'transacoes') this.banco.abatimentos = this.banco.abatimentos.filter(a => a.transacao_id !== id);
  },
};

const backend = () => (estado.demo ? memoria : remoto);

/* ------------------------------------------------------------------ *
 *  Carga
 * ------------------------------------------------------------------ */

function prepararMes(m) {
  return { ...m, contexto: m.contexto || 'pessoal', chave: chaveDoNome(m.nome) };
}

/**
 * Data efetiva de um lançamento. Linhas antigas não têm "data":
 * valem o mês a que pertencem (no dia em que foram criadas, se for o
 * mesmo mês) e, quando o nome do mês não diz nada, a data de criação.
 */
function dataEfetiva(t, mes) {
  if (t.data) return String(t.data).slice(0, 10);
  const criado = isoLocal(new Date(t.criado_em));
  if (mes?.chave != null && chaveDoIso(criado) !== mes.chave) {
    return `${anoDe(mes.chave)}-${pad(mesDe(mes.chave) + 1)}-01`;
  }
  return criado;
}

function prepararTransacao(t, mes) {
  const dataEf = dataEfetiva(t, mes);
  return {
    ...t,
    status:   t.status === 'pendente' ? 'pendente' : 'pago',
    dataEf,
    chave:    chaveDoIso(dataEf),
    contexto: mes?.contexto || 'pessoal',
  };
}

async function verificarMigracao() {
  const [a, b] = await Promise.all([
    supabase.from('meses').select('contexto').limit(1),
    supabase.from('transacoes').select('categoria,status,data').limit(1),
  ]);
  return ehErroDeColuna(a.error) || ehErroDeColuna(b.error);
}

export async function carregarDados() {
  const [meses, transacoes, migrar] = await Promise.all([
    backend().listarTudo('meses'),
    backend().listarTudo('transacoes'),
    estado.demo ? false : verificarMigracao(),
  ]);
  estado.meses = meses.map(prepararMes);
  const porId  = new Map(estado.meses.map(m => [m.id, m]));
  estado.transacoes    = transacoes.map(t => prepararTransacao(t, porId.get(t.mes_id)));
  estado.precisaMigrar = migrar;
  estado.carregado     = true;
}

/* ------------------------------------------------------------------ *
 *  Avisos de mudança — quem desenha a tela se inscreve aqui
 * ------------------------------------------------------------------ */

const ouvintes = new Set();
export function aoMudar(fn) { ouvintes.add(fn); }
export function avisarMudanca() { ouvintes.forEach(fn => fn()); }

export async function recarregar() {
  await carregarDados();
  avisarMudanca();
}

/* ------------------------------------------------------------------ *
 *  Modo demonstração
 * ------------------------------------------------------------------ */

export function iniciarDemo() {
  memoria.banco = gerarDadosDemo();
  estado.demo    = true;
  estado.usuario = { id: 'demo', email: '', nome: 'Visitante' };
}

export function encerrarDemo() {
  memoria.banco = { meses: [], transacoes: [], abatimentos: [], logs: [] };
  estado.demo   = false;
}

export function limparEstado() {
  estado.usuario    = null;
  estado.meses      = [];
  estado.transacoes = [];
  estado.carregado  = false;
  estado.mesSel     = chaveHoje();
  estado.filtros    = { tipo: 'todas', busca: '', categoria: '' };
}

/* ------------------------------------------------------------------ *
 *  Escritas
 * ------------------------------------------------------------------ */

async function registrarLog(mesId, acao, { descricao = '', valor = null, extra = null } = {}) {
  try {
    await backend().inserir('logs', { mes_id: mesId, acao, descricao, valor, extra });
  } catch (erro) {
    // O histórico é acessório: falhar aqui não pode desfazer a ação principal.
    console.warn('Falha ao registrar atividade:', erro);
  }
}

export const db = {
  /** Linha de "meses" do espaço para aquele mês — cria quando ainda não existe. */
  async garantirMes(chave, contexto) {
    const existente = estado.meses.find(m => m.contexto === contexto && m.chave === chave);
    if (existente) return existente;
    const [linha] = await backend().inserir('meses', { nome: nomeContainer(chave), contexto });
    const mes = prepararMes(linha);
    estado.meses.push(mes);
    return mes;
  },

  /**
   * Cria o lançamento e, se pedido, as cópias nos meses seguintes.
   * Cópias com data futura entram como pendentes: ainda não aconteceram.
   */
  async criarTransacoes(base, repeticoes = 1) {
    const inicio = deIso(base.data);
    const hoje   = hojeIso();
    const linhas = [];
    for (let i = 0; i < repeticoes; i++) {
      const data = isoLocal(somarMeses(inicio, i));
      const mes  = await db.garantirMes(chaveDoIso(data), estado.contexto);
      linhas.push({
        ...base,
        data,
        mes_id:         mes.id,
        valor_restante: base.valor,
        status:         i > 0 && data > hoje ? 'pendente' : base.status,
      });
    }
    await backend().inserir('transacoes', linhas);
    const extra = repeticoes > 1 ? `repetido em ${repeticoes} meses` : null;
    await Promise.all(linhas.map(l => registrarLog(l.mes_id, 'adicionou', { descricao: l.descricao, valor: l.valor, extra })));
  },

  async atualizarTransacao(t, novos) {
    // Preserva o quanto já foi abatido quando o valor original muda.
    const jaAbatido = Number(t.valor) - valorEfetivo(t);
    const campos = { ...novos, valor_restante: Math.max(0, +(novos.valor - jaAbatido).toFixed(2)) };
    const chaveNova = chaveDoIso(novos.data);
    if (chaveNova !== t.chave) campos.mes_id = (await db.garantirMes(chaveNova, t.contexto)).id;
    await backend().atualizar('transacoes', t.id, campos);
    await registrarLog(campos.mes_id || t.mes_id, 'editou', {
      descricao: novos.descricao, valor: novos.valor,
      extra: `era: ${t.descricao} / ${fmt(t.valor)}`,
    });
  },

  async definirStatus(t, status) {
    await backend().atualizar('transacoes', t.id, { status });
    const extra = status === 'pendente' ? 'voltou para pendente'
                : t.tipo === 'entrada'  ? 'marcou como recebido' : 'marcou como pago';
    await registrarLog(t.mes_id, 'editou', { descricao: t.descricao, valor: t.valor, extra });
  },

  async removerTransacao(t) {
    await backend().remover('transacoes', t.id);
    await registrarLog(t.mes_id, 'removeu', { descricao: t.descricao, valor: t.valor });
  },

  async abater(t, valor, descricao) {
    const restante = +(valorEfetivo(t) - valor).toFixed(2);
    await backend().inserir('abatimentos', { transacao_id: t.id, valor, descricao });
    await backend().atualizar('transacoes', t.id, { valor_restante: restante });
    await registrarLog(t.mes_id, 'abateu', { descricao: t.descricao, valor });
  },

  listarAbatimentos(transacaoId) {
    return backend().listar('abatimentos', 'transacao_id', [transacaoId]);
  },

  /** Atividades do mês: dos contêineres do mês e de onde vieram os lançamentos dele. */
  listarLogs(chave, contexto) {
    const ids = new Set(estado.meses.filter(m => m.contexto === contexto && m.chave === chave).map(m => m.id));
    doMes(chave, contexto).forEach(t => ids.add(t.mes_id));
    return backend().listar('logs', 'mes_id', [...ids]);
  },

  /** valor null volta a usar as receitas do mês como base. */
  async definirMeta(chave, contexto, valor) {
    // A versão antiga permitia dois "meses" com o mesmo nome: grava em todos,
    // senão a renda lida (a primeira encontrada) pode não ser a que foi salva.
    const doMesmoMes = estado.meses.filter(m => m.contexto === contexto && m.chave === chave);
    const alvos = doMesmoMes.length ? doMesmoMes : [await db.garantirMes(chave, contexto)];
    await Promise.all(alvos.map(m => backend().atualizar('meses', m.id, { meta_renda: valor })));
  },
};

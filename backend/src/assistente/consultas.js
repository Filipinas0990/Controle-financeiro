import { hojeNoBrasil } from '../ia.js';
import { chaveDoIso } from '../compartilhado/meses.js';
import {
  paraConta, montarDre, pontoDeEquilibrio, resultadoPorLoja, diagnosticarLojas, preverMeses, REGIMES,
} from '../compartilhado/empresa.js';

/* ------------------------------------------------------------------ *
 *  Consultas de leitura do consultor (ferramentas do assistente)
 *
 *  Cada função recebe o userId do contexto (a conta de quem pergunta) e
 *  os argumentos que a IA mandou. Argumentos nunca escolhem a conta: toda
 *  query tem user_id = $1 com o userId do contexto. Argumento inválido
 *  volta como { erro } para a IA corrigir, sem quebrar a resposta.
 *
 *  Os números seguem a tela (src/lib/calculos.js, resumir): valor =
 *  valor_restante; saldo = entradas pagas − saídas pagas; previsto inclui
 *  os pendentes. As respostas são resumos compactos (listas ≤ 30 itens),
 *  para cada pergunta custar pouco.
 * ------------------------------------------------------------------ */

const MAX_ITENS = 30;
const MAX_DIAS = 731;
const DATA_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MES_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const CATEGORIA_RE = /^[a-z0-9_-]{1,40}$/;

const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
const dataValida = (s) => {
  const m = DATA_RE.exec(String(s ?? ''));
  if (!m) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.getUTCMonth() + 1 === Number(m[2]) && d.getUTCDate() === Number(m[3]);
};
const diasEntre = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const somarDias = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const pad = n => String(n).padStart(2, '0');
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();   // mes 1–12
/** Primeiro e último dia do mês `desloc` meses a partir de (ano, mes). */
function mesDe(ano, mes, desloc = 0) {
  const d = new Date(Date.UTC(ano, mes - 1 + desloc, 1));
  const a = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  return { mes: `${a}-${pad(m)}`, de: `${a}-${pad(m)}-01`, ate: `${a}-${pad(m)}-${pad(ultimoDia(a, m))}` };
}
const escaparLike = texto => texto.replace(/[\\%_]/g, c => `\\${c}`);

function intervalo(args) {
  const { de, ate } = args ?? {};
  if (!dataValida(de) || !dataValida(ate)) return { erro: 'Use datas no formato AAAA-MM-DD em "de" e "ate".' };
  if (ate < de) return { erro: '"ate" precisa ser igual ou depois de "de".' };
  if (diasEntre(de, ate) > MAX_DIAS) return { erro: 'Intervalo grande demais: no máximo 2 anos.' };
  return { de, ate };
}

/** Período anterior para comparar: meses inteiros → os meses anteriores inteiros; senão, a mesma duração antes. */
function periodoAnterior({ de, ate }) {
  const [aD, mD, dD] = de.split('-').map(Number);
  const [aA, mA, dA] = ate.split('-').map(Number);
  if (dD === 1 && dA === ultimoDia(aA, mA)) {
    const meses = (aA * 12 + mA) - (aD * 12 + mD) + 1;
    return { de: mesDe(aD, mD, -meses).de, ate: mesDe(aD, mD, -1).ate };
  }
  const duracao = diasEntre(de, ate) + 1;
  const fim = somarDias(de, -1);
  return { de: somarDias(fim, -(duracao - 1)), ate: fim };
}

const AGRUPADO = `select tipo, status, categoria, count(*)::int as n, coalesce(sum(valor_restante), 0)::float8 as total
  from transacoes where user_id = $1 and data between $2 and $3 group by tipo, status, categoria`;

/** Totais como os da tela (resumir), a partir de linhas agrupadas por tipo e status. */
function totais(linhas) {
  let entradas = 0; let saidas = 0; let aPagar = 0; let aReceber = 0;
  for (const l of linhas) {
    const v = Number(l.total) || 0;
    if (l.status === 'pendente') { if (l.tipo === 'saida') aPagar += v; else aReceber += v; } else if (l.tipo === 'entrada') entradas += v; else saidas += v;
  }
  return {
    entradas: r2(entradas), saidas: r2(saidas), saldo: r2(entradas - saidas),
    a_pagar: r2(aPagar), a_receber: r2(aReceber), previsto: r2(entradas + aReceber - saidas - aPagar),
  };
}

function porCategoria(linhas, tipo, quantas, rotulos) {
  const mapa = new Map();
  for (const l of linhas.filter(x => x.tipo === tipo && x.status !== 'pendente')) {
    const atual = mapa.get(l.categoria) ?? { total: 0, qtd: 0 };
    mapa.set(l.categoria, { total: atual.total + Number(l.total), qtd: atual.qtd + Number(l.n) });
  }
  return [...mapa].sort((a, b) => b[1].total - a[1].total).slice(0, quantas)
    .map(([categoria, v]) => ({ categoria: rotulos(categoria, tipo), total: r2(v.total), qtd: v.qtd }));
}

/** Entradas, saídas, saldo, pendentes e previsto do período, por categoria, comparado ao período anterior. */
export async function resumoPeriodo(pool, userId, args, rotulos) {
  const iv = intervalo(args);
  if (iv.erro) return iv;
  const anterior = periodoAnterior(iv);
  const [{ rows: atual }, { rows: antes }] = await Promise.all([
    pool.query(AGRUPADO, [userId, iv.de, iv.ate]),
    pool.query(AGRUPADO, [userId, anterior.de, anterior.ate]),
  ]);
  const t = totais(antes);
  return {
    periodo: iv,
    ...totais(atual),
    saidas_por_categoria: porCategoria(atual, 'saida', 10, rotulos),
    entradas_por_categoria: porCategoria(atual, 'entrada', 5, rotulos),
    periodo_anterior: { ...anterior, entradas: t.entradas, saidas: t.saidas, saldo: t.saldo },
  };
}

/**
 * Lançamentos do período com filtros: até 30 itens, mais a quantidade e as somas de todos
 * (gastos e entradas separados: estornos não se misturam aos gastos). ids = categorias da conta.
 */
export async function buscarLancamentos(pool, userId, args, rotulos, ids = null) {
  const iv = intervalo(args);
  if (iv.erro) return iv;
  const categoria = args.categoria == null ? '' : String(args.categoria).trim();
  if (categoria && !(ids ? ids.has(categoria) : CATEGORIA_RE.test(categoria))) {
    return { erro: `Categoria desconhecida. Use um destes ids: ${ids ? [...ids].join(', ') : 'os da lista do sistema'}.` };
  }
  if (args.tipo != null && args.tipo !== '' && !['entrada', 'saida'].includes(args.tipo)) return { erro: 'tipo deve ser "entrada" ou "saida".' };
  if (args.status != null && args.status !== '' && !['pago', 'pendente'].includes(args.status)) return { erro: 'status deve ser "pago" ou "pendente".' };
  const params = [userId, iv.de, iv.ate];
  const where = ['user_id = $1', 'data between $2 and $3'];
  const texto = String(args.texto ?? '').trim().slice(0, 60);
  if (texto) { params.push(`%${escaparLike(texto)}%`); where.push(`descricao ilike $${params.length} escape '\\'`); }
  if (categoria) { params.push(categoria); where.push(`categoria = $${params.length}`); }
  if (['entrada', 'saida'].includes(args.tipo)) { params.push(args.tipo); where.push(`tipo = $${params.length}`); }
  if (['pago', 'pendente'].includes(args.status)) { params.push(args.status); where.push(`status = $${params.length}`); }
  const limite = Math.min(MAX_ITENS, Math.max(1, Math.floor(Number(args.limite) || 20)));
  const filtro = where.join(' and ');

  const [{ rows: [soma] }, { rows: itens }] = await Promise.all([
    pool.query(`select count(*)::int as quantidade,
        coalesce(sum(valor_restante) filter (where tipo = 'saida'), 0)::float8 as soma_saidas,
        coalesce(sum(valor_restante) filter (where tipo = 'entrada'), 0)::float8 as soma_entradas
      from transacoes where ${filtro}`, params),
    pool.query(
      `select data, descricao, valor_restante, tipo, categoria, status from transacoes where ${filtro}
        order by data desc, criado_em desc limit $${params.length + 1}`, [...params, limite]),
  ]);
  return {
    periodo: iv,
    quantidade: Number(soma?.quantidade) || 0,
    soma_saidas: r2(soma?.soma_saidas),
    soma_entradas: r2(soma?.soma_entradas),
    itens: itens.map(i => ({
      data: String(i.data).slice(0, 10), descricao: i.descricao, valor: r2(i.valor_restante),
      tipo: i.tipo, categoria: rotulos(i.categoria, i.tipo), status: i.status,
    })),
  };
}

/** Pendentes até uma data (padrão: fim do mês seguinte): totais, vencidas e até 30 itens. */
export async function contasPendentes(pool, userId, args, rotulos) {
  const hoje = hojeNoBrasil();
  const [ano, mes] = hoje.split('-').map(Number);
  let ate = mesDe(ano, mes, 1).ate;
  if (args?.ate != null) {
    if (!dataValida(args.ate)) return { erro: 'Use "ate" no formato AAAA-MM-DD.' };
    ate = args.ate;
  }
  const { rows } = await pool.query(
    `select data, descricao, valor_restante, tipo, categoria from transacoes
      where user_id = $1 and status = 'pendente' and data <= $2 order by data limit 500`, [userId, ate]);
  let aPagar = 0; let aReceber = 0; let vencidas = 0;
  const itens = rows.map((t) => {
    const data = String(t.data).slice(0, 10);
    const vencida = t.tipo === 'saida' && data < hoje;
    if (t.tipo === 'saida') aPagar += Number(t.valor_restante); else aReceber += Number(t.valor_restante);
    if (vencida) vencidas++;
    return { data, descricao: t.descricao, valor: r2(t.valor_restante), tipo: t.tipo, categoria: rotulos(t.categoria, t.tipo), vencida };
  });
  return { hoje, ate, a_pagar: r2(aPagar), a_receber: r2(aReceber), vencidas, quantidade: itens.length, itens: itens.slice(0, MAX_ITENS) };
}

/** Limites do mês (padrão: o atual): limite, gasto pago, previsto pendente e % usado por categoria. */
export async function limitesDoMes(pool, userId, args, rotulos) {
  const hoje = hojeNoBrasil();
  const mesArg = args?.mes ?? hoje.slice(0, 7);
  const m = MES_RE.exec(String(mesArg));
  if (!m) return { erro: 'Use "mes" no formato AAAA-MM.' };
  const periodo = mesDe(Number(m[1]), Number(m[2]));
  const [{ rows: limites }, { rows: gastos }] = await Promise.all([
    pool.query(
      `select distinct on (categoria) categoria, valor from limites
        where user_id = $1 and mes <= $2::date order by categoria, mes desc`, [userId, periodo.de]),
    pool.query(
      `select categoria, status, coalesce(sum(valor_restante), 0)::float8 as total from transacoes
        where user_id = $1 and tipo = 'saida' and data between $2 and $3 group by categoria, status`,
      [userId, periodo.de, periodo.ate]),
  ]);
  const soma = (cat, status) => gastos.filter(g => g.categoria === cat && (status === 'pendente' ? g.status === 'pendente' : g.status !== 'pendente'))
    .reduce((a, g) => a + Number(g.total), 0);
  const categorias = limites.filter(l => l.valor != null && Number(l.valor) > 0).map((l) => {
    const gasto = r2(soma(l.categoria, 'pago'));
    const previsto = r2(soma(l.categoria, 'pendente'));
    return {
      categoria: rotulos(l.categoria, 'saida'), limite: r2(l.valor), gasto,
      previsto, usado_pct: Math.round(((gasto + previsto) / Number(l.valor)) * 100),
      usado_pct_pago: Math.round((gasto / Number(l.valor)) * 100),
    };
  });
  const diasRestantes = periodo.mes === hoje.slice(0, 7) ? diasEntre(hoje, periodo.ate) + 1 : null;   // conta hoje, como a tela
  return { mes: periodo.mes, dias_restantes: diasRestantes, categorias };
}

/** Mês atual, média dos 3 meses completos anteriores e pendentes dos próximos 3 meses. */
export async function saldoEProjecao(pool, userId) {
  const hoje = hojeNoBrasil();
  const [ano, mes] = hoje.split('-').map(Number);
  const atual = mesDe(ano, mes);
  const tresAtras = mesDe(ano, mes, -3);
  const mesPassado = mesDe(ano, mes, -1);
  const proximo = mesDe(ano, mes, 1);
  const daqui3 = mesDe(ano, mes, 3);
  const porMes = `select to_char(date_trunc('month', data), 'YYYY-MM') as mes, tipo, coalesce(sum(valor_restante), 0)::float8 as total
    from transacoes where user_id = $1 and status = $4 and data between $2 and $3 group by 1, 2 order by 1`;
  const [{ rows: doMes }, { rows: passados }, { rows: futuros }] = await Promise.all([
    pool.query(AGRUPADO, [userId, atual.de, atual.ate]),
    pool.query(porMes, [userId, tresAtras.de, mesPassado.ate, 'pago']),
    pool.query(porMes, [userId, proximo.de, daqui3.ate, 'pendente']),
  ]);
  const mesesComDados = new Set(passados.map(p => p.mes)).size;
  const media = tipo => r2(passados.filter(p => p.tipo === tipo).reduce((a, p) => a + Number(p.total), 0) / Math.max(1, mesesComDados));
  const meses = [...new Set(futuros.map(f => f.mes))];
  return {
    hoje,
    mes_atual: { mes: atual.mes, ...totais(doMes) },
    media_3_meses: { entradas: media('entrada'), saidas: media('saida'), sobra: r2(media('entrada') - media('saida')), meses_com_dados: mesesComDados },
    proximos_meses: meses.map(mesF => ({
      mes: mesF,
      a_pagar: r2(futuros.filter(f => f.mes === mesF && f.tipo === 'saida').reduce((a, f) => a + Number(f.total), 0)),
      a_receber: r2(futuros.filter(f => f.mes === mesF && f.tipo === 'entrada').reduce((a, f) => a + Number(f.total), 0)),
    })),
  };
}

/** Empresa: DRE do mês, ponto de equilíbrio, resultado e diagnóstico por loja e previsão de 6 meses. */
export async function resultadoDaEmpresa(pool, userId, args, rotulos) {
  const hoje = hojeNoBrasil();
  const mesArg = String(args?.mes ?? hoje.slice(0, 7));
  const m = MES_RE.exec(mesArg);
  if (!m) return { erro: 'Use "mes" no formato AAAA-MM.' };
  const periodo = mesDe(Number(m[1]), Number(m[2]));
  const chave = chaveDoIso(periodo.de);
  const [{ rows }, { rows: lojas }, { rows: [perfil] }] = await Promise.all([
    pool.query(
      `select tipo, categoria, loja_id, to_char(data, 'YYYY-MM-01') as data, sum(valor_restante)::float8 as valor
         from transacoes where user_id = $1 and data between $2 and $3 group by 1, 2, 3, 4`,
      [userId, mesDe(Number(m[1]), Number(m[2]), -12).de, mesDe(Number(m[1]), Number(m[2]), 6).ate]),
    pool.query('select id, nome, cidade, ativa from lojas where user_id = $1 order by lower(nome)', [userId]),
    pool.query('select rateio from empresa_perfil where user_id = $1', [userId]),
  ]);
  const lancamentos = rows.map(paraConta);
  const dre = montarDre(lancamentos.filter(l => l.chave === chave));
  const eq = pontoDeEquilibrio(dre);
  const { lojas: porLoja, semLoja } = resultadoPorLoja(lancamentos.filter(l => l.chave <= chave), lojas, { rateio: perfil?.rateio });
  const previsao = preverMeses(lancamentos, chave);
  const r1 = v => (v == null ? null : Math.round(v * 10) / 10);
  return {
    mes: periodo.mes,
    dre: {
      receita: r2(dre.receita), impostos: r2(dre.impostos), custos: r2(dre.custos), despesas_operacionais: r2(dre.operacionais),
      taxas_financeiras: r2(dre.financeiras), resultado: r2(dre.resultado), margem_pct: r1(dre.margem),
      precisa_vender: eq.ponto == null ? null : r2(eq.ponto),
    },
    lojas: porLoja.map(l => ({ l, mes: l.porMes.get(chave) })).filter(x => x.mes)
      .sort((a, b) => a.mes.resultado - b.mes.resultado).slice(0, MAX_ITENS)
      .map(({ l, mes }) => ({ loja: l.loja.nome, cidade: l.loja.cidade, receita: r2(mes.receita), despesas: r2(mes.despesas), resultado: r2(mes.resultado), margem_pct: r1(mes.margem) })),
    lojas_no_vermelho: diagnosticarLojas(porLoja, chave).slice(0, 10).map(d => ({
      loja: d.loja.nome, resultado: r2(d.resultado), meses_seguidos: d.meses, falta_vender: d.falta == null ? null : r2(d.falta),
      despesas_que_pesam: d.pesam.map(p => ({ categoria: rotulos(p.categoria, 'saida'), valor: r2(p.valor), pct_da_receita: r1(p.pct), pct_media_outras_lojas: r1(p.pctOutras) })),
      sugestoes: d.sugestoes,
    })),
    ...(lojas.length && semLoja > 0 && { receita_sem_loja_ultimos_12_meses: r2(semLoja) }),
    previsao_6_meses: previsao && {
      tendencia: previsao.tendencia, ajuste_por_mes: r2(previsao.ajuste), sobra_livre: r2(previsao.disponivel),
      meses: previsao.linhas.map(l => ({ mes: `${Math.floor(l.chave / 12)}-${pad((l.chave % 12) + 1)}`, receitas: r2(l.receitas), despesas: r2(l.despesas), resultado: r2(l.resultado) })),
      o_que_mais_pesa: previsao.efeitos.slice(0, 3).filter(e => e.efeito < 0)
        .map(e => ({ de: e.tipo === 'entrada' ? 'Queda nas receitas' : rotulos(e.categoria, 'saida'), por_mes: r2(e.efeito) })),
    },
  };
}

/** O que a pessoa contou da empresa (Ajustes → Empresa), para a IA conhecer o negócio. '' se nada. */
export async function perfilDaEmpresa(pool, userId) {
  const { rows: [p] } = await pool.query(
    `select p.ramo, p.regime, p.sobre, (select count(*)::int from lojas where user_id = u.id and ativa) as lojas,
            (select count(*)::int from equipe where user_id = u.id and ativo) as equipe
       from usuarios u left join empresa_perfil p on p.user_id = u.id where u.id = $1`, [userId]);
  if (!p) return '';
  return [
    p.ramo && `Ramo: ${p.ramo}.`, p.regime && `Regime: ${REGIMES[p.regime] ?? p.regime}.`,
    p.lojas > 0 && `Lojas ativas: ${p.lojas}.`, p.equipe > 0 && `Pessoas na equipe: ${p.equipe}.`,
    p.sobre && `Nas palavras do dono: "${String(p.sobre).replace(/\s+/g, ' ')}"`,
  ].filter(Boolean).join(' ');
}

import { estado } from './estado.js';
import { doMes, valorEfetivo } from './calculos.js';
import { categoriasDe, infoCategoria } from './categorias.js';
import { fmt, fmtPct } from './formato.js';
import { anoDe, mesDe, nomeMes } from './datas.js';

/* ------------------------------------------------------------------ *
 *  Limite de gastos por categoria
 *
 *  Cada linha de estado.limites diz: "a partir do mês `chave`, o limite
 *  da categoria é `valor`" (valor null = sem limite dali em diante). O
 *  limite de um mês é o da linha mais recente até ele.
 *
 *  Gasto = despesas do mês na categoria (o valor que conta, depois dos
 *  abatimentos). Pago entra sempre; pendente é o "previsto".
 * ------------------------------------------------------------------ */

/** A partir daqui (em % do limite) a categoria está perto do limite. */
export const PERTO_DO_LIMITE = 80;

const centavos = v => Math.round(v * 100) / 100;

/** chave do mês → "2026-12", o formato de mês da API de limites. */
export function mesDaChave(chave) {
  return `${anoDe(chave)}-${String(mesDe(chave) + 1).padStart(2, '0')}`;
}

/** Limite da categoria no mês, ou null quando não há. */
export function limiteDe(categoria, chave) {
  let achado = null;
  for (const l of estado.limites) {
    if (l.categoria === categoria && l.chave <= chave && (!achado || l.chave > achado.chave)) achado = l;
  }
  return achado?.valor > 0 ? achado.valor : null;
}

/** 'bom' (até 80%), 'atencao' (de 80% a 100%) ou 'critico' (passou do limite). */
export function situacaoDo(percentual) {
  if (percentual > 100) return 'critico';
  if (percentual >= PERTO_DO_LIMITE) return 'atencao';
  return 'bom';
}

/** Despesas do mês por categoria: { pago, pendente }. */
function gastosPorCategoria(chave) {
  const mapa = new Map();
  doMes(chave).filter(t => t.tipo === 'saida').forEach(t => {
    const id = t.categoria || '';
    const g = mapa.get(id) || { pago: 0, pendente: 0 };
    g[t.status === 'pendente' ? 'pendente' : 'pago'] += valorEfetivo(t);
    mapa.set(id, g);
  });
  return mapa;
}

/**
 * Situação de cada categoria de despesa no mês, na ordem fixa das
 * categorias. Também traz categorias antigas que tenham limite.
 * Com comPrevistos, o que está pendente conta como usado.
 */
export function usoDosLimites(chave, { comPrevistos = true } = {}) {
  const contexto = estado.contexto;
  const gastos = gastosPorCategoria(chave);
  const ids = categoriasDe(contexto, 'saida').map(c => c.id);
  estado.limites.forEach(l => { if (!ids.includes(l.categoria) && limiteDe(l.categoria, chave)) ids.push(l.categoria); });

  return ids.map(id => {
    const info = infoCategoria(id, contexto, 'saida');
    const limite = limiteDe(id, chave);
    const g = gastos.get(id) || { pago: 0, pendente: 0 };
    // Em centavos: somas de float não podem fazer "R$ 800,00 de R$ 800,00" virar "passou".
    const pago = centavos(g.pago), pendente = centavos(g.pendente);
    const usado = centavos(pago + (comPrevistos ? pendente : 0));
    const percentual = limite ? (usado / limite) * 100 : null;
    return {
      id, rotulo: info.rotulo, cor: info.cor, icone: info.icone,
      limite, pago, pendente, usado, percentual,
      resta: limite ? centavos(limite - usado) : null,
      situacao: limite ? situacaoDo(percentual) : null,
    };
  });
}

/** Despesas do mês fora das categorias com limite (inclui "sem categoria"). */
export function gastoForaDosLimites(chave, { comPrevistos = true } = {}) {
  return doMes(chave)
    .filter(t => t.tipo === 'saida' && (comPrevistos || t.status !== 'pendente') && !limiteDe(t.categoria || '', chave))
    .reduce((a, t) => a + valorEfetivo(t), 0);
}

/** Média do que foi pago na categoria nos últimos `n` meses com gasto, antes de `chave`. */
export function mediaDaCategoria(categoria, chave, n = 3) {
  const totais = [];
  for (let k = chave - 1; k >= chave - 12 && totais.length < n; k--) {
    const total = doMes(k)
      .filter(t => t.tipo === 'saida' && t.status === 'pago' && (t.categoria || '') === categoria)
      .reduce((a, t) => a + valorEfetivo(t), 0);
    if (total) totais.push(total);
  }
  return totais.length ? +(totais.reduce((a, v) => a + v, 0) / totais.length).toFixed(2) : null;
}

/* ------------------------------------------------------------------ *
 *  Aviso ao lançar uma despesa
 * ------------------------------------------------------------------ */

/** Quanto da categoria está comprometido no mês (pago + previsto), ou null sem limite. */
export function comprometido(categoria, chave) {
  const limite = categoria ? limiteDe(categoria, chave) : null;
  if (!limite) return null;
  const usado = centavos(doMes(chave)
    .filter(t => t.tipo === 'saida' && t.categoria === categoria)
    .reduce((a, t) => a + valorEfetivo(t), 0));
  return { limite, usado, percentual: (usado / limite) * 100 };
}

/**
 * Recado quando um lançamento faz a categoria chegar perto do limite ou
 * passar dele. `antes` é o comprometido() lido antes de salvar.
 * Devolve { mensagem, tipo } para o toast, ou null.
 */
export function avisoDeLimite(categoria, chave, antes) {
  const depois = comprometido(categoria, chave);
  if (!depois) return null;
  const pAntes = antes?.percentual ?? 0;
  const nome = infoCategoria(categoria, estado.contexto, 'saida').rotulo;
  const mes = nomeMes(chave).toLowerCase();
  if (depois.percentual > 100 && pAntes <= 100) {
    return { tipo: 'erro', mensagem: `${nome} passou do limite de ${mes}: ${fmt(depois.usado)} de ${fmt(depois.limite)}.` };
  }
  if (depois.percentual >= PERTO_DO_LIMITE && pAntes < PERTO_DO_LIMITE) {
    return { tipo: 'aviso', mensagem: `${nome} chegou a ${fmtPct(Math.floor(depois.percentual))} do limite de ${mes}.` };
  }
  return null;
}

/* ------------------------------------------------------------------ *
 *  Linha do tempo (modo demonstração)
 *
 *  Mesma regra da API (backend/src/rotas/limites.js), para o backend em
 *  memória: muda o limite de `mes` em diante, ou só nele, e deixa a
 *  lista enxuta. pontos: [{ mes: 'AAAA-MM', valor }].
 * ------------------------------------------------------------------ */

function mesSeguinte(mes) {
  const [ano, m] = mes.split('-').map(Number);
  return m === 12 ? `${ano + 1}-01` : `${ano}-${String(m + 1).padStart(2, '0')}`;
}

export function novaLinhaDoTempo(pontos, mes, valor, soEsteMes = false) {
  const mapa = new Map(pontos.map(p => [p.mes, p.valor]));
  const vigente = alvo => {
    let achado = null;
    for (const m of mapa.keys()) if (m <= alvo && (achado == null || m > achado)) achado = m;
    return achado == null ? null : mapa.get(achado);
  };
  if (soEsteMes) {
    const seguinte = mesSeguinte(mes);
    if (!mapa.has(seguinte)) mapa.set(seguinte, vigente(mes));
  }
  mapa.set(mes, valor);

  const enxuta = [];
  let anterior = null;
  for (const [m, v] of [...mapa].sort(([a], [b]) => a.localeCompare(b))) {
    if (v === anterior) continue;
    enxuta.push({ mes: m, valor: v });
    anterior = v;
  }
  return enxuta;
}

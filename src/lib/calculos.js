import { estado } from './estado.js';
import { pct } from './formato.js';
import { hojeIso } from './datas.js';

/* ------------------------------------------------------------------ *
 *  Seleções e resumos (sempre sobre o espaço atual)
 * ------------------------------------------------------------------ */

/** Valor que conta nos cálculos: o restante depois dos abatimentos. */
export function valorEfetivo(t) {
  return Number(t.valor_restante ?? t.valor);
}

export function acharTransacao(id) {
  return estado.transacoes.find(t => t.id === id);
}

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
 *  Regra 50-30-20: quanto da base foi gasto e quanto sobrou
 * ------------------------------------------------------------------ */

export function avaliarEquilibrio(base, gastos) {
  const pGastos = pct(gastos, base);
  const sobra   = base - gastos;
  const pSobra  = pct(Math.max(0, sobra), base);
  let status, texto;
  if (sobra < 0)                         { status = 'critico'; texto = 'Gastos acima da renda'; }
  else if (pSobra >= 20 && pGastos <= 50) { status = 'bom';     texto = 'Equilibrado'; }
  else if (pSobra >= 20)                  { status = 'atencao'; texto = 'Gastos acima de 50%'; }
  else                                    { status = 'atencao'; texto = 'Guardando menos de 20%'; }
  // Cor de cada barra: vermelho só quando os gastos passam da renda.
  const statusGastos = pGastos > 100 ? 'critico' : pGastos > 50 ? 'atencao' : 'bom';
  const statusSobra  = pSobra >= 20 ? 'bom' : sobra > 0 ? 'atencao' : 'critico';
  return { pGastos, pSobra, sobra, status, texto, statusGastos, statusSobra };
}

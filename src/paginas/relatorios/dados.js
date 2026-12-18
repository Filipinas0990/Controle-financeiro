import { doContexto, valorEfetivo } from '../../lib/calculos.js';
import { infoCategoria } from '../../lib/categorias.js';
import { indiceDoIntervalo } from './periodo.js';

/* ------------------------------------------------------------------ *
 *  Dados dos relatórios
 * ------------------------------------------------------------------ */

/** Lançamentos do período; sem `naoPagas`, só o que já foi pago/recebido. */
export function lancamentosDoPeriodo(p, naoPagas) {
  return doContexto().filter(t => t.dataEf >= p.de && t.dataEf <= p.ate && (naoPagas || t.status === 'pago'));
}

/**
 * Total por categoria, da maior para a menor: [{ id, rotulo, cor, icone, valor, valores }].
 * Com `faixas`, `valores` traz o total de cada intervalo.
 */
export function porCategoria(lista, tipo, contexto, faixas = null) {
  const mapa = new Map();
  lista.filter(t => t.tipo === tipo).forEach(t => {
    const id = t.categoria || '';
    let c = mapa.get(id);
    if (!c) {
      const info = infoCategoria(id, contexto, tipo);
      mapa.set(id, c = { id, rotulo: info.rotulo, cor: info.cor, icone: info.icone, valor: 0, valores: faixas ? faixas.map(() => 0) : null });
    }
    const v = valorEfetivo(t);
    c.valor += v;
    if (faixas) c.valores[indiceDoIntervalo(faixas, t.dataEf)] += v;
  });
  return [...mapa.values()].sort((a, b) => b.valor - a.valor);
}

/**
 * Entradas, saídas, resultado e saldo de cada intervalo. O saldo soma os
 * resultados desde o início do período. `acumulado` soma também entradas e saídas.
 */
export function fluxoPorIntervalo(lista, faixas, acumulado = false) {
  const linhas = faixas.map(f => ({ ...f, entradas: 0, saidas: 0 }));
  lista.forEach(t => {
    const l = linhas[indiceDoIntervalo(faixas, t.dataEf)];
    if (t.tipo === 'entrada') l.entradas += valorEfetivo(t); else l.saidas += valorEfetivo(t);
  });
  let e = 0, s = 0, saldo = 0;
  return linhas.map(l => {
    if (acumulado) { e += l.entradas; s += l.saidas; l.entradas = e; l.saidas = s; }
    l.resultado = l.entradas - l.saidas;
    saldo = acumulado ? l.resultado : saldo + l.resultado;
    l.saldo = saldo;
    return l;
  });
}

/* "1.111,11" (sem R$, como nas tabelas) e "100,00%" */
const DUAS_CASAS = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
const limpar = v => Math.round(v * 100) / 100 || 0;   // || 0 tira o "-0,00"
export const num = v => limpar(v).toLocaleString('pt-BR', DUAS_CASAS);
export const porcento = (v, total) => `${(total ? (v / total) * 100 : 0).toLocaleString('pt-BR', DUAS_CASAS)}%`;
export const reais = v => `R$ ${num(v)}`;

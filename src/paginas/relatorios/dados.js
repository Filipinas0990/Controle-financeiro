import { estado } from '../../lib/estado.js';
import { doContexto, valorEfetivo, metaDoMes } from '../../lib/calculos.js';
import { pct, semAcento } from '../../lib/formato.js';
import { rotuloMes, mesCurto, anoDe, chaveHoje } from '../../lib/datas.js';

/* ------------------------------------------------------------------ *
 *  Dados: meses do calendário com o que foi pago/recebido
 * ------------------------------------------------------------------ */

export function todosOsMeses() {
  const mapa = new Map();
  doContexto().filter(t => t.status === 'pago').forEach(t => {
    let m = mapa.get(t.chave);
    if (!m) mapa.set(t.chave, m = { chave: t.chave, entradas: 0, saidas: 0, transacoes: [] });
    if (t.tipo === 'entrada') m.entradas += valorEfetivo(t); else m.saidas += valorEfetivo(t);
    m.transacoes.push(t);
  });
  if (!mapa.size) return [];

  // Eixo de tempo honesto: meses sem movimento aparecem zerados, não somem.
  const chaves = [...mapa.keys()];
  const meses = [];
  for (let c = Math.min(...chaves); c <= Math.max(chaveHoje(), ...chaves); c++) {
    const m = mapa.get(c) || { chave: c, entradas: 0, saidas: 0, transacoes: [] };
    meses.push({ ...m, saldo: m.entradas - m.saidas, nome: rotuloMes(m.chave), metaRenda: metaDoMes(c) });
  }
  return meses;
}

/** Período escolhido (6, 12 ou todos os meses) e o período anterior de mesmo tamanho. */
export function recortar(meses) {
  const periodo = estado.periodoRel;
  if (!periodo) return { atual: meses, anterior: [] };
  return { atual: meses.slice(-periodo), anterior: meses.slice(-2 * periodo, -periodo) };
}

export function agregar(meses) {
  const entradas = meses.reduce((a, m) => a + m.entradas, 0);
  const saidas   = meses.reduce((a, m) => a + m.saidas, 0);
  const comMovimento = meses.filter(m => m.entradas || m.saidas).length;
  return {
    entradas, saidas, saldo: entradas - saidas, qtdMeses: comMovimento,
    positivos:     meses.filter(m => m.saldo > 0).length,
    negativos:     meses.filter(m => m.saldo < 0).length,
    mediaEntradas: comMovimento ? entradas / comMovimento : 0,
    mediaSaidas:   comMovimento ? saidas / comMovimento : 0,
    taxaPoupanca:  pct(entradas - saidas, entradas),
    comprometido:  pct(saidas, entradas),
  };
}

export const rotuloCurto = (c, i, lista) => {
  const virada = i === 0 || anoDe(c) !== anoDe(lista[i - 1].chave);
  return virada ? `${mesCurto(c)}/${String(anoDe(c)).slice(2)}` : mesCurto(c);
};

/** Agrupa despesas pela descrição, sem diferenciar maiúsculas e acentos. */
export const chaveDescricao = d => semAcento(String(d || 'Sem descrição').trim().toLowerCase());

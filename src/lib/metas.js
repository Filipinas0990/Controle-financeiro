import { api } from './api.js';
import { criarLoja } from './loja.js';
import { chaveDe, chaveHoje, deIso, mesCurto, anoDe } from './datas.js';

/* ------------------------------------------------------------------ *
 *  Metas financeiras (/api/v1/metas): quanto guardar e até quando
 *
 *  Ficam numa loja própria (ler com useLoja(metas)): só a página de
 *  Ajustes usa, então não entram na carga inicial do app.
 * ------------------------------------------------------------------ */

export const metas = criarLoja({ contexto: null, lista: null, erro: null });

const ordenar = lista => [...lista].sort((a, b) =>
  (a.prazo ?? '9999').localeCompare(b.prazo ?? '9999') || String(a.criado_em).localeCompare(String(b.criado_em)));

export async function carregarMetas(contexto) {
  metas.definir({ contexto, lista: null, erro: null });
  try {
    const lista = await api(`/metas?contexto=${contexto}`);
    if (metas.ler().contexto === contexto) metas.definir({ contexto, lista: ordenar(lista), erro: null });
  } catch (erro) {
    if (metas.ler().contexto === contexto) metas.definir({ contexto, lista: null, erro });
  }
}

export async function criarMeta(dados) {
  const meta = await api('/metas', { metodo: 'POST', corpo: dados });
  metas.definir(s => ({ ...s, lista: ordenar([...(s.lista ?? []), meta]) }));
  return meta;
}

export async function salvarMeta(id, campos) {
  const meta = await api(`/metas/${id}`, { metodo: 'PATCH', corpo: campos });
  metas.definir(s => ({ ...s, lista: ordenar((s.lista ?? []).map(m => (m.id === id ? meta : m))) }));
  return meta;
}

export async function apagarMeta(id) {
  await api(`/metas/${id}`, { metodo: 'DELETE' });
  metas.definir(s => ({ ...s, lista: (s.lista ?? []).filter(m => m.id !== id) }));
}

/**
 * Situação de uma meta para mostrar no cartão:
 * { pct, falta, cumprida, prazoTexto, vencida, porMes }
 * porMes: quanto guardar por mês para chegar no prazo (conta o mês atual).
 */
export function situacaoDaMeta(meta) {
  const falta = Math.max(0, meta.valor_alvo - meta.valor_guardado);
  const pct = Math.min(100, Math.round((meta.valor_guardado / meta.valor_alvo) * 100));
  const cumprida = falta === 0;
  if (!meta.prazo) return { pct, falta, cumprida, prazoTexto: null, vencida: false, porMes: null };
  const chavePrazo = chaveDe(deIso(meta.prazo));
  const meses = chavePrazo - chaveHoje() + 1;
  return {
    pct, falta, cumprida,
    prazoTexto: `${mesCurto(chavePrazo)}/${anoDe(chavePrazo)}`,
    vencida: !cumprida && meses < 1,
    porMes: !cumprida && meses >= 1 ? +(falta / meses).toFixed(2) : null,
  };
}

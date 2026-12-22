import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { estado } from '../../lib/estado.js';
import { categoriasDe } from '../../lib/categorias.js';
import { TIPOS_TREINO } from '../../../../backend/src/compartilhado/treinos.js';

/* ------------------------------------------------------------------ *
 *  Nomes do que a fonte filtra (listas, projetos, tipos de treino,
 *  matérias, categorias), para mostrar "Treinos · corrida · km".
 *  As matérias são lidas uma vez da API e ficam guardadas.
 * ------------------------------------------------------------------ */

let materiasGuardadas = null;
let pedido = null;

export function lerMaterias() {
  if (materiasGuardadas) return Promise.resolve(materiasGuardadas);
  pedido ??= api('/materias').then((m) => { materiasGuardadas = m; return m; }).finally(() => { pedido = null; });
  return pedido;
}

export function nomesDasFontes(materias = materiasGuardadas ?? []) {
  const categorias = ['pessoal', 'empresa'].flatMap(ctx => ['saida', 'entrada'].flatMap(t => categoriasDe(ctx, t, { escondidas: true })));
  return {
    listas: Object.fromEntries(estado.listasTarefas.map(l => [l.id, l.nome])),
    projetos: Object.fromEntries(estado.projetos.map(p => [p.id, p.nome])),
    tipos: { ...TIPOS_TREINO },
    materias: Object.fromEntries(materias.map(m => [m.id, m.nome])),
    categorias: Object.fromEntries(categorias.map(c => [c.id, c.rotulo])),
  };
}

/** Os nomes, lendo as matérias só quando alguma fonte precisa. */
export function useNomesDasFontes(precisa = true) {
  const [materias, setMaterias] = useState(materiasGuardadas);
  useEffect(() => {
    if (!precisa || materias) return undefined;
    let vivo = true;
    lerMaterias().then(m => vivo && setMaterias(m)).catch(() => {});
    return () => { vivo = false; };
  }, [precisa, materias]);
  return nomesDasFontes(materias ?? []);
}

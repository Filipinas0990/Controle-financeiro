import { api } from './api.js';
import { estado, avisarMudanca } from './estado.js';
import { AREAS, GRUPOS_AREAS } from '../../../backend/src/compartilhado/areas.js';

/* ------------------------------------------------------------------ *
 *  Áreas do menu (o que cada conta escolheu ver)
 *
 *  A conta guarda as desligadas (estado.usuario.areas_ocultas). null =
 *  ainda não escolheu: o app pergunta uma vez. Na demonstração aparece
 *  tudo. Desligar só tira do menu; o link direto continua abrindo.
 * ------------------------------------------------------------------ */

export { AREAS, GRUPOS_AREAS };

/** Itens do menu lateral, na ordem. Visão geral fica sempre. */
export const ITENS_MENU = [
  { id: 'visao-geral', rotulo: 'Visão geral' },
  { id: 'transacoes',  rotulo: 'Transações' },
  { id: 'assistente',  rotulo: 'Assistente IA', icone: 'brilho' },
  { id: 'agenda',      rotulo: 'Agenda', icone: 'calendario' },
  { id: 'tarefas',     rotulo: 'Tarefas', icone: 'tarefas' },
  { id: 'metas',       rotulo: 'Metas', icone: 'alvo' },
  { id: 'treinos',     rotulo: 'Treinos', icone: 'haltere' },
  { id: 'estudos',     rotulo: 'Estudos', icone: 'capelo' },
  { id: 'projecoes',   rotulo: 'Projeções' },
  { id: 'relatorios',  rotulo: 'Relatórios' },
];

// Só as áreas que ainda existem (Limites saiu do menu e virou aba de Relatórios).
export const areasOcultas = (e = estado) => (e.demo ? [] : (e.usuario?.areas_ocultas ?? []).filter(id => id in AREAS));
export const areaVisivel = (id, ocultas = areasOcultas()) => !ocultas.includes(id);
export const itensVisiveis = (ocultas = areasOcultas()) => ITENS_MENU.filter(i => areaVisivel(i.id, ocultas));

/** Primeiro acesso: a conta ainda não escolheu as áreas. */
export const precisaEscolherAreas = (e = estado) => !e.demo && !!e.usuario && e.usuario.areas_ocultas == null;

/** Grava a lista inteira das desligadas; o menu muda na hora. */
export async function salvarAreas(ocultas) {
  const r = await api('/conta/menu', { metodo: 'PUT', corpo: { ocultas } });
  if (estado.usuario) {
    estado.usuario = { ...estado.usuario, ...r.usuario };
    avisarMudanca();
  }
  return r;
}

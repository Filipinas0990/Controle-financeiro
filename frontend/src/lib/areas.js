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

/**
 * Itens do menu lateral, na ordem. Visão geral fica sempre. O grupo só separa
 * com um traço; cor = cor da área no ícone (sem cor, usa a do texto).
 */
export const ITENS_MENU = [
  { id: 'visao-geral', rotulo: 'Visão geral', grupo: 1 },
  { id: 'transacoes',  rotulo: 'Transações', grupo: 1 },
  { id: 'assistente',  rotulo: 'Assistente IA', icone: 'brilho', grupo: 1 },
  { id: 'agenda',      rotulo: 'Agenda', icone: 'calendario', grupo: 1 },
  { id: 'tarefas',     rotulo: 'Tarefas', icone: 'tarefas', grupo: 1 },
  { id: 'metas',       rotulo: 'Metas', icone: 'alvo', grupo: 1 },
  { id: 'lojas',       rotulo: 'Lojas', icone: 'loja', grupo: 2, cor: 'trabalho' },
  { id: 'dre',         rotulo: 'DRE', icone: 'documento', grupo: 2, cor: 'trabalho' },
  { id: 'caixa',       rotulo: 'Fluxo de caixa', icone: 'fluxo', grupo: 2, cor: 'financas' },
  { id: 'vendas',      rotulo: 'Vendas', icone: 'sacola', grupo: 2, cor: 'compras' },
  { id: 'clientes',    rotulo: 'Clientes', icone: 'pessoas', grupo: 2, cor: 'compras' },
  { id: 'equipe',      rotulo: 'Equipe', icone: 'cracha', grupo: 2, cor: 'estudos' },
  { id: 'projecoes',   rotulo: 'Projeções', grupo: 3, cor: 'financas' },
  { id: 'relatorios',  rotulo: 'Relatórios', grupo: 3, cor: 'financas' },
  { id: 'treinos',     rotulo: 'Treinos', icone: 'haltere', grupo: 3, cor: 'treinos' },
  { id: 'estudos',     rotulo: 'Estudos', icone: 'capelo', grupo: 3, cor: 'estudos' },
];

/** Os módulos da empresa só existem nas contas de empresa. */
export const areaDisponivel = (id, contexto = estado.contexto) => !AREAS[id]?.so || AREAS[id].so === contexto;

// Só as áreas que ainda existem (Limites saiu do menu e virou aba de Relatórios).
export const areasOcultas = (e = estado) => (e.demo ? [] : (e.usuario?.areas_ocultas ?? []).filter(id => id in AREAS));
export const areaVisivel = (id, ocultas = areasOcultas(), contexto = estado.contexto) => areaDisponivel(id, contexto) && !ocultas.includes(id);
export const itensVisiveis = (ocultas = areasOcultas(), contexto = estado.contexto) => ITENS_MENU.filter(i => areaVisivel(i.id, ocultas, contexto));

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

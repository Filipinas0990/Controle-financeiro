import { semAcento } from '../../lib/formato.js';

/* ------------------------------------------------------------------ *
 *  Filtros da lista de transações
 * ------------------------------------------------------------------ */

export const FILTROS_TIPO = [
  { valor: 'todas',     rotulo: 'Todas',     conta: () => true },
  { valor: 'entrada',   rotulo: 'Receitas',  conta: t => t.tipo === 'entrada' },
  { valor: 'saida',     rotulo: 'Despesas',  conta: t => t.tipo === 'saida' },
  { valor: 'pendentes', rotulo: 'Pendentes', conta: t => t.status === 'pendente' },
];

/** filtros = { tipo, busca, categoria }; categoria "__sem" = sem categoria. */
export function filtrar(lista, filtros) {
  const filtroTipo = FILTROS_TIPO.find(x => x.valor === filtros.tipo) || FILTROS_TIPO[0];
  const busca = semAcento(filtros.busca.trim().toLowerCase());
  return lista.filter(t => {
    if (!filtroTipo.conta(t)) return false;
    if (filtros.categoria === '__sem') { if (t.categoria) return false; }
    else if (filtros.categoria && t.categoria !== filtros.categoria) return false;
    return !busca || semAcento(`${t.descricao} ${t.observacao || ''}`.toLowerCase()).includes(busca);
  });
}

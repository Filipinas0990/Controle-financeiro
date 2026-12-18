import { useEstado } from '../../hooks/useEstado.js';
import { GRUPOS } from '../../lib/agenda.js';
import { alternarFiltroAgenda } from '../../lib/acoes-agenda.js';
import { abrirModal } from '../../lib/modais.js';
import { cx } from '../../estilos/classes.js';

const link = 'bg-transparent text-sm font-bold text-verde-700 cursor-pointer hover:underline';

/** Pílulas que ligam/desligam cada grupo no calendário, com quantos há no mês. */
export function FiltrosAgenda({ itensDoMes }) {
  const { filtrosAgenda } = useEstado();
  const contagem = Object.fromEntries(Object.keys(GRUPOS).map(g => [g, 0]));
  itensDoMes.forEach(i => { contagem[i.grupo] += 1; });

  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3">
      <div className="flex flex-wrap gap-2.5" role="group" aria-label="Mostrar no calendário">
        {Object.entries(GRUPOS).map(([id, g]) => {
          const ligado = filtrosAgenda[id];
          return (
            <button
              key={id}
              type="button"
              aria-pressed={ligado}
              title={ligado ? `Esconder ${g.rotulo.toLowerCase()}` : `Mostrar ${g.rotulo.toLowerCase()}`}
              onClick={() => alternarFiltroAgenda(id)}
              className={cx(
                'inline-flex h-8 items-center gap-2 rounded-full border bg-superficie px-3 text-xs font-semibold cursor-pointer transition-colors duration-150',
                ligado ? 'border-borda-forte text-texto hover:bg-superficie-2' : 'border-dashed border-borda-forte text-texto-3 hover:text-texto-2',
              )}
            >
              <span className={cx('size-2 rounded-full', ligado ? g.ponto : 'bg-borda-forte')} aria-hidden="true" />
              {g.rotulo}
              <span className="font-medium text-texto-3 tabular-nums">{contagem[id]}</span>
            </button>
          );
        })}
      </div>
      <div className="ml-auto flex items-center gap-6 print:hidden">
        <button type="button" className={link} onClick={() => abrirModal('agenda-ajuda')}>Como funciona</button>
        <button type="button" className={link} onClick={() => window.print()}>Imprimir</button>
      </div>
    </div>
  );
}

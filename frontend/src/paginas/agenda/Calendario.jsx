import { GRUPOS } from '../../lib/agenda.js';
import { abrirItem } from '../../lib/acoes-agenda.js';
import { abrirModal } from '../../lib/modais.js';
import { fmt } from '../../lib/formato.js';
import { chaveDoIso, dataLonga, diaDoIso, hojeIso } from '../../lib/datas.js';
import { cx } from '../../estilos/classes.js';

/* ------------------------------------------------------------------ *
 *  Calendário do mês
 *
 *  No desktop cada dia mostra até 3 itens (o resto vira "+N mais").
 *  No celular os dias são pequenos: só pontinhos coloridos, e tocar no
 *  dia abre a lista dele.
 * ------------------------------------------------------------------ */

const SEMANA = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const MAX_ITENS = 3;
const telaPequena = () => !window.matchMedia('(min-width: 40rem)').matches;

function dica(item) {
  if (item.origem === 'compromisso') {
    return [item.hora, item.titulo, item.compromisso.local].filter(Boolean).join(' · ');
  }
  return `${item.titulo} · ${fmt(item.valor)} · ${GRUPOS[item.grupo].rotulo}`;
}

function Chip({ item }) {
  const g = GRUPOS[item.grupo];
  return (
    <button
      type="button"
      title={dica(item)}
      onClick={e => { e.stopPropagation(); abrirItem(item); }}
      className={cx(
        'flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-left text-2xs font-medium cursor-pointer transition-[filter] duration-150 hover:brightness-95',
        g.chip,
      )}
    >
      <span className={cx('size-1.5 shrink-0 rounded-full', g.ponto)} aria-hidden="true" />
      {item.hora && <b className="shrink-0 font-mono font-semibold">{item.hora}</b>}
      <span className={cx('truncate', item.concluido && 'line-through')}>{item.titulo}</span>
    </button>
  );
}

function Dia({ data, doMes, ehHoje, passou, itens }) {
  const mostrar = itens.length > MAX_ITENS ? itens.slice(0, MAX_ITENS - 1) : itens;
  const resto = itens.length - mostrar.length;
  const abrirDia = () => abrirModal('dia-agenda', { data });
  // Desktop: clicar no dia marca um compromisso nele. Celular: abre a lista do dia.
  const aoClicar = () => (telaPequena() ? abrirDia() : abrirModal('compromisso', { data }));

  return (
    <div
      onClick={aoClicar}
      className={cx(
        'flex min-h-16 min-w-0 flex-col gap-1 border-t border-l border-borda/80 p-1 cursor-pointer transition-colors duration-150 [&:nth-child(7n+1)]:border-l-0',
        'sm:min-h-31 sm:gap-1.5 sm:p-2 print:min-h-24',
        ehHoje ? 'bg-marca-100/80' : 'hover:bg-superficie/70',
      )}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={e => { e.stopPropagation(); aoClicar(); }}
          aria-label={`${dataLonga(data)}${ehHoje ? ' (hoje)' : ''}: ${itens.length ? `${itens.length} na agenda` : 'nada marcado'}`}
          className={cx(
            'grid size-6.5 place-items-center rounded-full text-xs tabular-nums cursor-pointer sm:size-7.5 sm:text-sm',
            ehHoje ? 'bg-marca-600 font-bold text-sobre-marca'
              : !doMes ? 'font-medium text-texto-3/60'
              : passou ? 'font-medium text-texto-3'
              : 'font-semibold text-texto',
          )}
        >
          {diaDoIso(data)}
        </button>
        {ehHoje && <span className="hidden text-2xs font-bold text-marca-700 sm:inline">Hoje</span>}
      </div>

      <div className={cx('hidden min-w-0 flex-col gap-1 sm:flex', !doMes && 'opacity-60')}>
        {mostrar.map(item => <Chip key={item.chave} item={item} />)}
        {resto > 0 && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); abrirDia(); }}
            className="self-start rounded-md bg-transparent px-2 py-0.5 text-2xs font-bold text-texto-2 cursor-pointer hover:bg-superficie hover:text-texto"
          >
            +{resto} mais
          </button>
        )}
      </div>

      {itens.length > 0 && (
        <div className="flex flex-wrap gap-0.75 px-1 sm:hidden" aria-hidden="true">
          {itens.slice(0, 6).map(i => <span key={i.chave} className={cx('size-1.5 rounded-full', GRUPOS[i.grupo].ponto)} />)}
        </div>
      )}
    </div>
  );
}

export function Calendario({ c, dias, itens }) {
  const hoje = hojeIso();
  const porDia = new Map();
  itens.forEach(i => { if (!porDia.has(i.data)) porDia.set(i.data, []); porDia.get(i.data).push(i); });

  return (
    <div className="overflow-hidden rounded-2xl border border-borda/80 bg-superficie-2">
      <div className="grid grid-cols-7" aria-hidden="true">
        {SEMANA.map(d => (
          <div key={d} className="px-1 py-3 text-center text-3xs font-bold tracking-wider text-texto-2 sm:px-3 sm:text-left sm:text-2xs">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {dias.map(data => (
          <Dia
            key={data}
            data={data}
            doMes={chaveDoIso(data) === c}
            ehHoje={data === hoje}
            passou={data < hoje}
            itens={porDia.get(data) || []}
          />
        ))}
      </div>
    </div>
  );
}

import { useEstado } from '../../hooks/useEstado.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { hojeIso } from '../../lib/datas.js';
import {
  HORIZONTES, periodoDe, andarPeriodo, rotuloDoPeriodo, trechoDoPeriodo, metasDoContexto, ordenarMetas, progressoDaMeta,
} from '../../lib/metas.js';
import { CartaoMeta } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Horizontes (#/metas/horizontes/<ano|trimestre|mes|personalizado>/<período>)
 *  As metas de cada ano, trimestre ou mês, andando de período em período.
 * ------------------------------------------------------------------ */

const ABAS = ['ano', 'trimestre', 'mes', 'personalizado'];
const PERIODO_OK = { ano: /^\d{4}$/, trimestre: /^\d{4}-T[1-4]$/, mes: /^\d{4}-(0[1-9]|1[0-2])$/ };

const ir = (h, p) => { location.hash = p ? `#/metas/horizontes/${h}/${p}` : `#/metas/horizontes/${h}`; };

export function Horizontes({ ctx, horizonte: pedido, periodo: pedidoPeriodo }) {
  const estado = useEstado();
  const hoje = hojeIso();
  const horizonte = ABAS.includes(pedido) ? pedido : 'trimestre';
  const atual = horizonte === 'personalizado' ? null : periodoDe(horizonte, hoje);
  const periodo = horizonte === 'personalizado' ? null : (PERIODO_OK[horizonte].test(pedidoPeriodo ?? '') ? pedidoPeriodo : atual);

  const doCtx = metasDoContexto(estado.metas, ctx).filter(m => m.estado !== 'arquivada');
  const lista = ordenarMetas(doCtx.filter(m => m.horizonte === horizonte && (horizonte === 'personalizado' || m.periodo === periodo)))
    .sort((a, b) => Number(a.estado === 'concluida') - Number(b.estado === 'concluida'));
  const concluidas = lista.filter(m => m.estado === 'concluida').length;
  const media = lista.length ? Math.round(lista.reduce((s, m) => s + progressoDaMeta(m), 0) / lista.length) : 0;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] text-texto sm:text-[30px]">Horizontes</h1>
          <p className="mt-1 text-sm text-texto-2 max-sm:hidden">O que você quer para este ano, este trimestre e este mês.</p>
        </div>
        <button type="button" className={cx(btn('marca'), 'rounded-xl max-sm:h-10 max-sm:px-3.5')}
                onClick={() => abrirModal('nova-meta', { padrao: { ...(ctx === 'tudo' ? {} : { contexto: ctx }), horizonte, periodo } })}>
          <Icone nome="mais" /><span className="max-sm:hidden!">{horizonte === 'personalizado' ? 'Nova meta' : 'Nova meta neste período'}</span><span className="sm:hidden!">Nova</span>
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-borda bg-superficie-2 p-0.75" role="tablist" aria-label="Horizonte">
          {ABAS.map(h => (
            <button key={h} type="button" role="tab" aria-selected={horizonte === h} onClick={() => ir(h)}
                    className={cx('h-7.5 cursor-pointer rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors',
                      horizonte === h ? 'bg-superficie text-texto shadow-opcao' : 'text-texto-2 hover:text-texto')}>
              {HORIZONTES[h]}
            </button>
          ))}
        </div>
      </div>

      {periodo && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-borda bg-superficie px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => ir(horizonte, andarPeriodo(horizonte, periodo, -1))} aria-label="Período anterior"
                    className="grid size-8 cursor-pointer place-items-center rounded-lg text-texto-2 hover:bg-superficie-2 hover:text-texto">
              <Icone nome="chev-esq" className="size-4.5" />
            </button>
            <div className="min-w-44 px-1 text-center">
              <p className="text-md font-bold text-texto first-letter:uppercase">{rotuloDoPeriodo(horizonte, periodo)}</p>
              <p className="text-2xs text-texto-3">{trechoDoPeriodo(horizonte, periodo)}</p>
            </div>
            <button type="button" onClick={() => ir(horizonte, andarPeriodo(horizonte, periodo, 1))} aria-label="Próximo período"
                    className="grid size-8 cursor-pointer place-items-center rounded-lg text-texto-2 hover:bg-superficie-2 hover:text-texto">
              <Icone nome="chev-dir" className="size-4.5" />
            </button>
          </div>
          {periodo !== atual && (
            <button type="button" onClick={() => ir(horizonte, atual)} className={btn('secundario', { tamanho: 'sm' })}>Voltar para agora</button>
          )}
          {lista.length > 0 && (
            <p className="text-sm text-texto-2 sm:ml-auto">
              {lista.length} {lista.length === 1 ? 'meta' : 'metas'}{concluidas > 0 && ` · ${concluidas} ${concluidas === 1 ? 'concluída' : 'concluídas'}`} · média <b className="text-texto tabular-nums">{media}%</b>
            </p>
          )}
        </div>
      )}

      {lista.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">
          {lista.map(m => <CartaoMeta key={m.id} meta={m} />)}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-borda px-4 py-10 text-center text-sm text-texto-2">
          {horizonte === 'personalizado'
            ? 'Nenhuma meta sem horizonte: todas estão num ano, trimestre ou mês.'
            : `Nada planejado para ${rotuloDoPeriodo(horizonte, periodo)}. Uma meta por vez já é um bom começo.`}
        </p>
      )}
    </div>
  );
}

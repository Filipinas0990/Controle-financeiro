import { useState } from 'react';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { hojeIso, deIso, isoLocal, MESES } from '../../lib/datas.js';
import { capitalizar } from '../../lib/formato.js';
import { btn, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { estaFechada, salvarTarefa, codigo, acharTarefa } from '../../lib/tarefas.js';
import { IconeEstado, abrirTarefa } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Calendário: mês ou semana, começando no domingo. Cada tarefa fica no
 *  dia do prazo; arrastar para outro dia remarca, arrastar para "Sem
 *  prazo" tira a data. O "+" do dia cria uma tarefa já com aquele prazo.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const mais = (iso, n) => { const d = deIso(iso); return isoLocal(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const domingoDe = iso => mais(iso, -deIso(iso).getDay());

export function FormatoCalendario({ tarefas, exib, aoMudarExib, novaTarefa }) {
  const hoje = hojeIso();
  const [ancora, setAncora] = useState(hoje);
  const [sobre, setSobre] = useState(null);
  const semana = exib.modoCalendario === 'semana';

  const d = deIso(ancora);
  const primeiro = semana ? domingoDe(ancora) : domingoDe(isoLocal(new Date(d.getFullYear(), d.getMonth(), 1)));
  const nDias = semana ? 7 : (() => {
    const ultimo = isoLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    const fimGrade = mais(domingoDe(ultimo), 6);
    return Math.round((deIso(fimGrade) - deIso(primeiro)) / 864e5) + 1;
  })();
  const dias = Array.from({ length: nDias }, (_, i) => mais(primeiro, i));
  const doDia = iso => tarefas.filter(t => t.prazo === iso);
  const semPrazo = tarefas.filter(t => !t.prazo);

  const titulo = semana
    ? `${deIso(dias[0]).getDate()} – ${deIso(dias[6]).getDate()} de ${MESES[deIso(dias[6]).getMonth()]}`
    : `${capitalizar(MESES[d.getMonth()])} de ${d.getFullYear()}`;
  const andar = (n) => {
    if (semana) setAncora(mais(ancora, n * 7));
    else setAncora(isoLocal(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  };

  const arrastavel = t => ({
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id); },
    onDragEnd: () => setSobre(null),
  });
  const alvo = chave => ({
    onDragOver: (e) => { e.preventDefault(); if (sobre !== chave) setSobre(chave); },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSobre(s => (s === chave ? null : s)); },
    onDrop: (e) => {
      e.preventDefault();
      setSobre(null);
      const id = e.dataTransfer.getData('text/plain');
      const t = acharTarefa(id);
      const prazo = chave === 'sem' ? null : chave;
      if (t && t.prazo !== prazo) salvarTarefa(id, { prazo }).catch(avisar);
    },
  });

  return (
    <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-start">
      <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-borda bg-superficie shadow-card">
        <header className="flex flex-wrap items-center gap-2 border-b border-borda px-3 py-2.5">
          <h3 className="mr-auto text-md font-bold text-texto">{titulo}</h3>
          <div className="flex rounded-lg bg-superficie-2 p-0.5">
            {[['mes', 'Mês'], ['semana', 'Semana']].map(([v, r]) => (
              <button key={v} type="button" onClick={() => aoMudarExib({ modoCalendario: v })}
                      className={cx('h-7 cursor-pointer rounded-md px-2.5 text-xs font-semibold', exib.modoCalendario === v ? 'bg-superficie text-texto shadow-xs' : 'text-texto-2')}>{r}</button>
            ))}
          </div>
          <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => setAncora(hoje)}>Hoje</button>
          <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => andar(-1)} aria-label="Anterior"><Icone nome="chev-esq" /></button>
          <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => andar(1)} aria-label="Próximo"><Icone nome="chev-dir" /></button>
        </header>
        <div className="grid grid-cols-7 border-b border-borda bg-superficie-2/60">
          {SEMANA.map(s => <div key={s} className="py-1.5 text-center text-2xs font-bold uppercase tracking-wider text-texto-3">{s}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {dias.map((iso) => {
            const doMes = semana || deIso(iso).getMonth() === d.getMonth();
            const lista = doDia(iso);
            return (
              <div
                key={iso}
                {...alvo(iso)}
                className={cx(
                  'group relative flex flex-col gap-1 border-r border-b border-borda/70 p-1 transition-colors [&:nth-child(7n)]:border-r-0',
                  semana ? 'min-h-[52vh]' : 'min-h-24 sm:min-h-28',
                  !doMes && 'bg-superficie-2/50',
                  sobre === iso && 'bg-marca-50 ring-2 ring-inset ring-marca-600/40',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cx(
                    'grid size-6 place-items-center rounded-full text-xs font-semibold',
                    iso === hoje ? 'bg-marca-600 text-white' : doMes ? 'text-texto-2' : 'text-texto-3',
                  )}>{deIso(iso).getDate()}</span>
                  {novaTarefa && (
                    <button type="button" onClick={() => novaTarefa({ prazo: iso })} aria-label={`Nova tarefa para ${iso}`}
                            className="grid size-6 cursor-pointer place-items-center rounded-md text-texto-3 opacity-0 hover:bg-superficie-2 hover:text-texto group-hover:opacity-100 max-sm:hidden">
                      <Icone nome="mais" className="size-3.75" />
                    </button>
                  )}
                </div>
                {lista.map(t => <Chip key={t.id} t={t} {...arrastavel(t)} />)}
              </div>
            );
          })}
        </div>
      </div>

      <aside
        {...alvo('sem')}
        className={cx(
          'flex w-full shrink-0 flex-col gap-1.5 rounded-2xl border bg-superficie p-2.5 shadow-card transition-colors 2xl:sticky 2xl:top-4 2xl:w-60',
          sobre === 'sem' ? 'border-marca-600/60 bg-marca-50' : 'border-borda',
        )}
      >
        <p className="flex items-center justify-between px-1 text-2xs font-bold uppercase tracking-wider text-texto-3">
          Sem prazo <span>{semPrazo.length}</span>
        </p>
        <div className="flex max-h-[60vh] flex-col gap-1 overflow-y-auto">
          {semPrazo.map(t => <Chip key={t.id} t={t} comCodigo {...arrastavel(t)} />)}
          {!semPrazo.length && <p className="px-1 py-3 text-center text-xs text-texto-3">Arraste uma tarefa para cá para tirar o prazo.</p>}
        </div>
      </aside>
    </div>
  );
}

function Chip({ t, comCodigo = false, ...arrasto }) {
  const fechada = estaFechada(t.estado);
  return (
    <button
      type="button"
      {...arrasto}
      onClick={() => abrirTarefa(t.id)}
      className={cx(
        'flex w-full cursor-pointer items-center gap-1.5 rounded-md border border-borda bg-superficie px-1.5 py-1 text-left text-xs shadow-[0_1px_1px_rgb(13_30_61/0.04)] hover:border-borda-forte active:cursor-grabbing',
        fechada && 'opacity-60',
      )}
      title={`${codigo(t)} · ${t.titulo}`}
    >
      <IconeEstado estado={t.estado} className="size-3.25" />
      {comCodigo && <span className="shrink-0 font-mono text-[10px] text-texto-3">{codigo(t)}</span>}
      <span className={cx('min-w-0 truncate', fechada ? 'text-texto-3 line-through' : 'text-texto')}>{t.titulo}</span>
    </button>
  );
}

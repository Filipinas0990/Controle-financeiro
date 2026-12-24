import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { hojeIso, deIso, isoLocal, diasEntre, MESES_CURTOS } from '../../lib/datas.js';
import { cx } from '../../estilos/classes.js';
import { codigo, estaFechada, salvarTarefa, acharProjeto } from '../../lib/tarefas.js';
import { IconeEstado, abrirTarefa, fmtData } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Linha do tempo: cada tarefa com data vira uma barra do início ao
 *  prazo. Arrastar a barra remarca as duas datas; puxar as pontas muda
 *  só o início ou só o prazo. Tarefa sem data: clique na linha dela,
 *  no dia certo, para marcar o prazo.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');

const ESCALAS = {
  semana:    { dia: 46, antes: 7, depois: 28 },
  mes:       { dia: 26, antes: 14, depois: 75 },
  trimestre: { dia: 9, antes: 30, depois: 180 },
};
const NOMES_DIA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const mais = (iso, n) => { const d = deIso(iso); return isoLocal(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const menor = (a, b) => (a < b ? a : b);
const maior = (a, b) => (a > b ? a : b);

/** [início, fim] da barra (a tarefa pode ter só uma das datas). */
const datasDa = t => [t.inicio ?? t.prazo, t.prazo ?? t.inicio];

export function FormatoLinhaTempo({ tarefas, exib }) {
  const hoje = hojeIso();
  const { dia, antes, depois } = ESCALAS[exib.escala] ?? ESCALAS.mes;
  const rolagem = useRef(null);
  const [arrasto, setArrasto] = useState(null);   // { id, modo, x0, delta }
  const altura = exib.densidade === 'compacta' ? 34 : 42;

  const comData = tarefas.filter(t => t.prazo || t.inicio);
  const semData = tarefas.filter(t => !t.prazo && !t.inicio);

  const [inicio, fim] = useMemo(() => {
    let a = mais(hoje, -antes);
    let b = mais(hoje, depois);
    for (const t of comData) {
      const [x, y] = datasDa(t);
      a = menor(a, maior(x, mais(hoje, -365)));
      b = maior(b, menor(y, mais(hoje, 730)));
    }
    const d = deIso(a);
    return [mais(a, -d.getDay()), mais(b, 7)];
  }, [comData, hoje, antes, depois]);

  const total = diasEntre(inicio, fim) + 1;
  const dias = useMemo(() => Array.from({ length: total }, (_, i) => mais(inicio, i)), [inicio, total]);
  const meses = useMemo(() => {
    const lista = [];
    for (const d of dias) {
      const chave = d.slice(0, 7);
      if (lista.at(-1)?.chave !== chave) lista.push({ chave, inicio: d, n: 0 });
      lista.at(-1).n++;
    }
    return lista;
  }, [dias]);
  const xDe = iso => diasEntre(inicio, iso) * dia;
  const largura = total * dia;

  // Abre já com hoje à vista.
  useLayoutEffect(() => {
    if (rolagem.current) rolagem.current.scrollLeft = Math.max(0, xDe(hoje) - dia * 4);
  }, [exib.escala]);  // eslint-disable-line react-hooks/exhaustive-deps

  function comecar(e, t, modo) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrasto({ id: t.id, modo, x0: e.clientX, delta: 0, moveu: false });
  }
  function mover(e) {
    if (!arrasto) return;
    const dx = e.clientX - arrasto.x0;
    setArrasto(a => ({ ...a, delta: Math.round(dx / dia), moveu: a.moveu || Math.abs(dx) > 3 }));
  }
  function datasArrastadas(t, a = arrasto) {
    const [x, y] = datasDa(t);
    if (!a || a.id !== t.id) return [x, y];
    if (a.modo === 'mover') return [mais(x, a.delta), mais(y, a.delta)];
    if (a.modo === 'inicio') return [menor(mais(x, a.delta), y), y];
    return [x, maior(mais(y, a.delta), x)];
  }
  function terminar(t) {
    const a = arrasto;
    setArrasto(null);
    if (!a) return;
    if (!a.moveu) { if (a.modo === 'mover') abrirTarefa(t.id); return; }
    if (!a.delta) return;
    const [x, y] = datasArrastadas(t, a);
    const campos = {};
    if (a.modo === 'mover') {
      if (t.inicio) campos.inicio = x;
      if (t.prazo) campos.prazo = y;
    } else if (a.modo === 'inicio') {
      campos.inicio = x;
      if (!t.prazo) campos.prazo = y;
    } else {
      campos.prazo = y;
      if (!t.inicio && t.prazo) campos.inicio = t.prazo;
    }
    salvarTarefa(t.id, campos).catch(avisar);
  }

  function marcarPrazo(e, t) {
    const caixa = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - caixa.left) / dia);
    if (i >= 0 && i < total) salvarTarefa(t.id, { prazo: dias[i] }).catch(avisar);
  }

  const fundoDias = (
    <div className="pointer-events-none absolute inset-0 flex">
      {dias.map(d => {
        const sem = deIso(d).getDay();
        return (
          <div key={d} style={{ width: dia }} className={cx(
            'h-full shrink-0',
            exib.escala !== 'trimestre' && (sem === 0 || sem === 6) && 'bg-superficie-2/60',
            exib.escala === 'trimestre' ? sem === 0 && 'border-l border-borda/50' : 'border-l border-borda/40',
          )} />
        );
      })}
      <div className="absolute inset-y-0 w-0.5 bg-laranja-600/80" style={{ left: xDe(hoje) + dia / 2 - 1 }} />
    </div>
  );

  const linha = (t, comBarra) => {
    const [x, y] = datasArrastadas(t);
    const fechada = estaFechada(t.estado);
    const projeto = t.projeto_id ? acharProjeto(t.projeto_id) : null;
    const cor = fechada ? '#94a3b8' : projeto?.cor ?? 'var(--color-marca-600)';
    return (
      <div key={t.id} className="flex border-b border-borda/70 last:border-b-0" style={{ height: altura }}>
        <button
          type="button" onClick={() => abrirTarefa(t.id)}
          className="sticky left-0 z-10 flex w-32 shrink-0 cursor-pointer items-center gap-2 border-r border-borda bg-superficie px-2.5 text-left hover:bg-superficie-2 sm:w-64"
        >
          <IconeEstado estado={t.estado} className="size-3.75" />
          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] font-semibold text-texto-3 max-sm:hidden">{codigo(t)}</span>
          <span className={cx('min-w-0 truncate text-sm', fechada ? 'text-texto-3 line-through' : 'text-texto')}>{t.titulo}</span>
        </button>
        <div
          className={cx('relative shrink-0', !comBarra && 'cursor-copy')}
          style={{ width: largura }}
          onClick={comBarra ? undefined : e => marcarPrazo(e, t)}
          title={comBarra ? undefined : 'Clique no dia para marcar o prazo'}
        >
          {fundoDias}
          {comBarra && (
            <div
              className={cx(
                'group absolute top-1/2 flex -translate-y-1/2 touch-none items-center rounded-md text-[11px] font-semibold text-white shadow-[0_1px_3px_rgb(0_0_0/0.2)] select-none',
                arrasto?.id === t.id ? 'cursor-grabbing ring-2 ring-marca-600/30' : 'cursor-grab',
              )}
              style={{ left: xDe(x) + 2, width: Math.max(dia - 4, (diasEntre(x, y) + 1) * dia - 4), height: altura - 14, background: cor }}
              onPointerDown={e => comecar(e, t, 'mover')}
              onPointerMove={mover}
              onPointerUp={() => terminar(t)}
              onPointerCancel={() => setArrasto(null)}
              title={`${fmtData(x)}${x !== y ? ` → ${fmtData(y)}` : ''}`}
            >
              <span className="pointer-events-none truncate px-2">{(diasEntre(x, y) + 1) * dia > 70 ? t.titulo : ''}</span>
              {['inicio', 'fim'].map(modo => (
                <span
                  key={modo}
                  className={cx('absolute inset-y-0 w-2 cursor-ew-resize rounded-md opacity-0 group-hover:opacity-100 bg-black/15', modo === 'inicio' ? 'left-0' : 'right-0')}
                  onPointerDown={e => comecar(e, t, modo)}
                  onPointerMove={(e) => { e.stopPropagation(); mover(e); }}
                  onPointerUp={(e) => { e.stopPropagation(); terminar(t); }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-borda bg-superficie shadow-card">
      <div ref={rolagem} className="overflow-x-auto [scrollbar-width:thin]">
        <div style={{ width: largura + 256 }} className="min-w-full">
          {/* Cabeçalho: meses e dias */}
          <div className="sticky top-0 z-20 flex border-b border-borda bg-superficie">
            <div className="sticky left-0 z-10 flex w-32 shrink-0 items-end border-r border-borda bg-superficie px-2.5 pb-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3 sm:w-64">
              {comData.length} com data
            </div>
            <div style={{ width: largura }} className="shrink-0">
              <div className="flex border-b border-borda/60">
                {meses.map(m => (
                  <div key={m.chave} style={{ width: m.n * dia }} className="shrink-0 truncate border-l border-borda/60 px-1.5 py-1 text-2xs font-bold text-texto-2">
                    {m.n * dia > 40 ? `${MESES_CURTOS[Number(m.chave.slice(5)) - 1]} ${m.chave.slice(0, 4)}` : ''}
                  </div>
                ))}
              </div>
              <div className="flex">
                {dias.map(d => {
                  const dd = deIso(d);
                  const mostrar = exib.escala !== 'trimestre' || dd.getDay() === 0;
                  return (
                    <div key={d} style={{ width: dia }} className={cx('shrink-0 py-1 text-center text-[10px] leading-tight', d === hoje ? 'font-bold text-laranja-700' : 'text-texto-3')}>
                      {mostrar && (exib.escala === 'semana' ? <>{NOMES_DIA[dd.getDay()]}<br />{dd.getDate()}</> : dd.getDate())}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          {comData.map(t => linha(t, true))}
          {semData.length > 0 && (
            <>
              <div className="sticky left-0 border-y border-borda bg-superficie-2/70 px-2.5 py-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3">
                Sem data · {semData.length}
              </div>
              {semData.map(t => linha(t, false))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

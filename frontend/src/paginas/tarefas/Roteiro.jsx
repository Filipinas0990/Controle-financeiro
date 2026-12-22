import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { abrirModal } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { hojeIso, deIso, isoLocal, diasEntre, MESES_CURTOS } from '../../lib/datas.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import {
  ESTADOS_INICIATIVA, projetosDaConta, iniciativasDaConta, marcosDe, progressoDoProjeto, salvarProjeto, salvarIniciativa,
} from '../../lib/tarefas.js';
import { fmtData, useCelular } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Roteiro: projetos (do início à entrega) e iniciativas na linha do
 *  tempo, em Mês ou Trimestre. Os marcos aparecem como losangos na
 *  linha do projeto. Arrastar a barra remarca o período; puxar as pontas
 *  muda só o início ou só o fim.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const ESCALAS = { mes: { dia: 14, antes: 30, depois: 150 }, trimestre: { dia: 5, antes: 60, depois: 330 } };
const mais = (iso, n) => { const d = deIso(iso); return isoLocal(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const menor = (a, b) => (a < b ? a : b);
const maior = (a, b) => (a > b ? a : b);
// Coluna dos nomes: mais estreita no celular, para sobrar espaço para a linha do tempo.
const NOME = 'var(--nome)';

export function Roteiro() {
  const estado = useEstado();
  const hoje = hojeIso();
  const [escala, setEscala] = useState('mes');
  const celular = useCelular();
  const [arrasto, setArrasto] = useState(null);
  const [verFechados, setVerFechados] = useState(false);
  const rolagem = useRef(null);
  const { dia, antes, depois } = ESCALAS[escala];

  const projetos = projetosDaConta().filter(p => verFechados || !['concluido', 'cancelado'].includes(p.estado));
  const iniciativas = iniciativasDaConta();
  const comData = projetos.filter(p => p.inicio || p.entrega);

  const [inicio, fim] = useMemo(() => {
    let a = mais(hoje, -antes);
    let b = mais(hoje, depois);
    const datas = [...comData.flatMap(p => [p.inicio, p.entrega]), ...iniciativas.flatMap(i => [i.inicio, i.fim])].filter(Boolean);
    for (const d of datas) { a = menor(a, maior(d, mais(hoje, -400))); b = maior(b, menor(d, mais(hoje, 800))); }
    return [isoLocal(new Date(deIso(a).getFullYear(), deIso(a).getMonth(), 1)), mais(b, 31)];
  }, [comData, iniciativas, hoje, antes, depois]);

  const total = diasEntre(inicio, fim) + 1;
  const largura = total * dia;
  const xDe = iso => diasEntre(inicio, iso) * dia;
  const meses = useMemo(() => {
    const lista = [];
    let d = inicio;
    while (d <= fim) {
      const dd = deIso(d);
      const proximo = isoLocal(new Date(dd.getFullYear(), dd.getMonth() + 1, 1));
      lista.push({ chave: d.slice(0, 7), x: diasEntre(inicio, d) * dia, w: diasEntre(d, menor(proximo, mais(fim, 1))) * dia, mes: dd.getMonth(), ano: dd.getFullYear() });
      d = proximo;
    }
    return lista;
  }, [inicio, fim, dia]);

  useLayoutEffect(() => {
    if (rolagem.current) rolagem.current.scrollLeft = Math.max(0, xDe(hoje) - 160);
  }, [escala]);  // eslint-disable-line react-hooks/exhaustive-deps

  /* Arrasto (projeto: inicio/entrega; iniciativa: inicio/fim) */
  const camposDe = item => (item.tipo === 'projeto' ? ['inicio', 'entrega'] : ['inicio', 'fim']);
  function datasDe(item, a = arrasto) {
    const [ci, cf] = camposDe(item);
    const x = item.dados[ci] ?? item.dados[cf];
    const y = item.dados[cf] ?? item.dados[ci];
    if (!a || a.id !== item.dados.id) return [x, y];
    if (a.modo === 'mover') return [mais(x, a.delta), mais(y, a.delta)];
    if (a.modo === 'inicio') return [menor(mais(x, a.delta), y), y];
    return [x, maior(mais(y, a.delta), x)];
  }
  const comecar = (e, item, modo) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrasto({ id: item.dados.id, modo, x0: e.clientX, delta: 0, moveu: false });
  };
  const mover = (e) => {
    if (!arrasto) return;
    e.stopPropagation();
    const dx = e.clientX - arrasto.x0;
    setArrasto(a => ({ ...a, delta: Math.round(dx / dia), moveu: a.moveu || Math.abs(dx) > 3 }));
  };
  const terminar = (e, item) => {
    e.stopPropagation();
    const a = arrasto;
    setArrasto(null);
    if (!a) return;
    if (!a.moveu) {
      if (a.modo === 'mover') {
        if (item.tipo === 'projeto') location.hash = `#/tarefas/projetos/${item.dados.id}`;
        else abrirModal('iniciativa', { iniciativaId: item.dados.id });
      }
      return;
    }
    if (!a.delta) return;
    const [ci, cf] = camposDe(item);
    const [x, y] = datasDe(item, a);
    const campos = {};
    if (a.modo !== 'fim' || !item.dados[cf]) campos[ci] = x;
    if (a.modo !== 'inicio' || !item.dados[ci]) campos[cf] = y;
    if (a.modo === 'mover') { campos[ci] = x; campos[cf] = y; }
    (item.tipo === 'projeto' ? salvarProjeto : salvarIniciativa)(item.dados.id, campos).catch(avisar);
  };

  const fundo = (
    <div className="pointer-events-none absolute inset-0">
      {meses.map(m => <div key={m.chave} className="absolute inset-y-0 border-l border-borda/60" style={{ left: m.x }} />)}
      <div className="absolute inset-y-0 w-0.5 bg-laranja-600/80" style={{ left: xDe(hoje) }} />
    </div>
  );

  const barra = (item, altura, conteudo) => {
    const [x, y] = datasDe(item);
    const cor = item.dados.cor;
    return (
      <div
        className={cx('group absolute top-1/2 flex -translate-y-1/2 touch-none items-center overflow-hidden rounded-lg select-none', arrasto?.id === item.dados.id ? 'cursor-grabbing' : 'cursor-grab')}
        style={{ left: xDe(x), width: Math.max(dia * 3, (diasEntre(x, y) + 1) * dia), height: altura, background: item.tipo === 'projeto' ? `${cor}26` : `${cor}1a`, border: `1.5px solid ${cor}` }}
        onPointerDown={e => comecar(e, item, 'mover')} onPointerMove={mover} onPointerUp={e => terminar(e, item)} onPointerCancel={() => setArrasto(null)}
        title={`${fmtData(x)} → ${fmtData(y)}`}
      >
        {conteudo}
        {['inicio', 'fim'].map(modo => (
          <span key={modo} className={cx('absolute inset-y-0 w-2 cursor-ew-resize opacity-0 group-hover:opacity-100', modo === 'inicio' ? 'left-0' : 'right-0')}
                style={{ background: `${cor}55` }}
                onPointerDown={e => comecar(e, item, modo)} onPointerMove={mover} onPointerUp={e => terminar(e, item)} />
        ))}
      </div>
    );
  };

  const linhaProjeto = (p) => {
    const prog = progressoDoProjeto(p.id, estado.tarefas);
    const temData = p.inicio || p.entrega;
    return (
      <div key={p.id} className="flex h-12 border-b border-borda/70">
        <a href={`#/tarefas/projetos/${p.id}`} className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-borda bg-superficie px-3 no-underline hover:bg-superficie-2" style={{ width: NOME }}>
          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: p.cor }} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-texto">{p.nome}</span>
          <span className="text-2xs font-semibold text-texto-3">{prog.pct}%</span>
        </a>
        <div className="relative shrink-0" style={{ width: largura }}>
          {fundo}
          {temData ? barra({ tipo: 'projeto', dados: p }, 26, (
            <>
              <span className="pointer-events-none absolute inset-y-0 left-0" style={{ width: `${prog.pct}%`, background: `${p.cor}40` }} />
              <span className="pointer-events-none relative truncate px-2 text-[11px] font-bold" style={{ color: p.cor }}>{p.nome}</span>
            </>
          )) : (
            <span className="absolute top-1/2 left-3 -translate-y-1/2 text-xs text-texto-3" style={{ left: xDe(hoje) + 8 }}>Sem datas: marque início e entrega no projeto</span>
          )}
          {marcosDe(p.id).filter(m => m.data).map(m => (
            <span key={m.id} className="absolute top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2" style={{ left: xDe(m.data) + dia / 2 }} title={`${m.nome} · ${fmtData(m.data)}`}>
              <span className="block size-3 rotate-45 rounded-[2px] border-2 border-superficie shadow-[0_0_0_1px_rgb(13_30_61/0.15)]" style={{ background: p.cor }} />
            </span>
          ))}
        </div>
      </div>
    );
  };

  const grupos = [
    ...iniciativas.map(i => ({ i, projetos: projetos.filter(p => p.iniciativa_id === i.id) })),
    { i: null, projetos: projetos.filter(p => !p.iniciativa_id || !iniciativas.some(i => i.id === p.iniciativa_id)) },
  ].filter(g => g.i || g.projetos.length);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] sm:text-[30px]">Roteiro</h1>
          <p className="mt-1 text-sm text-texto-2">Projetos e iniciativas no tempo. Arraste para remarcar.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-superficie-2 p-0.5">
            {[['mes', 'Mês'], ['trimestre', 'Trimestre']].map(([v, r]) => (
              <button key={v} type="button" onClick={() => setEscala(v)}
                      className={cx('h-8 cursor-pointer rounded-md px-3 text-xs font-semibold', escala === v ? 'bg-superficie text-texto shadow-xs' : 'text-texto-2')}>{r}</button>
            ))}
          </div>
          <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('iniciativa', {})}><Icone nome="alvo" />Nova iniciativa</button>
          <button type="button" className={btn('marca', { tamanho: 'sm' })} onClick={() => abrirModal('projeto', {})}><Icone nome="mais" />Novo projeto</button>
        </div>
      </header>

      {!projetos.length && !iniciativas.length ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-borda-forte bg-superficie px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-600"><Icone nome="roteiro" className="size-6" /></span>
          <p className="text-lg font-bold">O roteiro mostra seus projetos no tempo</p>
          <p className="max-w-sm text-sm text-texto-2">Crie um projeto com início e entrega. Para agrupar vários com o mesmo objetivo, crie uma iniciativa.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-borda bg-superficie shadow-card" style={{ '--nome': celular ? '136px' : '240px' }}>
          <div ref={rolagem} className="overflow-x-auto [scrollbar-width:thin]">
            <div style={{ width: `calc(${largura}px + ${NOME})` }}>
              <div className="sticky top-0 z-20 flex border-b border-borda bg-superficie">
                <div className="sticky left-0 z-10 shrink-0 border-r border-borda bg-superficie px-3 py-2 text-2xs font-bold uppercase tracking-wider text-texto-3" style={{ width: NOME }}>
                  {comData.length} de {projetos.length} com datas
                </div>
                <div className="relative h-8 shrink-0" style={{ width: largura }}>
                  {meses.map(m => (
                    <span key={m.chave} className="absolute top-0 flex h-full items-center truncate border-l border-borda/60 px-1.5 text-2xs font-bold text-texto-2" style={{ left: m.x, width: m.w }}>
                      {m.w > 34 ? `${MESES_CURTOS[m.mes]}${m.mes === 0 || escala === 'trimestre' ? ` ${m.ano}` : ''}` : ''}
                    </span>
                  ))}
                </div>
              </div>

              {grupos.map(({ i, projetos: dele }) => (
                <div key={i?.id ?? 'sem'}>
                  <div className="flex h-11 border-b border-borda bg-superficie-2/60">
                    <button type="button" onClick={() => i && abrirModal('iniciativa', { iniciativaId: i.id })}
                            className={cx('sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-borda bg-superficie-2 px-3 text-left', i && 'cursor-pointer hover:bg-superficie')}
                            style={{ width: NOME }}>
                      <Icone nome={i ? 'alvo' : 'camadas'} className="size-4 shrink-0 text-texto-3" />
                      <span className="min-w-0 flex-1 truncate text-xs font-bold uppercase tracking-wide text-texto-2">{i ? i.nome : 'Sem iniciativa'}</span>
                      {i && <span className="text-2xs font-semibold text-texto-3">{ESTADOS_INICIATIVA[i.estado]}</span>}
                    </button>
                    <div className="relative shrink-0" style={{ width: largura }}>
                      {fundo}
                      {i && (i.inicio || i.fim) && barra({ tipo: 'iniciativa', dados: i }, 20, (
                        <span className="pointer-events-none truncate px-2 text-[10px] font-bold uppercase tracking-wide" style={{ color: i.cor }}>{i.nome}</span>
                      ))}
                    </div>
                  </div>
                  {dele.map(linhaProjeto)}
                  {i && !dele.length && (
                    <p className="sticky left-0 border-b border-borda/70 px-3 py-2 text-xs text-texto-3" style={{ width: `calc(${NOME} + 200px)` }}>Nenhum projeto nesta iniciativa (escolha a iniciativa ao editar o projeto).</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {projetosDaConta().some(p => ['concluido', 'cancelado'].includes(p.estado)) && (
        <button type="button" className="self-start cursor-pointer text-sm font-semibold text-texto-2 hover:text-texto" onClick={() => setVerFechados(v => !v)}>
          {verFechados ? 'Esconder projetos concluídos e cancelados' : 'Mostrar projetos concluídos e cancelados'}
        </button>
      )}
    </div>
  );
}

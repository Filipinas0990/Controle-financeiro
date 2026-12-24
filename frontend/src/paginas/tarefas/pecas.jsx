import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { hojeIso, deIso, isoLocal, dataCurta, MESES_CURTOS } from '../../lib/datas.js';
import {
  ESTADOS, PRIORIDADES, statusPrazo, corDoRotulo, estadosDaLista, listasDaConta, projetosDaConta, marcosDe,
  rotulosDaConta, ESTADOS_PROJETO,
} from '../../lib/tarefas.js';

/* ------------------------------------------------------------------ *
 *  Peças das telas de tarefas: ícones de estado e prioridade, selo de
 *  prazo, rótulo, menu flutuante e os seletores rápidos (estado,
 *  prioridade, prazo, projeto, lista, rótulos).
 * ------------------------------------------------------------------ */

/* ---------- Endereço (#/tarefas/…?t=id) ---------- */

export function partesDaRota(rota) {
  const [caminho, busca = ''] = rota.split('?');
  return { caminho, partes: caminho.split('/'), t: new URLSearchParams(busca).get('t') };
}

const caminhoAtual = () => location.hash.replace(/^#\/?/, '').split('?')[0] || 'tarefas/minhas';

/** Abre a tarefa na gaveta, sem sair da tela em que está. */
export function abrirTarefa(id) {
  const caminho = caminhoAtual().startsWith('tarefas') ? caminhoAtual() : 'tarefas/minhas';
  location.hash = `#/${caminho}?t=${id}`;
}

export function fecharTarefa() {
  location.hash = `#/${caminhoAtual()}`;
}

/* ---------- Estado ---------- */

const COR_ESTADO = {
  triagem: 'text-laranja-600',
  backlog: 'text-texto-3',
  a_fazer: 'text-texto-2',
  em_andamento: 'text-amarelo-600',
  em_revisao: 'text-violeta-600',
  feita: 'text-marca-600',
  cancelada: 'text-texto-3',
  duplicada: 'text-texto-3',
};

/** Círculo que enche conforme a tarefa anda (desenho próprio). */
export function IconeEstado({ estado, className = 'size-4' }) {
  const cor = COR_ESTADO[estado] ?? 'text-texto-3';
  const arco = { em_andamento: 0.5, em_revisao: 0.75 }[estado];
  return (
    <svg viewBox="0 0 16 16" className={cx('shrink-0', cor, className)} aria-hidden="true">
      {estado === 'feita' ? (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path d="m5 8.2 2 2 4-4.2" fill="none" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : ['cancelada', 'duplicada'].includes(estado) ? (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" opacity="0.9" />
          <path d="m5.6 5.6 4.8 4.8m0-4.8-4.8 4.8" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6"
                  strokeDasharray={['triagem', 'backlog'].includes(estado) ? '2.2 2' : undefined} />
          {arco && (
            <path
              d={arco === 0.5 ? 'M8 4.2a3.8 3.8 0 0 1 0 7.6z' : 'M8 4.2a3.8 3.8 0 1 1-3.8 3.8H8z'}
              fill="currentColor"
            />
          )}
        </>
      )}
    </svg>
  );
}

/* ---------- Prioridade ---------- */

export function IconePrioridade({ prioridade, className = 'size-4' }) {
  if (prioridade === 'urgente') {
    return (
      <svg viewBox="0 0 16 16" className={cx('shrink-0 text-laranja-600', className)} aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="currentColor" />
        <path d="M8 4.5v4.3" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="8" cy="11.3" r="1" fill="white" />
      </svg>
    );
  }
  const nivel = { alta: 3, media: 2, baixa: 1 }[prioridade] ?? 0;
  return (
    <svg viewBox="0 0 16 16" className={cx('shrink-0', nivel ? 'text-texto-2' : 'text-texto-3', className)} aria-hidden="true">
      {nivel === 0
        ? [3, 7, 11].map(x => <rect key={x} x={x} y="7.2" width="2.2" height="1.6" rx="0.8" fill="currentColor" />)
        : [[2.5, 9, 4.5], [6.8, 6, 7.5], [11.1, 3, 10.5]].map(([x, y, h], i) => (
          <rect key={x} x={x} y={y} width="2.6" height={h} rx="0.9" fill="currentColor" opacity={i < nivel ? 1 : 0.22} />
        ))}
    </svg>
  );
}

/* ---------- Prazo e rótulo ---------- */

export function fmtData(iso, hoje = hojeIso()) {
  if (!iso) return '';
  const d = deIso(iso);
  if (iso === hoje) return 'Hoje';
  const amanha = new Date(deIso(hoje).getTime() + 864e5);
  if (iso === isoLocal(amanha)) return 'Amanhã';
  return d.getFullYear() === deIso(hoje).getFullYear() ? dataCurta(iso) : `${d.getDate()} ${MESES_CURTOS[d.getMonth()]} ${d.getFullYear()}`;
}

const TOM_PRAZO = {
  atrasada: 'text-vermelho-600 bg-vermelho-100/70',
  hoje: 'text-laranja-700 bg-laranja-100',
  breve: 'text-amarelo-700 bg-amarelo-100/80',
};

export function SeloPrazo({ iso, estado, compacto = false }) {
  if (!iso) return null;
  const st = statusPrazo(iso, estado);
  return (
    <span className={cx(
      'inline-flex shrink-0 items-center gap-1 rounded-md font-semibold whitespace-nowrap',
      compacto ? 'px-1.5 py-px text-2xs' : 'px-1.75 py-0.5 text-xs',
      st ? TOM_PRAZO[st] : 'text-texto-2',
    )} title={st === 'atrasada' ? 'Atrasada' : undefined}>
      <Icone nome="calendario" className="size-3.25" />{fmtData(iso)}
    </span>
  );
}

export function Rotulo({ nome, aoTirar }) {
  const cor = corDoRotulo(nome);
  return (
    <span className="inline-flex max-w-40 shrink-0 items-center gap-1.25 rounded-full border border-borda bg-superficie px-2 py-px text-2xs font-semibold text-texto-2">
      <span className="size-2 shrink-0 rounded-full" style={{ background: cor }} />
      <span className="truncate">{nome}</span>
      {aoTirar && (
        <button type="button" className="-mr-1 grid size-4 cursor-pointer place-items-center rounded-full hover:bg-superficie-2" onClick={aoTirar} aria-label={`Tirar ${nome}`}>
          <Icone nome="fechar" className="size-3" />
        </button>
      )}
    </span>
  );
}

export function PontoProjeto({ cor, className = 'size-2.5' }) {
  return <span className={cx('shrink-0 rounded-[3px]', className)} style={{ background: cor ?? 'var(--color-marca-600)' }} />;
}

/* ---------- Menu flutuante ---------- */

/**
 * Caixa presa a um elemento (ancora: ref), em portal: não é cortada por
 * rolagem nem por gaveta. Fecha com clique fora ou Esc (o Esc não fecha a
 * janela de baixo).
 */
const CONSULTA_CELULAR = '(max-width: 39.99rem)';
/** true em tela de celular (abaixo de 640px), atualizando ao girar ou redimensionar. */
export function useCelular() {
  const [celular, setCelular] = useState(() => window.matchMedia(CONSULTA_CELULAR).matches);
  useEffect(() => {
    const m = window.matchMedia(CONSULTA_CELULAR);
    const mudar = () => setCelular(m.matches);
    m.addEventListener('change', mudar);
    return () => m.removeEventListener('change', mudar);
  }, []);
  return celular;
}

export function Flutuante({ aberto, ancora, aoFechar, largura = 248, alinhar = 'inicio', children, className = '' }) {
  const caixa = useRef(null);
  const [pos, setPos] = useState(null);
  const celular = useCelular();

  useLayoutEffect(() => {
    if (!aberto || celular) { setPos(null); return undefined; }
    const calcular = () => {
      const el = ancora.current;
      if (!el || !caixa.current) return;
      const r = el.getBoundingClientRect();
      const w = Math.min(largura, innerWidth - 16);
      const h = caixa.current.offsetHeight;
      let left = alinhar === 'fim' ? r.right - w : r.left;
      left = Math.max(8, Math.min(left, innerWidth - w - 8));
      let top = r.bottom + 6;
      if (top + h > innerHeight - 8 && r.top - h - 6 > 8) top = r.top - h - 6;
      setPos({ top: Math.max(8, top), left, w });
    };
    calcular();
    window.addEventListener('resize', calcular);
    window.addEventListener('scroll', calcular, true);
    return () => { window.removeEventListener('resize', calcular); window.removeEventListener('scroll', calcular, true); };
  }, [aberto, ancora, largura, alinhar, celular]);

  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => { if (!caixa.current?.contains(e.target) && !ancora.current?.contains(e.target)) aoFechar(); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); aoFechar(); } };
    document.addEventListener('pointerdown', fora, true);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', esc, true); };
  }, [aberto, ancora, aoFechar]);

  if (!aberto) return null;
  // No celular: folha presa embaixo, com véu (tocar fora fecha), acima da barra de navegação.
  if (celular) {
    return createPortal(
      <>
        <div className="fixed inset-0 z-119 bg-veu/30" aria-hidden="true" />
        <div
          ref={caixa}
          role="dialog"
          className={cx('fixed inset-x-0 bottom-0 z-120 max-h-[78dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-borda bg-superficie p-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-alta', className)}
        >
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-borda-forte" aria-hidden="true" />
          {children}
        </div>
      </>,
      document.body,
    );
  }
  return createPortal(
    <div
      ref={caixa}
      role="dialog"
      style={{ position: 'fixed', top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.w ?? largura }}
      className={cx('z-120 max-h-[min(440px,72dvh)] overflow-y-auto overscroll-contain rounded-xl border border-borda bg-superficie p-1.5 shadow-alta', className)}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Botão + menu: children recebe fechar(). */
export function ComMenu({ botao, largura, alinhar, children, titulo }) {
  const ancora = useRef(null);
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);
  return (
    <>
      {botao({ ref: ancora, alternar: () => setAberto(a => !a), 'aria-expanded': aberto, 'aria-haspopup': 'dialog', title: titulo }, aberto)}
      <Flutuante aberto={aberto} ancora={ancora} aoFechar={fechar} largura={largura} alinhar={alinhar}>
        {aberto && children(fechar)}
      </Flutuante>
    </>
  );
}

/**
 * Lista de opções com busca (a partir de 7), setas e Enter.
 * opcoes: [{ valor, rotulo, icone?, dica? }]; multi: valor é array.
 */
export function Opcoes({ opcoes, valor, multi = false, aoEscolher, buscaSempre = false, criar, rotuloCriar = 'Criar' }) {
  const [busca, setBusca] = useState('');
  const [foco, setFoco] = useState(0);
  const comBusca = buscaSempre || opcoes.length > 7;
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const visiveis = useMemo(
    () => (busca ? opcoes.filter(o => norm(o.rotulo).includes(norm(busca))) : opcoes),
    [opcoes, busca],
  );
  const podeCriar = criar && busca.trim() && !opcoes.some(o => norm(o.rotulo) === norm(busca.trim()));
  const marcado = v => (multi ? valor.includes(v) : valor === v);

  function teclar(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setFoco(f => Math.min(f + 1, visiveis.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setFoco(f => Math.max(f - 1, 0)); }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (visiveis[foco]) aoEscolher(visiveis[foco].valor);
      else if (podeCriar) { criar(busca.trim()); setBusca(''); }
    }
  }

  return (
    <div onKeyDown={teclar}>
      {comBusca && (
        <input
          autoFocus
          className="mb-1 h-8.5 w-full rounded-lg border border-borda bg-superficie-2 px-2.5 text-sm outline-none focus:border-marca-600 sem-hover:text-[16px]"
          placeholder="Buscar…"
          value={busca}
          onChange={(e) => { setBusca(e.target.value); setFoco(0); }}
        />
      )}
      <ul role="listbox" aria-multiselectable={multi || undefined} className="flex flex-col">
        {visiveis.map((o, i) => (
          <li key={String(o.valor)}>
            <button
              type="button"
              role="option"
              aria-selected={marcado(o.valor)}
              autoFocus={!comBusca && i === 0}
              onMouseEnter={() => setFoco(i)}
              onClick={() => aoEscolher(o.valor)}
              className={cx(
                'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.75 text-left text-sm text-texto',
                i === foco ? 'bg-superficie-2' : 'hover:bg-superficie-2',
              )}
            >
              {multi && (
                <span className={cx('grid size-4 shrink-0 place-items-center rounded border', marcado(o.valor) ? 'border-marca-600 bg-marca-600 text-sobre-marca' : 'border-borda-forte')}>
                  {marcado(o.valor) && <Icone nome="check" className="size-3" />}
                </span>
              )}
              {o.icone}
              <span className="min-w-0 flex-1 truncate">{o.rotulo}</span>
              {o.dica && <span className="shrink-0 text-2xs text-texto-3">{o.dica}</span>}
              {!multi && marcado(o.valor) && <Icone nome="check" className="size-3.75 text-marca-600" />}
            </button>
          </li>
        ))}
        {podeCriar && (
          <li>
            <button type="button" onClick={() => { criar(busca.trim()); setBusca(''); }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.75 text-left text-sm font-semibold text-marca-700 hover:bg-marca-50">
              <Icone nome="mais" className="size-3.75" />{rotuloCriar} “{busca.trim()}”
            </button>
          </li>
        )}
        {!visiveis.length && !podeCriar && <li className="px-2.5 py-3 text-center text-sm text-texto-3">Nada encontrado</li>}
      </ul>
    </div>
  );
}

/* ---------- Seletores rápidos (conteúdo dos menus) ---------- */

export const opcoesEstado = listaId => estadosDaLista(listaId).map(e => ({
  valor: e, rotulo: ESTADOS[e].rotulo, icone: <IconeEstado estado={e} />,
}));

export const opcoesPrioridade = () => ['urgente', 'alta', 'media', 'baixa', 'nenhuma'].map(p => ({
  valor: p, rotulo: PRIORIDADES[p].rotulo, icone: <IconePrioridade prioridade={p} />,
}));

export const opcoesLista = () => listasDaConta().map(l => ({
  valor: l.id, rotulo: l.nome, dica: l.chave,
  icone: <span className="grid h-4.5 min-w-7 shrink-0 place-items-center rounded bg-superficie-2 font-mono text-[10px] font-bold text-texto-2">{l.chave}</span>,
}));

export const opcoesProjeto = () => [
  { valor: null, rotulo: 'Sem projeto', icone: <span className="size-2.5 shrink-0 rounded-[3px] border border-dashed border-texto-3" /> },
  ...projetosDaConta().filter(p => !['concluido', 'cancelado'].includes(p.estado)).map(p => ({
    valor: p.id, rotulo: p.nome, dica: ESTADOS_PROJETO[p.estado], icone: <PontoProjeto cor={p.cor} />,
  })),
];

export const opcoesMarco = projetoId => [
  { valor: null, rotulo: 'Sem marco', icone: <Icone nome="losango" className="size-3.75 text-texto-3" /> },
  ...marcosDe(projetoId).map(m => ({ valor: m.id, rotulo: m.nome, dica: m.data ? fmtData(m.data) : '', icone: <Icone nome="losango" className="size-3.75 text-violeta-600" /> })),
];

export const opcoesRotulo = (extras = []) => [...new Set([...rotulosDaConta(), ...extras])].map(r => ({
  valor: r, rotulo: r, icone: <span className="size-2.5 shrink-0 rounded-full" style={{ background: corDoRotulo(r) }} />,
}));

/** Escolha de data: atalhos + calendário do aparelho. */
export function EscolhaData({ valor, aoEscolher, permitirVazio = true, rotuloVazio = 'Sem prazo' }) {
  const hoje = hojeIso();
  const mais = n => isoLocal(new Date(deIso(hoje).getTime() + n * 864e5));
  const segunda = (() => { const d = deIso(hoje); const n = ((8 - d.getDay()) % 7) || 7; return mais(n); })();
  const atalhos = [['Hoje', hoje], ['Amanhã', mais(1)], ['Próxima segunda', segunda], ['Daqui a uma semana', mais(7)]];
  return (
    <div className="flex flex-col gap-1">
      {atalhos.map(([r, v]) => (
        <button key={r} type="button" onClick={() => aoEscolher(v)}
                className={cx('flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.75 text-sm hover:bg-superficie-2', valor === v && 'font-semibold text-marca-700')}>
          {r}<span className="text-2xs text-texto-3">{fmtData(v)}</span>
        </button>
      ))}
      <label className="mt-1 flex items-center gap-2 border-t border-borda/70 px-1 pt-2 text-xs font-semibold text-texto-2">
        Outra data
        <input type="date" className="h-8.5 flex-1 rounded-lg border border-borda bg-superficie px-2 text-sm sem-hover:text-[16px]"
               value={valor ?? ''} onChange={e => e.target.value && aoEscolher(e.target.value)} />
      </label>
      {permitirVazio && valor && (
        <button type="button" onClick={() => aoEscolher(null)}
                className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.75 text-sm text-vermelho-600 hover:bg-vermelho-100/60">
          <Icone nome="fechar" className="size-3.75" />{rotuloVazio}
        </button>
      )}
    </div>
  );
}

/** Pílula de campo (janela de nova tarefa, cabeçalho da gaveta). */
export const pilula = (ativo = false) => cx(
  'inline-flex h-8 max-w-56 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors duration-150',
  ativo ? 'border-borda-forte bg-superficie text-texto' : 'border-borda bg-superficie text-texto-2 hover:border-borda-forte hover:text-texto',
);

/** Atalho de teclado mostrado ao lado de uma ação. */
export function Tecla({ children }) {
  return <kbd className="rounded border border-borda bg-superficie-2 px-1.25 py-px font-mono text-[10px] font-semibold text-texto-3">{children}</kbd>;
}

/** Barra de progresso fininha. */
export function BarraProgresso({ pct, cor = 'var(--color-marca-600)', className = '' }) {
  return (
    <span className={cx('block h-1.5 overflow-hidden rounded-full bg-superficie-2', className)}>
      <span className="block h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: cor }} />
    </span>
  );
}

/** Foco está num campo de texto? (atalhos de tecla não valem aí) */
const SEM_TEXTO = ['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'];
export const digitando = (el = document.activeElement) => !!el && (el.isContentEditable || ['TEXTAREA', 'SELECT'].includes(el.tagName)
  || (el.tagName === 'INPUT' && !SEM_TEXTO.includes(el.type)));

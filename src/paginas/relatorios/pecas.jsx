import { useEffect, useLayoutEffect, useRef } from 'react';
import { cx, iconeBtn } from '../../estilos/classes.js';
import { rel, mudarRel, periodoAtual } from './periodo.js';
import { exportarCsv } from './csv.js';

/* ------------------------------------------------------------------ *
 *  Peças comuns das abas de relatório
 * ------------------------------------------------------------------ */

const DESENHOS = {
  filtros:    '<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/>',
  rosca:      '<path d="M21 12a9 9 0 1 1-9-9v5a4 4 0 1 0 4 4z"/><path d="M15 3.5a9 9 0 0 1 5.5 5.5H15z"/>',
  linhas:     '<path d="M4 4v16h16"/><path d="m7.5 15 3.5-4.5 3 3 5-6.5"/><path d="M11 6v2M15 4v2M19 14v2"/>',
  impressora: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  planilha:   '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h8M12 13v4"/>',
};

export function IconeRel({ nome, className = 'size-4.5' }) {
  return (
    <svg
      className={cx('block shrink-0', className)} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: DESENHOS[nome] }}
    />
  );
}

/** Fecha um menu ao clicar fora dele ou apertar Esc. */
export function useFecharFora(ref, aberto, fechar) {
  useEffect(() => {
    if (!aberto) return undefined;
    const clique = e => { if (!ref.current?.contains(e.target)) fechar(); };
    const tecla = e => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('mousedown', clique);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', clique);
      document.removeEventListener('keydown', tecla);
    };
  }, [ref, aberto, fechar]);
}

/** "diário semanal mensal": a ativa fica verde com um triângulo embaixo; a que não cabe fica apagada. */
export function Escalas({ opcoes, valor, disponiveis, aoMudar }) {
  return (
    <div className="flex items-center gap-3" role="group" aria-label="Agrupar por">
      {opcoes.map(([v, rotulo]) => {
        const ativa = v === valor, ok = disponiveis[v];
        return (
          <button
            key={v} type="button" disabled={!ok} aria-pressed={ativa} onClick={() => aoMudar(v)}
            className={cx(
              'relative bg-transparent text-sm cursor-pointer disabled:cursor-default',
              ativa ? "font-semibold text-verde-600 after:absolute after:top-full after:left-1/2 after:mt-0.5 after:-translate-x-1/2 after:border-x-4 after:border-t-4 after:border-x-transparent after:border-t-verde-600 after:content-['']"
                : ok ? 'font-medium text-texto-2 hover:text-texto' : 'text-texto-3/60',
            )}
          >
            {rotulo}
          </button>
        );
      })}
    </div>
  );
}

export function CaixaNaoPagas() {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-texto">
      <input
        type="checkbox" className="size-4.5 cursor-pointer accent-verde-600"
        checked={rel.naoPagas} onChange={e => mudarRel({ naoPagas: e.target.checked })}
      />
      Considerar movimentações não pagas
    </label>
  );
}

/** Imprimir (o navegador também salva em PDF) e exportar a planilha do período. */
export function AcoesExportar() {
  return (
    <div className="flex items-center gap-1 print:hidden">
      <button className={iconeBtn()} onClick={() => window.print()} title="Imprimir ou salvar em PDF" aria-label="Imprimir ou salvar em PDF">
        <IconeRel nome="impressora" />
      </button>
      <button className={iconeBtn()} onClick={() => exportarCsv(periodoAtual(), rel.naoPagas)} title="Exportar planilha (CSV)" aria-label="Exportar planilha (CSV)">
        <IconeRel nome="planilha" />
      </button>
    </div>
  );
}

/** Dica branca centrada acima do ponto (x, y); desce para baixo dele quando não cabe em cima. */
export function DicaBranca({ x, y, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const largura = el.offsetParent?.clientWidth ?? 0;
    const left = Math.min(Math.max(4, x - el.offsetWidth / 2), largura - el.offsetWidth - 4);
    const top = y - el.offsetHeight - 14;
    el.style.left = `${Math.max(4, left)}px`;
    el.style.top = `${top < 0 ? y + 14 : top}px`;
  });
  return (
    <div ref={ref} className="pointer-events-none absolute z-20 flex min-w-36 flex-col items-center gap-1 rounded-lg border border-borda bg-superficie px-3.5 py-2.5 text-xs whitespace-nowrap shadow-alta">
      {children}
    </div>
  );
}

const f = v => v.toFixed(1);

/**
 * Curva suave pelos pontos [[x, y], …] (cúbica monótona): passa por todos
 * e não inventa vales abaixo de zero entre dois valores iguais.
 */
export function caminhoSuave(p) {
  const n = p.length;
  if (!n) return '';
  if (n === 1) return `M${f(p[0][0])},${f(p[0][1])}`;
  const dx = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  t[n - 1] = m[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${f(p[0][0])},${f(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${f(p[i][0] + h)},${f(p[i][1] + t[i] * h)} ${f(p[i + 1][0] - h)},${f(p[i + 1][1] - t[i + 1] * h)} ${f(p[i + 1][0])},${f(p[i + 1][1])}`;
  }
  return d;
}

/** Índice da coluna sob o mouse/dedo, a partir da posição no SVG. */
export function indiceNaPosicao(evento, svg, W, mE, larg, n, centrado) {
  const r = svg.getBoundingClientRect();
  const cliente = evento.touches ? evento.touches[0].clientX : evento.clientX;
  const px = (cliente - r.left) * (W / r.width) - mE;
  const i = centrado ? Math.floor((px / larg) * n) : Math.round((px / larg) * (n - 1));
  return Math.max(0, Math.min(n - 1, i));
}

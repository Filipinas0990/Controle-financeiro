import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../estilos/classes.js';

/* ------------------------------------------------------------------ *
 *  Dicas (tooltip) — complementam; o valor também está na tabela
 * ------------------------------------------------------------------ */

/**
 * Estado da dica de um gráfico.
 *   mostrar(i, conteudo, x, y) — x/y em px dentro do contêiner
 *   alvo(i, conteudo)          — eventos para um elemento que mostra a dica ao passar o mouse ou focar
 *   ativo                      — índice em destaque (ou null)
 */
export function useDica(containerRef) {
  const [atual, setAtual] = useState(null);
  const mostrar = useCallback((i, conteudo, x, y) => {
    if (conteudo) setAtual({ i, conteudo, x, y });
  }, []);
  const esconder = useCallback(() => setAtual(null), []);

  const alvo = (i, conteudo) => {
    const abrir = (e) => {
      const caixa = e.currentTarget.getBoundingClientRect();
      const base  = containerRef.current.getBoundingClientRect();
      mostrar(i, conteudo, caixa.left + caixa.width / 2 - base.left, caixa.top - base.top);
    };
    return { onMouseEnter: abrir, onFocus: abrir, onMouseLeave: esconder, onBlur: esconder };
  };

  return { atual, ativo: atual?.i ?? null, mostrar, esconder, alvo, containerRef };
}

/** Caixa escura ao lado do ponto; vira para a esquerda quando não cabe. */
export function Dica({ dica }) {
  const ref = useRef(null);
  const { atual, containerRef } = dica;

  useLayoutEffect(() => {
    const tip = ref.current, container = containerRef.current;
    if (!tip || !container || !atual) return;
    const largura = tip.offsetWidth;
    const maxX = container.clientWidth - largura - 4;
    let x = atual.x + 14;
    if (x > maxX) x = atual.x - largura - 14;
    tip.style.left = `${Math.max(4, x)}px`;
    tip.style.top  = `${Math.max(4, atual.y)}px`;
  }, [atual, containerRef]);

  if (!atual) return null;
  return (
    <div
      ref={ref}
      className="pointer-events-none absolute z-20 flex min-w-42.5 flex-col gap-1.25 rounded-lg border border-white/10 bg-dica px-3 py-2.5 text-xs text-white shadow-dica [&_strong]:text-xs"
    >
      {atual.conteudo}
    </div>
  );
}

/** Linha da dica: "● Receitas ........ R$ 1.000,00". `total` ganha um traço em cima. */
export function LinhaDica({ cor, rotulo, valor, total = false }) {
  return (
    <span className={cx(
      'flex items-center gap-2 whitespace-nowrap text-white/78',
      total && 'mt-0.5 border-t border-white/14 pt-1.5',
    )}>
      {cor && <i className="size-2 shrink-0 rounded-full" style={{ background: cor }} />}
      {rotulo}{valor != null && <> <b className="ml-auto pl-3 font-semibold text-white tabular-nums">{valor}</b></>}
    </span>
  );
}

/** Observação miúda na dica ("estimado pela média"). */
export function NotaDica({ children }) {
  return <span className="max-w-55 text-2xs text-white/60">{children}</span>;
}

import { useState } from 'react';
import { cx } from '../../estilos/classes.js';

/* ------------------------------------------------------------------ *
 *  Mascote do Assistente IA
 *
 *  Uma bolinha azul da marca, com olhos e dois brilhos de IA ao lado.
 *  Parado: flutua devagar e pisca. Pensando: quica, olha para os lados
 *  e os brilhos piscam mais rápido. animado={false} (avatar ao lado das
 *  mensagens) só pisca, para a conversa não ficar agitada.
 *
 *  As animações ficam em estilos/app.css (flutuar, piscar, quicar…) e
 *  param sozinhas para quem pediu menos movimento no sistema.
 * ------------------------------------------------------------------ */

// Cada mascote pisca num momento diferente (vários avatares não piscam juntos).
const atrasoAleatorio = () => `${(-Math.random() * 4.6).toFixed(2)}s`;

const caixa = '[transform-box:fill-box]';

export function Mascote({ tamanho = 48, estado = 'parado', animado = true, className = '' }) {
  const [atraso] = useState(atrasoAleatorio);
  const pensando = estado === 'pensando';
  const corpo = pensando ? 'animate-quicar' : animado ? 'animate-flutuar' : '';

  return (
    <svg
      viewBox="0 0 64 64" width={tamanho} height={tamanho}
      className={cx('block shrink-0 overflow-visible', className)} aria-hidden="true"
    >
      {/* Sombra no chão: encolhe quando ele sobe */}
      {animado && (
        <ellipse
          cx="32" cy="61" rx="15" ry="2.6" fill="var(--color-marca-900)" opacity="0.18"
          className={cx(caixa, 'origin-center', pensando ? 'animate-pulsar' : 'animate-sombra')}
        />
      )}

      <g className={cx(caixa, 'origin-bottom', corpo)}>
        {/* Brilhos de IA, soltos ao lado da cabeça */}
        {[
          { d: 'M51 2.5l1.6 3.9 3.9 1.6-3.9 1.6L51 13.5l-1.6-3.9-3.9-1.6 3.9-1.6z', atraso: '0s' },
          { d: 'M58.5 13l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z', atraso: '-1.2s' },
        ].map(({ d, atraso: a }) => (
          <path
            key={d} d={d} fill="#e0a100"
            className={cx(caixa, 'origin-center animate-cintilar')}
            style={{ animationDelay: a, ...(pensando && { animationDuration: '0.9s' }) }}
          />
        ))}

        {/* Corpo */}
        <path d="M32 13C47.5 13 56 23 56 36.5 56 49.5 46.5 57 32 57S8 49.5 8 36.5C8 23 16.5 13 32 13Z" fill="var(--color-marca-600)" />
        {/* Reflexo e bochechas */}
        <path d="M17 29.5C18.5 23.5 23.5 19 29 18" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="18.5" cy="43.5" rx="3.6" ry="2.1" fill="var(--color-celeste)" opacity="0.55" />
        <ellipse cx="45.5" cy="43.5" rx="3.6" ry="2.1" fill="var(--color-celeste)" opacity="0.55" />

        {/* Olhos */}
        <g className={cx(caixa, 'origin-center', pensando && 'animate-olhar')}>
          {[25.5, 38.5].map(cx_ => (
            <ellipse
              key={cx_} cx={cx_} cy="36" rx="3.3" ry="5.6" fill="#fff"
              className={cx(caixa, 'origin-center animate-piscar')}
              style={{ animationDelay: atraso }}
            />
          ))}
        </g>
      </g>
    </svg>
  );
}

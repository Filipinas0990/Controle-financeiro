import { useEffect, useState } from 'react';
import { aoVivo, iniciarTreino } from '../../lib/treinos.js';
import { confirmar } from '../../lib/modais.js';
import { cx } from '../../estilos/classes.js';

/* Peças comuns das telas de Treinos. */

/** "52 min", "1h 05min" */
export function fmtDuracao(min) {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}min`;
}

/** "22,5 kg"; sem carga (peso do corpo): "—" */
export const fmtCarga = kg => (kg ? `${String(+kg.toFixed(2)).replace('.', ',')} kg` : '—');
export const fmtKm = km => `${String(+(+km).toFixed(2)).replace('.', ',')} km`;
export const fmtRelogio = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Lê "22,5" ou "22.5"; vazio ou inválido = null. */
export function lerNumero(texto) {
  const n = Number(String(texto).trim().replace(',', '.'));
  return String(texto).trim() && Number.isFinite(n) ? n : null;
}

/** Relógio que anda sozinho (para o tempo de treino e o descanso). */
export function useAgora(ligado = true, passo = 1000) {
  const [agora, setAgora] = useState(Date.now);
  useEffect(() => {
    if (!ligado) return undefined;
    const t = setInterval(() => setAgora(Date.now()), passo);
    return () => clearInterval(t);
  }, [ligado, passo]);
  return agora;
}

/** Começa um treino e abre a tela ao vivo; se já houver um em andamento, pergunta antes. */
export async function comecarTreino(opcoes = {}) {
  const atual = aoVivo.ler();
  if (atual) {
    const ok = await confirmar({
      titulo: 'Já tem um treino em andamento',
      mensagem: `"${atual.nome}" ainda não foi salvo. Descartar e começar outro?`,
      botao: 'Descartar e começar',
    });
    if (!ok) { location.hash = '#/treinos/ao-vivo'; return; }
  }
  iniciarTreino(opcoes);
  location.hash = '#/treinos/ao-vivo';
}

const ANEIS = [
  { chave: 'min',    meta: 'meta_min',    cor: 'stroke-marca-600',   ponto: 'bg-marca-600',   rotulo: 'Movimento', unidade: 'min' },
  { chave: 'series', meta: 'meta_series', cor: 'stroke-laranja-600', ponto: 'bg-laranja-600', rotulo: 'Força',     unidade: 'séries' },
  { chave: 'km',     meta: 'meta_km',     cor: 'stroke-azul-600',    ponto: 'bg-azul-600',    rotulo: 'Distância', unidade: 'km' },
];

/** Os três anéis do dia: movimento (minutos), força (séries) e distância (km). */
export function Aneis({ totais, preferencias, tamanho = 128 }) {
  const largura = 11;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} className="-rotate-90 shrink-0" aria-hidden="true">
        {ANEIS.map((a, i) => {
          const r = tamanho / 2 - largura / 2 - i * (largura + 3);
          const volta = 2 * Math.PI * r;
          const fracao = Math.min(1, (totais[a.chave] || 0) / (preferencias[a.meta] || 1));
          return (
            <g key={a.chave} fill="none" strokeWidth={largura} strokeLinecap="round">
              <circle cx={tamanho / 2} cy={tamanho / 2} r={r} className="stroke-superficie-2" />
              {fracao > 0 && (
                <circle cx={tamanho / 2} cy={tamanho / 2} r={r} className={cx(a.cor, 'transition-[stroke-dashoffset] duration-500')}
                        strokeDasharray={volta} strokeDashoffset={volta * (1 - fracao)} />
              )}
            </g>
          );
        })}
      </svg>
      <ul className="flex min-w-0 flex-col gap-2">
        {ANEIS.map(a => {
          const valor = totais[a.chave] || 0;
          const meta = preferencias[a.meta];
          return (
            <li key={a.chave} className="flex items-center gap-2.5 text-sm">
              <span className={cx('size-2.5 shrink-0 rounded-full', a.ponto)} />
              <span className="w-20 text-texto-2">{a.rotulo}</span>
              <span className="font-mono tabular-nums">
                <b className="font-semibold text-texto">{String(valor).replace('.', ',')}</b>
                <span className="text-texto-3">/{String(meta).replace('.', ',')} {a.unidade}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Pílulas dos dias da semana de uma ficha. */
export function DiasDaFicha({ dias }) {
  if (!dias?.length) return <span className="text-xs text-texto-3">Sem dia fixo</span>;
  const nomes = ['', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  return (
    <span className="flex flex-wrap gap-1">
      {[...dias].sort().map(d => <span key={d} className="rounded-full bg-marca-50 px-2 py-0.5 text-2xs font-semibold text-marca-700">{nomes[d]}</span>)}
    </span>
  );
}

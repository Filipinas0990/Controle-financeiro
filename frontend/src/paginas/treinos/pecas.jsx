import { useCallback, useState } from 'react';
import { aoVivo, iniciarTreino } from '../../lib/treinos.js';
import { confirmar } from '../../lib/modais.js';
import { cx } from '../../estilos/classes.js';

export { useAgora } from '../../hooks/useAgora.js';

/* Peças comuns das telas de Treinos. */

/** "52 min", "1h 05min" */
export function fmtDuracao(min) {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}min`;
}

/** "22,5 kg"; sem carga (peso do corpo): "—" */
export const fmtCarga = kg => (kg ? `${String(+(+kg).toFixed(2)).replace('.', ',')} kg` : '—');
export const fmtKm = km => `${String(+(+km).toFixed(2)).replace('.', ',')} km`;
export const fmtRelogio = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** "1:02:05" ou "12:05" */
export const fmtCronometro = s => (s >= 3600
  ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  : fmtRelogio(s));
export const fmtNumero = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
export const plural = (n, um, varios) => `${fmtNumero(n)} ${n === 1 ? um : varios}`;

/** Lê "22,5" ou "22.5"; vazio ou inválido = null. */
export function lerNumero(texto) {
  const n = Number(String(texto).trim().replace(',', '.'));
  return String(texto).trim() && Number.isFinite(n) ? n : null;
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

/** Sub-abas de uma aba (pílulas), também na URL: #/treinos/<aba>/<sub>. */
export function SubAbas({ base, abas, ativa, rotulo }) {
  return (
    <nav className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-superficie-2 p-1 [scrollbar-width:none]" aria-label={rotulo}>
      {abas.map(([id, texto]) => (
        <a key={id} href={`#/${base}/${id}`} aria-current={ativa === id ? 'page' : undefined}
           className={cx('shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-semibold no-underline transition-colors duration-150',
             ativa === id ? 'bg-superficie text-texto shadow-[0_1px_3px_rgb(0_0_0/0.1)]' : 'text-texto-2 hover:text-texto')}>
          {texto}
        </a>
      ))}
    </nav>
  );
}

/** Pílula de escolha (as perguntas do gerador, do check-in, equipamentos, músculos). */
export function Chip({ ativo, aoClicar, children, tom = 'marca', tamanho = 'md', disabled }) {
  const tons = {
    marca:    'border-marca-600 bg-marca-50 text-marca-800',
    vermelho: 'border-vermelho-600 bg-vermelho-100 text-vermelho-700',
    laranja:  'border-laranja-600 bg-laranja-100 text-laranja-700',
  };
  return (
    <button type="button" aria-pressed={!!ativo} onClick={aoClicar} disabled={disabled}
            className={cx('inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-3.5',
              tamanho === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm',
              ativo ? tons[tom] : 'border-borda-forte bg-superficie text-texto-2 hover:border-texto-3 hover:text-texto')}>
      {children}
    </button>
  );
}

/** Grupo de pílulas de escolha única ou múltipla: opcoes [[valor, rotulo], …]. */
export function Escolhas({ opcoes, valor, aoMudar, multiplo = false, tom, tamanho, rotulo }) {
  const ativo = v => (multiplo ? valor.includes(v) : valor === v);
  const clicar = v => {
    if (!multiplo) return aoMudar(v);
    return aoMudar(valor.includes(v) ? valor.filter(x => x !== v) : [...valor, v]);
  };
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={rotulo}>
      {opcoes.map(([v, texto]) => <Chip key={String(v)} ativo={ativo(v)} aoClicar={() => clicar(v)} tom={tom} tamanho={tamanho}>{texto}</Chip>)}
    </div>
  );
}

/** Rótulo pequeno de seção dentro de um card ("ÚLTIMA SESSÃO"). */
export const rotuloPequeno = 'text-2xs font-bold uppercase tracking-wider text-texto-3';

/** Número grande com rótulo embaixo (os cards de resumo). */
export function Numero({ valor, rotulo, className = '' }) {
  return (
    <div className={cx('flex min-w-0 flex-col', className)}>
      <strong className="font-titulo text-[34px] font-normal leading-none tabular-nums">{valor}</strong>
      <span className="mt-1.5 text-xs text-texto-2">{rotulo}</span>
    </div>
  );
}

/** Largura do elemento em px, medida por callback ref (funciona mesmo quando ele aparece depois). */
export function useLarguraRef() {
  const [largura, setLargura] = useState(0);
  const ref = useCallback(el => {
    if (!el) return undefined;
    const obs = new ResizeObserver(([e]) => setLargura(Math.round(e.contentRect.width)));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, largura];
}

/**
 * Linha simples (SVG desenhado na largura real, para o texto dos eixos não
 * esticar). pontos: [{ rotulo, valor, dica }].
 */
export function GraficoLinha({ pontos, altura = 200, formatar = v => fmtNumero(v), cor = 'laranja', vazio }) {
  const [ref, largura] = useLarguraRef();
  if (pontos.length < 2) {
    return <p className="rounded-xl bg-superficie-2 px-4 py-6 text-center text-sm text-texto-2">{vazio ?? 'Mais um registro e a linha aparece.'}</p>;
  }
  const tons = { laranja: ['stroke-laranja-600', 'fill-laranja-600/10'], marca: ['stroke-marca-600', 'fill-marca-600/8'], verde: ['stroke-verde-600', 'fill-verde-600/10'] }[cor];
  const valores = pontos.map(p => p.valor);
  let min = Math.min(...valores); let max = Math.max(...valores);
  if (min === max) { min = Math.max(0, min - 5); max += 5; }
  const marcas = [min, (min + max) / 2, max];
  // Margem esquerda do tamanho do maior rótulo do eixo (≈ 6,6 px por caractere em 11 px mono).
  const maiorRotulo = Math.max(...marcas.map(v => String(formatar(Math.round(v * 10) / 10)).length));
  const L = Math.max(largura, 240); const A = altura; const M = { cima: 14, baixo: 24, esq: Math.max(36, Math.ceil(maiorRotulo * 6.6) + 10), dir: 12 };
  const x = i => M.esq + (i / (pontos.length - 1)) * (L - M.esq - M.dir);
  const y = v => M.cima + (1 - (v - min) / (max - min)) * (A - M.cima - M.baixo);
  const linha = pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(' ');
  return (
    <div ref={ref} className="w-full">
      {largura > 0 && (
        <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} className="block" role="img"
             aria-label={`De ${formatar(valores[0])} para ${formatar(valores.at(-1))}`}>
          {marcas.map(v => (
            <g key={v}>
              <line x1={M.esq} x2={L - M.dir} y1={y(v)} y2={y(v)} className="stroke-borda" strokeDasharray="3 4" />
              <text x={M.esq - 6} y={y(v) + 4} textAnchor="end" className="fill-texto-3 font-mono text-[11px]">{formatar(Math.round(v * 10) / 10)}</text>
            </g>
          ))}
          <path d={`${linha} L${x(pontos.length - 1)},${A - M.baixo} L${x(0)},${A - M.baixo} Z`} className={tons[1]} />
          <path d={linha} fill="none" className={tons[0]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {pontos.map((p, i) => (
            // eslint-disable-next-line react/no-array-index-key -- a posição é o ponto
            <circle key={i} cx={x(i)} cy={y(p.valor)} r="3.5" className={cx('fill-superficie', tons[0])} strokeWidth="2">
              <title>{p.dica ?? `${p.rotulo}: ${formatar(p.valor)}`}</title>
            </circle>
          ))}
          <text x={x(0)} y={A - 6} className="fill-texto-3 text-[11px]">{pontos[0].rotulo}</text>
          <text x={x(pontos.length - 1)} y={A - 6} textAnchor="end" className="fill-texto-3 text-[11px]">{pontos.at(-1).rotulo}</text>
        </svg>
      )}
    </div>
  );
}

/** Barras verticais (semanas). barras: [{ rotulo, valor, dica, destaque }]. */
export function GraficoBarras({ barras, altura = 160, formatar = v => fmtNumero(v), cor = 'bg-marca-600' }) {
  const max = Math.max(1, ...barras.map(b => b.valor));
  return (
    <div className="flex w-full items-end gap-1.5" style={{ height: altura }} role="img"
         aria-label={barras.map(b => `${b.rotulo}: ${formatar(b.valor)}`).join('; ')}>
      {barras.map((b, i) => (
        // eslint-disable-next-line react/no-array-index-key -- a posição é a semana
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={b.dica ?? `${b.rotulo}: ${formatar(b.valor)}`}>
          <span className="font-mono text-[10px] tabular-nums text-texto-3">{b.valor ? formatar(b.valor) : ''}</span>
          <span className={cx('w-full max-w-9 rounded-t-md transition-[height] duration-500', b.valor ? cor : 'bg-superficie-2', b.destaque && 'ring-2 ring-marca-600/30 ring-offset-1')}
                style={{ height: `${Math.max(3, (b.valor / max) * (altura - 36))}px` }} />
          <span className="w-full truncate text-center text-[10px] text-texto-3">{b.rotulo}</span>
        </div>
      ))}
    </div>
  );
}

/** O traço do GPS, desenhado aqui (sem mapa). linha: [[lat, lon], …]. */
export function Percurso({ linha, altura = 220, className = '' }) {
  const [ref, largura] = useLarguraRef();
  if (!linha || linha.length < 2) return null;
  const lat0 = (linha[0][0] * Math.PI) / 180;
  const xy = linha.map(([lat, lon]) => [lon * Math.cos(lat0), -lat]);
  const xs = xy.map(p => p[0]); const ys = xy.map(p => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const L = Math.max(largura, 200); const M = 16;
  const escala = Math.min((L - 2 * M) / (maxX - minX || 1e-9), (altura - 2 * M) / (maxY - minY || 1e-9));
  const ox = (L - (maxX - minX) * escala) / 2; const oy = (altura - (maxY - minY) * escala) / 2;
  const pts = xy.map(([x, y]) => [ox + (x - minX) * escala, oy + (y - minY) * escala]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <div ref={ref} className={cx('w-full overflow-hidden rounded-xl bg-superficie-2', className)}>
      {largura > 0 && (
        <svg width={L} height={altura} viewBox={`0 0 ${L} ${altura}`} className="block" role="img" aria-label="Traço do percurso">
          <path d={d} fill="none" className="stroke-marca-600" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={pts[0][0]} cy={pts[0][1]} r="5" className="fill-verde-600 stroke-white" strokeWidth="2" />
          <circle cx={pts.at(-1)[0]} cy={pts.at(-1)[1]} r="5" className="fill-vermelho-600 stroke-white" strokeWidth="2" />
        </svg>
      )}
    </div>
  );
}

const ANEIS = [
  { chave: 'min',    meta: 'meta_min',    cor: 'stroke-verde-600',   ponto: 'bg-verde-600',   rotulo: 'Movimento', unidade: 'min' },
  { chave: 'series', meta: 'meta_series', cor: 'stroke-laranja-600', ponto: 'bg-laranja-600', rotulo: 'Força',     unidade: 'séries' },
  { chave: 'km',     meta: 'meta_km',     cor: 'stroke-azul-600',    ponto: 'bg-azul-600',    rotulo: 'Distância', unidade: 'km' },
];

/** Os três anéis do dia: movimento (minutos), força (séries) e distância (km). */
export function Aneis({ totais, preferencias, tamanho = 128 }) {
  const largura = Math.round(tamanho / 11.5);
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
                <circle cx={tamanho / 2} cy={tamanho / 2} r={r} className={cx(a.cor, 'transition-[stroke-dashoffset] duration-1000 ease-[cubic-bezier(.16,1,.3,1)]')}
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
              <span className="font-mono text-xs tabular-nums">
                <b className="font-semibold text-texto">{String(valor).replace('.', ',')}</b>
                <span className="text-texto-3"> de {String(meta).replace('.', ',')} {a.unidade}</span>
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

/** "21/12" e "21/12/2026" */
export const ddmm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const ddmmaaaa = iso => `${ddmm(iso)}/${iso.slice(0, 4)}`;

/** "15/12 a 21/12" */
export const intervaloCurto = (de, ate) => `${ddmm(de)} a ${ddmm(ate)}`;

/** Baixa um arquivo gerado aqui (CSV, JSON, GPX). */
export function baixarArquivo(nome, conteudo, tipo = 'text/plain') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: `${tipo};charset=utf-8` }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

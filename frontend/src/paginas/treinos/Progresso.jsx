import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import {
  treinos, semanasRecentes, seriesPorGrupo, recordes, conquistas, sequenciaDeTreino, totaisDoDia, calcularProntidao, somarDias,
  NOMES_DIAS, diaDaSemana,
} from '../../lib/treinos.js';
import { GRUPOS } from '../../lib/exercicios.js';
import { abrirModal } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { hojeIso, dataLonga } from '../../lib/datas.js';
import { btn, card, cardSub, cardTitulo, cx, seletor } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { MapaMuscular } from '../../componentes/MapaMuscular.jsx';
import { Aneis, GraficoBarras, GraficoLinha, Numero, SubAbas, ddmm, fmtCarga, fmtDuracao, fmtNumero } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Progresso: evolução (semanas, prontidão, músculos, recordes),
 *  anéis e sequência, e conquistas (com cartão para compartilhar).
 * ------------------------------------------------------------------ */

const SUBS = [['evolucao', 'Evolução'], ['aneis', 'Anéis e sequência'], ['conquistas', 'Conquistas']];

export function Progresso({ sub }) {
  const ativa = SUBS.some(([s]) => s === sub) ? sub : 'evolucao';
  return <>
    <SubAbas base="treinos/progresso" abas={SUBS} ativa={ativa} rotulo="Progresso" />
    {ativa === 'aneis' ? <AneisESequencia /> : ativa === 'conquistas' ? <Conquistas /> : <Evolucao />}
  </>;
}

/* ---------- Evolução ---------- */

const METRICAS_SEMANA = [
  ['treinos', 'Treinos', v => String(v)],
  ['min', 'Minutos', v => fmtDuracao(v)],
  ['series', 'Séries', v => String(v)],
  ['km', 'Quilômetros', v => `${fmtNumero(v)} km`],
];

function Evolucao() {
  const { sessoes, checkins, exercicios: proprios } = useLoja(treinos);
  const hoje = hojeIso();
  const [metrica, setMetrica] = useState('treinos');
  const [janela, setJanela] = useState(7);

  if (!sessoes.length && !checkins.length) {
    return (
      <section className={cx(card(), 'items-center py-10 text-center')}>
        <span className="grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-700 [&_svg]:size-6"><Icone nome="relatorios" /></span>
        <h2 className="font-titulo text-2xl font-normal">A evolução aparece com o tempo</h2>
        <p className="max-w-[52ch] text-sm text-texto-2">Depois de alguns treinos, aqui ficam as semanas lado a lado, os músculos que você mais trabalhou, os recordes e a prontidão dos check-ins.</p>
        <a className={btn('primario')} href="#/treinos/treinar">Treinar agora</a>
      </section>
    );
  }

  const semanas = semanasRecentes(sessoes, hoje, 12);
  const [, , fmt] = METRICAS_SEMANA.find(([m]) => m === metrica);
  const barras = semanas.map((s, i) => ({ rotulo: ddmm(s.inicio), valor: s[metrica], dica: `Semana de ${ddmm(s.inicio)}: ${fmt(s[metrica])}`, destaque: i === semanas.length - 1 }));
  const media = semanas.slice(0, -1).reduce((t, s) => t + s[metrica], 0) / 11;
  const atual = semanas.at(-1)[metrica];

  const prontidao = checkins.filter(c => c.data >= somarDias(hoje, -59)).sort((a, b) => a.data.localeCompare(b.data))
    .map(c => ({ rotulo: ddmm(c.data), valor: calcularProntidao(c).pontos, dica: `${dataLonga(c.data)}: ${calcularProntidao(c).pontos}` }));
  const grupos = seriesPorGrupo(sessoes, proprios, hoje, janela);
  const maxGrupo = Math.max(1, ...grupos.map(g => g.series));
  const novos = recordes(sessoes, hoje).filter(r => r.novo);

  return <>
    <section className={card()}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={cardTitulo}>Últimas 12 semanas</h2>
          <p className={cardSub}>Esta semana: <b className="text-texto">{fmt(atual)}</b> · média das anteriores: {fmt(Math.round(media * 10) / 10)}</p>
        </div>
        <div className="flex rounded-lg bg-superficie-2 p-0.5" role="group" aria-label="O que mostrar">
          {METRICAS_SEMANA.map(([m, t]) => (
            <button key={m} type="button" aria-pressed={metrica === m} onClick={() => setMetrica(m)}
                    className={cx('cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold', metrica === m ? 'bg-superficie text-texto shadow-[0_1px_3px_rgb(13_30_61/0.1)]' : 'text-texto-2')}>{t}</button>
          ))}
        </div>
      </div>
      <GraficoBarras barras={barras} formatar={fmt} altura={180} />
    </section>

    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card()}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className={cardTitulo}>Séries por músculo</h2>
            <p className={cardSub}>Músculo principal de cada série válida (aquecimento não conta).</p>
          </div>
          <select className={seletor('sm')} value={janela} onChange={e => setJanela(Number(e.target.value))} aria-label="Período">
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
          </select>
        </div>
        {grupos.length ? (
          <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <MapaMuscular principal={grupos.filter(g => g.series >= maxGrupo / 2).map(g => g.grupo)} auxiliar={grupos.filter(g => g.series < maxGrupo / 2).map(g => g.grupo)} legendas={false} className="mx-auto w-36 sm:w-full" />
            <ul className="flex flex-col gap-2">
              {grupos.map(g => (
                <li key={g.grupo} className="grid grid-cols-[7rem_minmax(0,1fr)_2rem] items-center gap-2 text-sm">
                  <span className="truncate text-texto-2">{GRUPOS[g.grupo] ?? g.grupo}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-superficie-2"><span className="block h-full rounded-full bg-laranja-600" style={{ width: `${(g.series / maxGrupo) * 100}%` }} /></span>
                  <span className="text-right font-mono text-xs tabular-nums">{g.series}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : <p className="text-sm text-texto-2">Nenhuma série de musculação nesse período.</p>}
      </section>

      <section className={card()}>
        <h2 className={cardTitulo}>Prontidão</h2>
        <p className={cardSub}>Dos check-ins dos últimos 60 dias (sono, energia, estresse e dores).</p>
        {prontidao.length ? <GraficoLinha pontos={prontidao} cor="verde" formatar={v => String(Math.round(v))} />
          : <p className="rounded-xl bg-superficie-2 px-4 py-6 text-center text-sm text-texto-2">Faça o check-in em Hoje para acompanhar como você chega aos treinos.</p>}
      </section>
    </div>

    <section className={card()}>
      <h2 className={cardTitulo}>Recordes desta semana</h2>
      {novos.length ? (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {novos.map(r => (
            <li key={r.id} className="flex items-center gap-3 rounded-xl bg-superficie-2 px-3.5 py-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amarelo-100 text-amarelo-700 [&_svg]:size-4.5"><Icone nome="trofeu" /></span>
              <span className="min-w-0">
                <b className="block truncate text-sm">{r.nome}</b>
                <span className="text-xs text-texto-2">{fmtCarga(r.carga)} × {r.reps}{r.anterior ? ` · antes ${fmtCarga(r.anterior)}` : ''}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-texto-2">Nenhum recorde novo nos últimos 7 dias. Constância vem antes da carga.</p>}
    </section>
  </>;
}

/* ---------- Anéis e sequência ---------- */

function AneisESequencia() {
  const { sessoes, fichas, planejados, preferencias } = useLoja(treinos);
  const hoje = hojeIso();
  const seq = sequenciaDeTreino(sessoes, fichas, hoje, planejados);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i - 6));

  return <>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <section className={card()}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className={cardTitulo}>Hoje</h2>
            <p className={cardSub}>Movimento conta minutos de qualquer treino; força, séries válidas; distância, os km.</p>
          </div>
          <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('metas-treino')}><Icone nome="alvo" />Mudar metas</button>
        </div>
        {preferencias.aneis === false
          ? <p className="text-sm text-texto-2">Os anéis estão desligados. Ligue de novo em Ajustes, Treinos.</p>
          : <Aneis totais={totaisDoDia(sessoes, hoje)} preferencias={preferencias} tamanho={168} />}
      </section>

      <section className={card('futuro')}>
        <h2 className={cardTitulo}>Sequência</h2>
        <div className="flex items-end gap-6">
          <Numero valor={seq.dias} rotulo={seq.dias === 1 ? 'dia seguido' : 'dias seguidos'} />
          <Numero valor={seq.recorde} rotulo="recorde" />
        </div>
        <p className="text-sm text-texto-2">
          {seq.planejada ? 'Dia de descanso do plano não quebra a sequência.' : 'Sem plano, só os dias com treino contam. Com um plano, o descanso também vale.'}
        </p>
        <p className={cx('inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', seq.congelamentoLivre ? 'bg-azul-100 text-azul-700' : 'bg-superficie-2 text-texto-2')}>
          {seq.congelamentoLivre ? '1 de 1 congelamento livre este mês' : '0 de 1 congelamento: já usado este mês'}
        </p>
        <p className="text-xs text-texto-3">O congelamento cobre sozinho o primeiro dia perdido de cada mês.</p>
      </section>
    </div>

    <section className={card()}>
      <h2 className={cardTitulo}>Últimos 7 dias</h2>
      <ol className="grid grid-cols-7 gap-2">
        {dias.map(d => {
          const totais = totaisDoDia(sessoes, d);
          return (
            <li key={d} className="flex flex-col items-center gap-1.5">
              <AneisMini totais={totais} preferencias={preferencias} />
              <span className={cx('text-xs', d === hoje ? 'font-bold text-texto' : 'text-texto-3')}>{d === hoje ? 'Hoje' : NOMES_DIAS[diaDaSemana(d)]}</span>
            </li>
          );
        })}
      </ol>
    </section>
  </>;
}

const MINI = [['min', 'meta_min', 'stroke-verde-600'], ['series', 'meta_series', 'stroke-laranja-600'], ['km', 'meta_km', 'stroke-azul-600']];

function AneisMini({ totais, preferencias, tamanho = 52 }) {
  const largura = 5;
  return (
    <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} className="-rotate-90" role="img"
         aria-label={`${totais.min || 0} min, ${totais.series || 0} séries, ${totais.km || 0} km`}>
      {MINI.map(([chave, meta, cor], i) => {
        const r = tamanho / 2 - largura / 2 - i * (largura + 1.5);
        const volta = 2 * Math.PI * r;
        const fracao = Math.min(1, (totais[chave] || 0) / (preferencias[meta] || 1));
        return (
          <g key={chave} fill="none" strokeWidth={largura} strokeLinecap="round">
            <circle cx={tamanho / 2} cy={tamanho / 2} r={r} className="stroke-superficie-2" />
            {fracao > 0 && <circle cx={tamanho / 2} cy={tamanho / 2} r={r} className={cor} strokeDasharray={volta} strokeDashoffset={volta * (1 - fracao)} />}
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- Conquistas ---------- */

function Conquistas() {
  const { sessoes, fichas, planejados } = useLoja(treinos);
  const lista = conquistas(sessoes, fichas, hojeIso(), planejados);
  const feitas = lista.filter(c => c.data).sort((a, b) => b.data.localeCompare(a.data));
  const faltam = lista.filter(c => !c.data).sort((a, b) => b.atual / b.meta - a.atual / a.meta);

  return <>
    <p className="text-sm text-texto-2">{feitas.length} de {lista.length} conquistas. Elas saem do seu histórico: apagou um treino, a conta refaz.</p>
    {feitas.length > 0 && (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {feitas.map(c => (
          <section key={c.id} className={cx(card(), 'border-amarelo-600/30')}>
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amarelo-100 text-amarelo-700 [&_svg]:size-5.5"><Icone nome="trofeu" /></span>
              <div className="min-w-0">
                <h2 className="text-md font-bold">{c.nome}</h2>
                <p className="text-xs text-texto-2">{c.descricao}</p>
                <p className="mt-1 text-xs font-semibold text-amarelo-700">Conquistada em {dataLonga(c.data)}</p>
              </div>
            </div>
            <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'mt-auto self-start')} onClick={() => criarCartao(c)}><Icone nome="imagem" />Criar cartão</button>
          </section>
        ))}
      </div>
    )}
    {faltam.length > 0 && <>
      <h2 className="mt-2 text-2xs font-bold uppercase tracking-wider text-texto-3">Em andamento</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {faltam.map(c => (
          <section key={c.id} className={cx(card(), 'gap-2')}>
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-superficie-2 text-texto-3 [&_svg]:size-5.5"><Icone nome="trofeu" /></span>
              <div className="min-w-0">
                <h2 className="text-md font-bold text-texto-2">{c.nome}</h2>
                <p className="text-xs text-texto-2">{c.descricao}</p>
              </div>
            </div>
            <span className="block h-2 overflow-hidden rounded-full bg-superficie-2"><span className="block h-full rounded-full bg-marca-600" style={{ width: `${(c.atual / c.meta) * 100}%` }} /></span>
            <span className="font-mono text-xs tabular-nums text-texto-2">{fmtNumero(c.atual)} de {fmtNumero(c.meta)} {c.unidade}</span>
          </section>
        ))}
      </div>
    </>}
  </>;
}

/** Desenha um cartão 1080×1350 (PNG) da conquista e baixa ou abre o compartilhar do celular. */
async function criarCartao(c) {
  const L = 1080; const A = 1350;
  const tela = Object.assign(document.createElement('canvas'), { width: L, height: A });
  const g = tela.getContext('2d');
  await document.fonts?.ready;
  const fonte = getComputedStyle(document.body).fontFamily || 'sans-serif';

  const fundo = g.createLinearGradient(0, 0, L, A);
  fundo.addColorStop(0, '#0047ba');
  fundo.addColorStop(1, '#002a70');
  g.fillStyle = fundo;
  g.fillRect(0, 0, L, A);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(L * 0.85, A * 0.2, 140 + i * 90, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.07)'; g.stroke(); }

  g.fillStyle = '#ec7a3c';
  g.beginPath(); g.arc(L / 2, 470, 150, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.font = `700 150px ${fonte}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('★', L / 2, 478);

  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.font = `600 38px ${fonte}`;
  g.fillText('CONQUISTA DESBLOQUEADA', L / 2, 720);
  g.fillStyle = '#fff';
  g.font = `700 92px ${fonte}`;
  quebrar(g, c.nome, L - 160).forEach((t, i) => g.fillText(t, L / 2, 840 + i * 104));
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.font = `400 42px ${fonte}`;
  quebrar(g, c.descricao, L - 200).forEach((t, i) => g.fillText(t, L / 2, 1010 + i * 56));
  g.font = `600 40px ${fonte}`;
  g.fillText(dataLonga(c.data), L / 2, 1150);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.font = `700 34px ${fonte}`;
  g.fillText('Kelmor · Treinos', L / 2, A - 80);

  const blob = await new Promise(r => tela.toBlob(r, 'image/png'));
  if (!blob) { toast('Não deu para criar a imagem neste navegador.', 'erro'); return; }
  const arquivo = new File([blob], `conquista-${c.id}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: c.nome }); return; } catch (falha) { if (falha?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: arquivo.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Cartão baixado.');
}

function quebrar(g, texto, largura) {
  const linhas = [];
  let atual = '';
  for (const palavra of texto.split(' ')) {
    const teste = atual ? `${atual} ${palavra}` : palavra;
    if (g.measureText(teste).width > largura && atual) { linhas.push(atual); atual = palavra; } else atual = teste;
  }
  if (atual) linhas.push(atual);
  return linhas.slice(0, 3);
}

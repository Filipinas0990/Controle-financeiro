import { useEffect, useRef, useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import {
  treinos, aoVivo, adicionarExercicioAoVivo, removerExercicioAoVivo, alterarSerie, adicionarSerie, removerSerie, marcarSerie,
  marcarTodasSeries, repetirPrimeiraSerie, mudarDescanso, pularDescanso, descartarTreino, alternarTipoSerie,
  moverExercicioAoVivo, mudarNomeAoVivo, mudarNotasAoVivo, iniciarDescanso, mudarNotasDoExercicio, TIPOS_SERIE,
} from '../../lib/treinos.js';
import { GRUPOS } from '../../lib/exercicios.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { avisarFimDoTempo } from '../../lib/aviso.js';
import { dataLonga } from '../../lib/datas.js';
import { btn, card, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { fmtRelogio, lerNumero, useAgora } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Treino ao vivo (#/treinos/ao-vivo)
 *
 *  Cada exercício com as séries sugeridas (as da última vez ou as da
 *  ficha), nas colunas do jeito de medir (carga e reps, só reps, tempo
 *  ou distância). Toque no número da série para mudar o tipo
 *  (aquecimento, drop, até a falha). Marcar a série começa o descanso.
 *  Tudo fica salvo no aparelho a cada toque; "Terminar" grava na conta.
 * ------------------------------------------------------------------ */

export function AoVivo() {
  const treino = useLoja(aoVivo);
  const { preferencias: p } = useLoja(treinos);
  const agora = useAgora(true, 500);
  const [editandoNome, setEditandoNome] = useState(false);
  const [verNotas, setVerNotas] = useState(!!treino?.notas);

  // Fim do descanso: avisa uma vez (som e vibração conforme os ajustes) e some.
  const restante = treino?.descanso ? Math.ceil((treino.descanso.ate - agora) / 1000) : null;
  useEffect(() => {
    if (restante != null && restante <= 0) { avisarFimDoTempo({ som: p.som !== false, vibrar: p.vibrar !== false }); pularDescanso(); }
  }, [restante, p.som, p.vibrar]);

  // Tela ligada durante o treino (se o aparelho deixa e está ligado nos ajustes).
  useEffect(() => {
    if (p.tela_ligada === false || !('wakeLock' in navigator)) return undefined;
    let trava = null;
    const pedir = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(t => { trava = t; }).catch(() => {}); };
    pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => { document.removeEventListener('visibilitychange', pedir); trava?.release().catch(() => {}); };
  }, [p.tela_ligada]);

  // O título da aba mostra o descanso (dá para ver de outro app no celular).
  useEffect(() => {
    const original = document.title;
    return () => { document.title = original; };
  }, []);
  useEffect(() => {
    if (restante != null && restante > 0) document.title = `⏱ ${fmtRelogio(restante)} · descanso`;
    else if (treino) document.title = `${treino.nome} · Kelmor`;
  }, [restante, treino]);

  if (!treino) return null;
  const decorrido = Math.max(0, Math.floor((agora - treino.inicio) / 1000));
  const feitas = treino.exercicios.reduce((t, e) => t + e.series.filter(s => s.feita).length, 0);
  const total = treino.exercicios.reduce((t, e) => t + e.series.length, 0);

  async function descartar() {
    const ok = await confirmar({ titulo: 'Descartar este treino?', mensagem: 'Nada dele é salvo.', botao: 'Descartar' });
    if (!ok) return;
    descartarTreino();
    location.hash = '#/treinos/hoje';
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4 pb-24">
      <a className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-texto-2 no-underline hover:text-texto" href="#/treinos/hoje">
        <Icone nome="chev-esq" className="size-4" />Treinos (o treino continua guardado)
      </a>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-2xs font-bold uppercase tracking-wider text-laranja-700">
            {treino.data ? 'Registro de treino' : 'Treino ao vivo'}
            {treino.data && <span className="rounded-full bg-amarelo-100 px-2 py-0.5 normal-case tracking-normal text-amarelo-700">{dataLonga(treino.data)}</span>}
          </p>
          {editandoNome ? (
            <input autoFocus className="mt-0.5 h-11 w-full max-w-md rounded-lg border border-marca-600 bg-superficie px-3 font-titulo text-2xl" maxLength={60} defaultValue={treino.nome}
                   aria-label="Nome do treino"
                   onBlur={ev => { mudarNomeAoVivo(ev.target.value.trim() || treino.nome); setEditandoNome(false); }}
                   onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur(); if (ev.key === 'Escape') setEditandoNome(false); }} />
          ) : (
            <button type="button" className="group flex max-w-full cursor-pointer items-center gap-2 text-left" onClick={() => setEditandoNome(true)} title="Mudar o nome">
              <h1 className="truncate font-titulo text-[28px] leading-tight">{treino.nome}</h1>
              <Icone nome="editar" className="size-4 shrink-0 text-texto-3 opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          )}
          <p className="font-mono text-sm tabular-nums text-texto-2">
            {treino.data ? `${feitas}/${total} séries marcadas` : `${fmtRelogio(decorrido)} · ${feitas}/${total} séries`}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btn('fantasma')} onClick={descartar}>Descartar</button>
          <button type="button" className={btn('primario')} onClick={() => abrirModal('terminar-treino')}><Icone nome="check" />Terminar</button>
        </div>
      </header>

      {restante != null && restante > 0 && <Descanso restante={restante} total={treino.descanso.total} />}

      {!treino.exercicios.length && (
        <p className="rounded-2xl bg-superficie-2 px-4 py-6 text-center text-sm text-texto-2">Treino livre: adicione o primeiro exercício.</p>
      )}
      {treino.exercicios.map((e, i) => (
        <CartaoExercicio key={e.chave} exercicio={e} primeiro={i === 0} ultimo={i === treino.exercicios.length - 1} />
      ))}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn('secundario', { tamanho: 'grande' })} onClick={() => abrirModal('escolher-exercicio', { aoEscolher: adicionarExercicioAoVivo })}>
          <Icone nome="mais" />Adicionar exercício
        </button>
        {!restante && !treino.data && <button type="button" className={btn('fantasma', { tamanho: 'grande' })} onClick={() => iniciarDescanso()}><Icone nome="cronometro" />Descanso agora</button>}
        <button type="button" className={btn('fantasma', { tamanho: 'grande' })} aria-expanded={verNotas} onClick={() => setVerNotas(v => !v)}><Icone nome="comentario" />Notas do treino</button>
      </div>
      {verNotas && (
        <textarea className="min-h-24 w-full rounded-xl border border-borda-forte bg-superficie px-3.5 py-3 text-sm focus:border-marca-600 focus:outline-none"
                  maxLength={1000} placeholder="Como foi? Dor, carga que subiu, máquina ocupada…" value={treino.notas ?? ''} onChange={ev => mudarNotasAoVivo(ev.target.value)} />
      )}
    </div>
  );
}

function Descanso({ restante, total }) {
  return (
    <div className="sticky top-2 z-10 flex items-center gap-3 rounded-2xl bg-painel px-4 py-3 text-white shadow-card">
      <Icone nome="cronometro" className="size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-white/75">Descanso</p>
        <p className="font-mono text-2xl font-semibold tabular-nums leading-none">{fmtRelogio(restante)}</p>
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/20">
          <span className="block h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.min(100, (restante / total) * 100)}%` }} />
        </span>
      </div>
      <button type="button" className="rounded-lg px-2.5 py-1.5 text-sm font-semibold hover:bg-white/10" onClick={() => mudarDescanso(-15)}>−15s</button>
      <button type="button" className="rounded-lg px-2.5 py-1.5 text-sm font-semibold hover:bg-white/10" onClick={() => mudarDescanso(15)}>+15s</button>
      <button type="button" className="rounded-lg bg-white/15 px-3 py-1.5 text-sm font-bold hover:bg-white/25" onClick={pularDescanso}>Pular</button>
    </div>
  );
}

/** Colunas de cada jeito de medir: [campo, rótulo, decimal, máximo]. */
const COLUNAS = {
  carga_reps: [['carga', 'Carga (kg)', true, 1000], ['reps', 'Reps', false, 1000]],
  reps: [['reps', 'Reps', false, 1000]],
  tempo: [['tempo_s', 'Segundos', false, 86400]],
  distancia: [['distancia_m', 'Metros', true, 100000]],
};
const grade = n => (n === 2 ? 'grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem_2rem]' : 'grid-cols-[2.75rem_minmax(0,1fr)_2.75rem_2rem]');

function CartaoExercicio({ exercicio: e, primeiro, ultimo }) {
  const [verNotas, setVerNotas] = useState(!!e.notas);
  const colunas = COLUNAS[e.medicao] ?? COLUNAS.carga_reps;
  async function remover() {
    const ok = await confirmar({ titulo: `Tirar "${e.nome}" do treino?`, mensagem: 'As séries dele somem deste treino.', botao: 'Tirar' });
    if (ok) removerExercicioAoVivo(e.chave);
  }
  let normais = 0;
  return (
    <section className={card('lista')}>
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2 sm:px-5">
        <div className="min-w-0">
          <h2 className="truncate text-md font-bold">{e.nome}</h2>
          {e.grupo && <p className="text-xs text-texto-2">{GRUPOS[e.grupo]}{e.descanso_s ? ` · descanso ${fmtRelogio(e.descanso_s)}` : ''}</p>}
        </div>
        <div className="flex shrink-0 items-center">
          <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} disabled={primeiro} onClick={() => moverExercicioAoVivo(e.chave, -1)} aria-label={`Subir ${e.nome}`}><Icone nome="chev-baixo" className="rotate-180" /></button>
          <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} disabled={ultimo} onClick={() => moverExercicioAoVivo(e.chave, 1)} aria-label={`Descer ${e.nome}`}><Icone nome="chev-baixo" /></button>
          <button type="button" className={cx(iconeBtn('padrao', { tamanho: 'sm' }), verNotas && 'text-marca-700')} aria-pressed={verNotas} onClick={() => setVerNotas(v => !v)} aria-label={`Notas de ${e.nome}`}><Icone nome="comentario" /></button>
          <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={remover} aria-label={`Tirar ${e.nome}`}><Icone nome="lixeira" /></button>
        </div>
      </div>
      {verNotas && (
        <div className="px-4 pb-2 sm:px-5">
          <input className="h-9 w-full rounded-lg border border-borda bg-superficie px-3 text-sm focus:border-marca-600 focus:outline-none" maxLength={200}
                 placeholder="Nota deste exercício (banco no 3, pegada fechada…)" value={e.notas ?? ''}
                 onChange={ev => mudarNotasDoExercicio(e.chave, ev.target.value)} />
        </div>
      )}
      <div className={cx('grid items-center gap-x-2 px-4 pb-1 text-2xs font-bold uppercase tracking-wider text-texto-3 sm:px-5', grade(colunas.length))}>
        <span>Série</span>
        {colunas.map(([c, r]) => <span key={c} className="text-center">{r}</span>)}
        <span className="text-center">Feita</span><span />
      </div>
      <ol className="flex flex-col">
        {e.series.map((s, i) => {
          const numero = s.tipo && s.tipo !== 'normal' ? null : ++normais;
          return (
            // eslint-disable-next-line react/no-array-index-key -- a posição é a identidade da série
            <LinhaSerie key={i} chave={e.chave} indice={i} numero={numero} serie={s} colunas={colunas} podeTirar={e.series.length > 1} />
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-1 pb-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => adicionarSerie(e.chave)}><Icone nome="mais" />Série</button>
          {e.series.length > 1 && (
            <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => repetirPrimeiraSerie(e.chave)} title="Copia carga e repetições da 1ª série para as outras">
              <Icone nome="repetir" />Igual à 1ª
            </button>
          )}
          <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => marcarTodasSeries(e.chave)}>
            <Icone nome="check" />{e.series.every(s => s.feita) ? 'Desmarcar todas' : 'Marcar todas'}
          </button>
        </div>
        <span className="text-2xs text-texto-3">Toque no número para mudar o tipo</span>
      </div>
    </section>
  );
}

const entrada = 'h-10 w-full rounded-lg border border-borda bg-superficie px-2.5 text-center font-mono text-md tabular-nums focus:border-marca-600 focus:outline-none';

/** Campo numérico que aceita "22,5" enquanto digita e só grava quando o número é válido. */
function CampoNumero({ valor, aoMudar, decimal = false, max = 1000, rotulo }) {
  const [texto, setTexto] = useState(valor == null ? '' : String(valor).replace('.', ','));
  const focado = useRef(false);
  useEffect(() => { if (!focado.current) setTexto(valor == null ? '' : String(valor).replace('.', ',')); }, [valor]);
  return (
    <input className={entrada} inputMode={decimal ? 'decimal' : 'numeric'} value={texto} aria-label={rotulo} placeholder="—"
           onFocus={ev => { focado.current = true; ev.target.select(); }}
           onBlur={() => { focado.current = false; setTexto(valor == null ? '' : String(valor).replace('.', ',')); }}
           onChange={ev => {
             const t = ev.target.value.replace(/[^\d.,]/g, '');
             setTexto(t);
             const n = lerNumero(t);
             if (!t.trim()) aoMudar(null);
             else if (n != null && n >= 0 && n <= max) aoMudar(decimal ? n : Math.round(n));
           }} />
  );
}

const SELO = { aquecimento: ['A', 'bg-amarelo-100 text-amarelo-700'], drop: ['D', 'bg-violeta-100 text-violeta-700'], falha: ['F', 'bg-vermelho-100 text-vermelho-600'] };

function LinhaSerie({ chave, indice, numero, serie, colunas, podeTirar }) {
  const [letra, classe] = SELO[serie.tipo] ?? [String(numero), 'text-texto-2 hover:bg-superficie-2'];
  const tipo = TIPOS_SERIE[serie.tipo ?? 'normal'];
  return (
    <li className={cx('grid items-center gap-x-2 px-4 py-1.5 sm:px-5', grade(colunas.length), serie.feita && 'bg-verde-100/60')}>
      <button type="button" onClick={() => alternarTipoSerie(chave, indice)} title={`${tipo} (toque para mudar)`} aria-label={`Série ${indice + 1}: ${tipo}. Mudar o tipo`}
              className={cx('grid size-9 cursor-pointer place-items-center rounded-lg font-mono text-sm font-bold tabular-nums', classe)}>
        {letra}
      </button>
      {colunas.map(([campo, rotulo, decimal, max]) => (
        <CampoNumero key={campo} decimal={decimal} max={max} valor={serie[campo]} rotulo={`${rotulo}, série ${indice + 1}`}
                     aoMudar={v => alterarSerie(chave, indice, { [campo]: campo === 'carga' ? v : (v ?? 0) })} />
      ))}
      <button type="button" onClick={() => marcarSerie(chave, indice)} aria-pressed={serie.feita} aria-label={`Série ${indice + 1} feita`}
              className={cx('grid size-10 cursor-pointer place-items-center rounded-lg border transition-colors duration-150 [&_svg]:size-5',
                serie.feita ? 'border-verde-600 bg-verde-600 text-superficie' : 'border-borda-forte text-texto-3 hover:border-verde-600 hover:text-verde-700')}>
        <Icone nome="check" />
      </button>
      {podeTirar
        ? <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => removerSerie(chave, indice)} aria-label={`Tirar série ${indice + 1}`}><Icone nome="fechar" /></button>
        : <span />}
    </li>
  );
}

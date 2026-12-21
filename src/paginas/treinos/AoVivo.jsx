import { useEffect, useRef, useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import {
  aoVivo, adicionarExercicioAoVivo, removerExercicioAoVivo, alterarSerie, adicionarSerie, removerSerie, marcarSerie,
  mudarDescanso, pularDescanso, terminarTreino, descartarTreino,
} from '../../lib/treinos.js';
import { GRUPOS } from '../../lib/exercicios.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { btn, card, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { fmtRelogio, lerNumero, useAgora } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Treino ao vivo (#/treinos/ao-vivo)
 *
 *  Cada exercício com as séries sugeridas (as da última vez ou as da
 *  ficha). Marcar a série começa o descanso. Tudo fica salvo no aparelho
 *  a cada toque; "Terminar" grava na conta só as séries marcadas.
 * ------------------------------------------------------------------ */

/** Bipe curto e vibração no fim do descanso (sem arquivo de som). */
function avisarFimDoDescanso() {
  try { navigator.vibrate?.([180, 80, 180]); } catch { /* sem vibração */ }
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.frequency.value = 880;
    vol.gain.setValueAtTime(0.15, ctx.currentTime);
    vol.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(vol).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
    osc.onended = () => ctx.close();
  } catch { /* navegador sem áudio */ }
}

export function AoVivo() {
  const treino = useLoja(aoVivo);
  const agora = useAgora(true, 500);
  const [salvando, setSalvando] = useState(false);

  // Fim do descanso: avisa uma vez e some.
  const restante = treino?.descanso ? Math.ceil((treino.descanso.ate - agora) / 1000) : null;
  useEffect(() => {
    if (restante != null && restante <= 0) { avisarFimDoDescanso(); pularDescanso(); }
  }, [restante]);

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

  async function terminar() {
    const ok = await confirmar({
      titulo: 'Terminar o treino?',
      mensagem: feitas < total ? `${feitas} de ${total} séries marcadas. Só as marcadas são salvas.` : `${feitas} séries feitas. Bom treino!`,
      botao: 'Terminar e salvar', perigo: false,
    });
    if (!ok) return;
    setSalvando(true);
    try {
      const sessao = await terminarTreino();
      const n = sessao.series.length;
      toast(`Treino salvo: ${n} ${n === 1 ? 'série' : 'séries'} em ${sessao.duracao_min} min. 💪`);
      location.hash = '#/treinos/resumo';
    } catch (falha) {
      setSalvando(false);
      toast(falha.message || 'Não deu para salvar. O treino continua guardado neste aparelho.', 'erro');
    }
  }

  async function descartar() {
    const ok = await confirmar({ titulo: 'Descartar este treino?', mensagem: 'Nada dele é salvo.', botao: 'Descartar' });
    if (!ok) return;
    descartarTreino();
    location.hash = '#/treinos/resumo';
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4 pb-24">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xs font-bold uppercase tracking-wider text-laranja-700">Treino ao vivo</p>
          <h1 className="truncate font-titulo text-[28px] leading-tight">{treino.nome}</h1>
          <p className="font-mono text-sm tabular-nums text-texto-2">{fmtRelogio(decorrido)} · {feitas}/{total} séries</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btn('fantasma')} onClick={descartar} disabled={salvando}>Descartar</button>
          <button type="button" className={btn('primario')} onClick={terminar} disabled={salvando}>
            <Icone nome="check" />{salvando ? 'Salvando…' : 'Terminar'}
          </button>
        </div>
      </header>

      {restante != null && restante > 0 && <Descanso restante={restante} total={treino.descanso.total} />}

      {!treino.exercicios.length && (
        <p className="rounded-2xl bg-superficie-2 px-4 py-6 text-center text-sm text-texto-2">Treino livre: adicione o primeiro exercício.</p>
      )}
      {treino.exercicios.map(e => <CartaoExercicio key={e.chave} exercicio={e} />)}

      <button type="button" className={cx(btn('secundario', { tamanho: 'grande' }), 'self-start')}
              onClick={() => abrirModal('escolher-exercicio', { aoEscolher: adicionarExercicioAoVivo })}>
        <Icone nome="mais" />Adicionar exercício
      </button>
    </div>
  );
}

function Descanso({ restante, total }) {
  return (
    <div className="sticky top-2 z-10 flex items-center gap-3 rounded-2xl bg-marca-800 px-4 py-3 text-white shadow-card">
      <Icone nome="cronometro" className="size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-white/75">Descanso</p>
        <p className="font-mono text-2xl font-semibold tabular-nums leading-none">{fmtRelogio(restante)}</p>
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/20">
          <span className="block h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${(restante / total) * 100}%` }} />
        </span>
      </div>
      <button type="button" className="rounded-lg px-2.5 py-1.5 text-sm font-semibold hover:bg-white/10" onClick={() => mudarDescanso(-15)}>−15s</button>
      <button type="button" className="rounded-lg px-2.5 py-1.5 text-sm font-semibold hover:bg-white/10" onClick={() => mudarDescanso(15)}>+15s</button>
      <button type="button" className="rounded-lg bg-white/15 px-3 py-1.5 text-sm font-bold hover:bg-white/25" onClick={pularDescanso}>Pular</button>
    </div>
  );
}

function CartaoExercicio({ exercicio: e }) {
  async function remover() {
    const ok = await confirmar({ titulo: `Tirar "${e.nome}" do treino?`, mensagem: 'As séries dele somem deste treino.', botao: 'Tirar' });
    if (ok) removerExercicioAoVivo(e.chave);
  }
  return (
    <section className={card('lista')}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-5">
        <div className="min-w-0">
          <h2 className="truncate text-md font-bold">{e.nome}</h2>
          {e.grupo && <p className="text-xs text-texto-2">{GRUPOS[e.grupo]}</p>}
        </div>
        <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={remover} aria-label={`Tirar ${e.nome}`}>
          <Icone nome="lixeira" />
        </button>
      </div>
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem_2rem] items-center gap-x-2 px-4 pb-1 text-2xs font-bold uppercase tracking-wider text-texto-3 sm:px-5">
        <span>Série</span><span className="text-center">Carga (kg)</span><span className="text-center">Reps</span><span className="text-center">Feita</span><span />
      </div>
      <ol className="flex flex-col">
        {e.series.map((s, i) => (
          // eslint-disable-next-line react/no-array-index-key -- a posição é a identidade da série
          <LinhaSerie key={i} chave={e.chave} indice={i} serie={s} podeTirar={e.series.length > 1} />
        ))}
      </ol>
      <div className="px-4 pt-1 pb-3 sm:px-5">
        <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => adicionarSerie(e.chave)}><Icone nome="mais" />Série</button>
      </div>
    </section>
  );
}

const entrada = 'h-10 w-full rounded-lg border border-borda bg-superficie px-2.5 text-center font-mono text-md tabular-nums focus:border-marca-600 focus:outline-none';

/** Campo numérico que aceita "22,5" enquanto digita e só grava quando o número é válido. */
function CampoNumero({ valor, aoMudar, decimal = false, rotulo }) {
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
             else if (n != null && n >= 0 && n <= 1000) aoMudar(decimal ? n : Math.round(n));
           }} />
  );
}

function LinhaSerie({ chave, indice, serie, podeTirar }) {
  return (
    <li className={cx('grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem_2rem] items-center gap-x-2 px-4 py-1.5 sm:px-5', serie.feita && 'bg-verde-100/60')}>
      <span className="pl-1.5 font-mono text-sm tabular-nums text-texto-2">{indice + 1}</span>
      <CampoNumero decimal valor={serie.carga} rotulo={`Carga da série ${indice + 1}`} aoMudar={carga => alterarSerie(chave, indice, { carga })} />
      <CampoNumero valor={serie.reps} rotulo={`Repetições da série ${indice + 1}`} aoMudar={reps => alterarSerie(chave, indice, { reps: reps ?? 0 })} />
      <button type="button" onClick={() => marcarSerie(chave, indice)} aria-pressed={serie.feita} aria-label={`Série ${indice + 1} feita`}
              className={cx('grid size-10 cursor-pointer place-items-center rounded-lg border transition-colors duration-150 [&_svg]:size-5',
                serie.feita ? 'border-verde-600 bg-verde-600 text-white' : 'border-borda-forte text-texto-3 hover:border-verde-600 hover:text-verde-700')}>
        <Icone nome="check" />
      </button>
      {podeTirar
        ? <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => removerSerie(chave, indice)} aria-label={`Tirar série ${indice + 1}`}><Icone nome="fechar" /></button>
        : <span />}
    </li>
  );
}

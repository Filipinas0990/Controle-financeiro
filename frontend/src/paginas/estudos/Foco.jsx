import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { useAgora } from '../../hooks/useAgora.js';
import {
  estudos, foco, iniciarFoco, pausarFoco, continuarFoco, proximoFoco, pararFoco, mudarAssuntoDoFoco,
  restanteDoFoco, minutosFeitos, minutosDoDia, materiaPorId,
} from '../../lib/estudos.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { hojeIso } from '../../lib/datas.js';
import { btn, campo, campoInput, campoRotulo, card, cx, seletor } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { PontoMateria, corDe, fmtMinutos, fmtRelogio } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Foco: o timer (foco → pausa → próximo)
 *
 *  O tempo corre no aparelho mesmo fora desta aba (o vigia do app avisa
 *  e grava). Aqui ficam o relógio grande, a matéria e o assunto.
 * ------------------------------------------------------------------ */

const FASE = {
  foco:   { rotulo: 'Foco',  cor: 'stroke-marca-600' },
  pausa:  { rotulo: 'Pausa', cor: 'stroke-verde-600' },
  espera: { rotulo: 'Pausa acabou', cor: 'stroke-verde-600' },
};

export function Foco() {
  const { materias, sessoes, preferencias: p } = useLoja(estudos);
  const f = useLoja(foco);
  const agora = useAgora(!!f?.fim, 250);
  const ativas = materias.filter(m => !m.arquivada);
  const [materiaId, setMateriaId] = useState(() => f?.materia_id ?? ultimaMateria(sessoes, ativas));
  const [assunto, setAssunto] = useState(f?.assunto ?? '');

  const hoje = hojeIso();
  const focosHoje = sessoes.filter(s => s.data === hoje && s.origem === 'foco');
  const minHoje = minutosDoDia(sessoes, hoje);

  const restante = f ? restanteDoFoco(f, agora) : p.foco_min * 60;
  const total = f?.total_s ?? p.foco_min * 60;
  const fase = FASE[f?.fase ?? 'foco'];
  const materia = materiaPorId(materias, f ? f.materia_id : materiaId);

  function trocarMateria(id) {
    setMateriaId(id || null);
    if (f) mudarAssuntoDoFoco({ materia_id: id || null });
  }

  async function parar() {
    const feitos = minutosFeitos(f);
    if (f.fase === 'foco' && feitos >= 1) {
      const ok = await confirmar({
        titulo: 'Parar o foco?', mensagem: `Você fez ${fmtMinutos(feitos)}. Eles vão para o histórico.`, botao: 'Parar e salvar', perigo: false,
      });
      if (!ok) return;
      const salva = await pararFoco({ salvar: true });
      toast(salva ? `${fmtMinutos(salva.minutos)} de foco salvos.` : 'Sem internet: o foco fica no aparelho e sobe depois.');
    } else {
      await pararFoco();
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <section className={cx(card(), 'items-center py-8 text-center')}>
        <p className={cx('text-xs font-bold uppercase tracking-wider', f?.fase === 'foco' || !f ? 'text-marca-700' : 'text-verde-700')}>
          {fase.rotulo}{f && !f.fim && f.fase !== 'espera' ? ' · parado' : ''}
        </p>
        <Relogio restante={restante} total={total} cor={materia && f?.fase !== 'pausa' && f?.fase !== 'espera' ? corDe(materia).traco : fase.cor}
                 apagado={!!f && !f.fim} />
        <p className="flex min-h-5 items-center justify-center gap-2 text-sm text-texto-2">
          {materia && <><PontoMateria materia={materia} />{materia.nome}</>}
          {f?.assunto && <span>· {f.assunto}</span>}
        </p>

        <div className="flex flex-wrap justify-center gap-2">
          {!f && (
            <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={() => iniciarFoco({ materia_id: materiaId, assunto })}>
              <Icone nome="cronometro" />Começar foco
            </button>
          )}
          {f?.fase === 'foco' && (f.fim
            ? <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={() => pausarFoco()}>Pausar</button>
            : <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={() => continuarFoco()}>Continuar</button>)}
          {f?.fase === 'pausa' && (f.fim
            ? <button type="button" className={btn('secundario', { tamanho: 'grande' })} onClick={() => pausarFoco()}>Pausar</button>
            : <button type="button" className={btn('secundario', { tamanho: 'grande' })} onClick={() => continuarFoco()}>Continuar</button>)}
          {(f?.fase === 'pausa' || f?.fase === 'espera') && (
            <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={() => proximoFoco()}>
              <Icone nome="cronometro" />{f.fase === 'pausa' ? 'Pular pausa' : 'Próximo foco'}
            </button>
          )}
          {f && <button type="button" className={btn('fantasma', { tamanho: 'grande' })} onClick={parar}>Parar</button>}
        </div>
        {f?.ciclos > 0 && <p className="text-xs text-texto-3">{f.ciclos} {f.ciclos === 1 ? 'foco feito' : 'focos feitos'} nesta sequência</p>}
      </section>

      <div className="flex flex-col gap-4">
        <section className={card()}>
          <label className={campo}>
            <span className={campoRotulo}>Matéria</span>
            <select className={seletor('campo')} value={(f ? f.materia_id : materiaId) ?? ''} onChange={e => trocarMateria(e.target.value)}>
              <option value="">Sem matéria</option>
              {ativas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
          <label className={campo}>
            <span className={campoRotulo}>Assunto <small>(opcional)</small></span>
            <input className={campoInput()} value={f ? f.assunto : assunto} maxLength={120} placeholder="Ex.: Capítulo 3, lista de exercícios"
                   onChange={e => (f ? mudarAssuntoDoFoco({ assunto: e.target.value }) : setAssunto(e.target.value))} />
          </label>
          {!ativas.length && (
            <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'self-start')} onClick={() => abrirModal('materia', { aoCriar: m => trocarMateria(m.id) })}>
              <Icone nome="mais" />Cadastrar matéria
            </button>
          )}
          <p className="text-xs text-texto-2">
            {p.foco_min} min de foco e {p.pausa_min} de pausa. No fim do foco, a sessão vai sozinha para o histórico.{' '}
            <button type="button" className="cursor-pointer font-semibold text-marca-700 underline-offset-2 hover:underline" onClick={() => abrirModal('metas-estudo')}>Mudar tempos</button>
          </p>
        </section>

        <section className={card()}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-md font-bold">Hoje</h2>
            <span className="font-mono text-sm tabular-nums text-texto-2">{fmtMinutos(minHoje)} de {fmtMinutos(p.meta_min)}</span>
          </div>
          {focosHoje.length ? (
            <ul className="flex flex-col divide-y divide-borda">
              {focosHoje.slice(0, 8).map(s => {
                const m = materiaPorId(materias, s.materia_id);
                return (
                  <li key={s.id} className="flex items-center gap-2.5 py-2 text-sm">
                    <PontoMateria materia={m} />
                    <span className="min-w-0 flex-1 truncate">{m?.nome ?? 'Sem matéria'}{s.assunto && <span className="text-texto-2"> · {s.assunto}</span>}</span>
                    <span className="font-mono tabular-nums text-texto-2">{fmtMinutos(s.minutos)}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-texto-2">Nenhum foco hoje ainda.</p>}
        </section>
      </div>
    </div>
  );
}

/** A matéria do último estudo (para já vir escolhida). */
function ultimaMateria(sessoes, ativas) {
  const ultima = sessoes.find(s => s.materia_id && ativas.some(m => m.id === s.materia_id));
  return ultima?.materia_id ?? null;
}

function Relogio({ restante, total, cor, apagado }) {
  const tamanho = 248;
  const largura = 12;
  const r = tamanho / 2 - largura / 2;
  const volta = 2 * Math.PI * r;
  const fracao = total ? restante / total : 0;
  return (
    <div className="relative grid place-items-center" style={{ width: tamanho, height: tamanho }} role="timer" aria-label={`Faltam ${fmtRelogio(restante)}`}>
      <svg width={tamanho} height={tamanho} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" strokeWidth={largura} className="stroke-superficie-2" />
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" strokeWidth={largura} strokeLinecap="round"
                className={cx(cor, 'transition-[stroke-dashoffset] duration-300 ease-linear', apagado && 'opacity-40')}
                strokeDasharray={volta} strokeDashoffset={volta * (1 - fracao)} />
      </svg>
      <span className={cx('relative font-mono text-[56px] font-semibold tracking-tight tabular-nums', apagado && 'text-texto-2')}>{fmtRelogio(restante)}</span>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { pilhaModais, abrirModal } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { hojeIso } from '../../lib/datas.js';
import {
  revisoesDaVez, rotuloDaRevisao, intervaloDaRevisao, gravarRevisao, lerAndamento, acharMeta, abertas, ritmoDaMeta, fmtValor,
  unidadeDaFonte, somarDias, DIAS_SEMANA_REVISAO, DIAS_MES_REVISAO,
} from '../../lib/metas.js';
import { ComMenu, fmtData } from '../tarefas/pecas.jsx';
import { avisar, abrirMeta, mudarEstado } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Revisões da semana e do mês
 *
 *  Só existe uma de cada na vez: a da semana que passou e a do mês que
 *  fechou. Adiar não cria fila; a próxima simplesmente toma o lugar.
 *  O passo a passo (#/metas/revisoes/<semana|mes>/<período>) tem quatro
 *  passos, guarda o rascunho a cada passo e avança com Ctrl+Enter.
 * ------------------------------------------------------------------ */

const NOME = { semana: 'Revisão da semana', mes: 'Revisão do mês' };
const urlDoFluxo = r => `#/metas/revisoes/${r.tipo}/${r.periodo}`;

async function adiar(r, dias) {
  try {
    await gravarRevisao(r.tipo, r.periodo, { estado: 'adiada', adiada_ate: somarDias(hojeIso(), dias) });
    toast(dias === 1 ? 'Fica para amanhã.' : `Fica para daqui a ${dias} dias.`);
  } catch (erro) { avisar(erro); }
}

async function dispensar(r) {
  try {
    await gravarRevisao(r.tipo, r.periodo, { estado: 'dispensada' });
    toast('Revisão dispensada. A próxima chega no tempo dela.');
  } catch (erro) { avisar(erro); }
}

function BotaoAdiar({ revisao, tamanho = 'sm' }) {
  return (
    <ComMenu largura={210} botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={alternar} {...a} className={btn('secundario', { tamanho })}>
        Adiar<Icone nome="chev-baixo" />
      </button>
    )}>
      {fechar => (
        <ul className="flex flex-col">
          {[[1, 'Para amanhã'], [3, 'Daqui a 3 dias'], [7, 'Daqui a uma semana']].map(([d, r]) => (
            <li key={d}>
              <button type="button" onClick={() => { fechar(); adiar(revisao, d); }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.75 text-left text-sm hover:bg-superficie-2">
                {r}<span className="text-2xs text-texto-3">{fmtData(somarDias(hojeIso(), d))}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </ComMenu>
  );
}

/** Faixa no topo das metas ativas quando há revisão para fazer. */
export function AvisoRevisao({ revisao }) {
  const comecada = revisao.situacao === 'rascunho';
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-marca-600/20 bg-marca-50/60 px-4 py-3 max-sm:gap-2.5 max-sm:py-2.5 max-sm:pr-2 sm:flex-wrap">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-superficie text-marca-700 shadow-xs"><Icone nome="repetir" className="size-4.5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-texto">
          {NOME[revisao.tipo]}<span className="max-sm:hidden"> · {rotuloDaRevisao(revisao.tipo, revisao.periodo)}</span>
        </p>
        <p className="truncate text-xs text-texto-2 sm:hidden">{comecada ? 'Começada · ' : ''}{rotuloDaRevisao(revisao.tipo, revisao.periodo)}</p>
        <p className="text-xs text-texto-2 max-sm:hidden">
          {comecada ? 'Você começou: continue de onde parou.' : 'Cinco minutos para olhar o que andou. Adiar não cria fila.'}
        </p>
      </div>
      <div className="flex shrink-0 gap-2 sm:flex-wrap">
        <a href={urlDoFluxo(revisao)} className={btn('marca', { tamanho: 'sm' })}>
          {comecada ? 'Continuar' : <><span className="max-sm:hidden!">Fazer agora</span><span className="sm:hidden!">Fazer</span></>}
        </a>
        <span className="contents max-sm:hidden"><BotaoAdiar revisao={revisao} /></span>
        <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'max-sm:hidden')} onClick={() => dispensar(revisao)}>Dispensar</button>
        <MenuRevisao revisao={revisao} />
      </div>
    </div>
  );
}

/** No celular, Adiar e Dispensar ficam juntos num menu, para a faixa caber numa linha. */
function MenuRevisao({ revisao }) {
  return (
    <ComMenu largura={220} alinhar="fim" titulo="Adiar ou dispensar" botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={alternar} {...a} aria-label="Adiar ou dispensar"
              className="grid size-8 cursor-pointer place-items-center rounded-lg text-texto-2 hover:bg-superficie sm:hidden">
        <Icone nome="reticencias" className="size-4.5" />
      </button>
    )}>
      {fechar => (
        <ul className="flex flex-col">
          {[[1, 'Adiar para amanhã'], [3, 'Adiar 3 dias'], [7, 'Adiar uma semana']].map(([d, r]) => (
            <li key={d}>
              <button type="button" onClick={() => { fechar(); adiar(revisao, d); }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2.5 text-left text-sm hover:bg-superficie-2">
                {r}<span className="text-2xs text-texto-3">{fmtData(somarDias(hojeIso(), d))}</span>
              </button>
            </li>
          ))}
          <li className="mt-1 border-t border-borda pt-1">
            <button type="button" onClick={() => { fechar(); dispensar(revisao); }}
                    className="flex w-full cursor-pointer rounded-lg px-2.5 py-2.5 text-left text-sm text-texto-2 hover:bg-superficie-2">Dispensar esta revisão</button>
          </li>
        </ul>
      )}
    </ComMenu>
  );
}

const SITUACAO = {
  pendente: ['Para fazer', 'bg-amarelo-100 text-amarelo-700'],
  rascunho: ['Começada', 'bg-amarelo-100 text-amarelo-700'],
  adiada: ['Adiada', 'bg-superficie-2 text-texto-2'],
  feita: ['Feita', 'bg-verde-100 text-verde-700'],
  dispensada: ['Dispensada', 'bg-superficie-2 text-texto-3'],
};

export function Revisoes() {
  const estado = useEstado();
  const daVez = revisoesDaVez();
  const prefs = estado.prefsMetas;
  const feitas = estado.revisoesMetas.filter(r => r.estado === 'feita').sort((a, b) => String(b.feita_em).localeCompare(String(a.feita_em)));
  const [aberta, setAberta] = useState(null);

  return (
    <div className="flex flex-col gap-4">
      <header className="min-w-0">
        <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] text-texto sm:text-[30px]">Revisões</h1>
        <p className="mt-1 max-w-[62ch] text-sm text-texto-2">
          Uma olhada rápida no que andou, no que travou e em um ajuste. Só existe uma revisão de cada tipo por vez: adiar ou dispensar não acumula nada.
        </p>
      </header>

      <div className="grid gap-3 md:grid-cols-2">
        {['semana', 'mes'].map((tipo) => {
          const r = daVez.find(x => x.tipo === tipo);
          const quando = tipo === 'semana'
            ? `Toda semana, ${DIAS_SEMANA_REVISAO[prefs?.dia_semana ?? 0].toLowerCase()}`
            : DIAS_MES_REVISAO[prefs?.dia_mes ?? 'ultimo'];
          const [rotulo, tom] = SITUACAO[r?.situacao] ?? [];
          return (
            <section key={tipo} className="flex flex-col gap-3 rounded-2xl border border-borda bg-superficie p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-md font-bold text-texto">{NOME[tipo]}</h2>
                  <p className="text-xs text-texto-3">{quando} · <a href="#/ajustes/financas" className="font-semibold text-marca-700 hover:underline">mudar</a></p>
                </div>
                {rotulo && <span className={cx('rounded-full px-2 py-0.5 text-2xs font-bold', tom)}>{rotulo}</span>}
              </div>
              {r ? (
                <>
                  <p className="text-sm text-texto-2">
                    {rotuloDaRevisao(r.tipo, r.periodo)}
                    {r.situacao === 'adiada' && r.gravada?.adiada_ate && ` · adiada até ${fmtData(r.gravada.adiada_ate)}`}
                    {r.situacao === 'feita' && r.gravada?.feita_em && ` · feita ${fmtData(String(r.gravada.feita_em).slice(0, 10)).replace(/^(Hoje|Amanhã)$/, x => x.toLowerCase()).replace(/^(\d)/, 'em $1')}`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {['pendente', 'rascunho', 'adiada'].includes(r.situacao) && (
                      <a href={urlDoFluxo(r)} className={btn('marca', { tamanho: 'sm' })}>{r.situacao === 'rascunho' ? 'Continuar' : 'Fazer agora'}</a>
                    )}
                    {['pendente', 'rascunho'].includes(r.situacao) && <BotaoAdiar revisao={r} />}
                    {['pendente', 'rascunho', 'adiada'].includes(r.situacao) && (
                      <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => dispensar(r)}>Dispensar</button>
                    )}
                    {r.situacao === 'dispensada' && <a href={urlDoFluxo(r)} className={btn('secundario', { tamanho: 'sm' })}>Fazer mesmo assim</a>}
                    {r.situacao === 'feita' && <a href={urlDoFluxo(r)} className={btn('secundario', { tamanho: 'sm' })}>Rever respostas</a>}
                  </div>
                </>
              ) : <p className="text-sm text-texto-2">A primeira chega no dia marcado.</p>}
            </section>
          );
        })}
      </div>

      {feitas.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-2xs font-bold tracking-wider text-texto-3 uppercase">Feitas</h2>
          <ul className="flex flex-col divide-y divide-borda/70 rounded-2xl border border-borda bg-superficie">
            {feitas.map((r) => {
              const chave = `${r.tipo}:${r.periodo}`;
              return (
                <li key={chave} className="px-4 py-3">
                  <button type="button" onClick={() => setAberta(a => (a === chave ? null : chave))} aria-expanded={aberta === chave}
                          className="flex w-full cursor-pointer items-center gap-2 text-left">
                    <span className="min-w-0 flex-1 text-sm font-semibold text-texto">{rotuloDaRevisao(r.tipo, r.periodo)}</span>
                    <span className="text-2xs text-texto-3">{r.tipo === 'semana' ? 'Semana' : 'Mês'}</span>
                    <Icone nome="chev-baixo" className={cx('size-4 text-texto-3 transition-transform', aberta === chave && 'rotate-180')} />
                  </button>
                  {aberta === chave && <Respostas respostas={r.respostas} className="mt-2" />}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

const PASSOS = [
  ['andou', 'O que andou?', 'Olhe o que mudou nas metas. Vale comemorar o pequeno.'],
  ['travou', 'O que travou?', 'Sem culpa: o que atrapalhou ou ficou parado?'],
  ['ajuste', 'Um ajuste', 'Uma coisa só, pequena, para o próximo período.'],
  ['fim', 'Tudo certo?', 'Confira e conclua. Dá para rever depois.'],
];

function Respostas({ respostas = {}, className = '' }) {
  const itens = PASSOS.slice(0, 3).filter(([k]) => respostas?.[k]);
  if (!itens.length) return <p className={cx('text-sm text-texto-3', className)}>Sem anotações: só o olhar já valeu.</p>;
  return (
    <dl className={cx('flex flex-col gap-2', className)}>
      {itens.map(([k, titulo]) => (
        <div key={k}>
          <dt className="text-2xs font-semibold text-texto-3">{titulo}</dt>
          <dd className="text-sm whitespace-pre-line text-texto">{respostas[k]}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FluxoRevisao({ tipo, periodo }) {
  const estado = useEstado();
  const pilha = useLoja(pilhaModais);
  const valida = tipo === 'semana' ? /^\d{4}-\d{2}-\d{2}$/.test(periodo) : tipo === 'mes' && /^\d{4}-\d{2}$/.test(periodo);
  const gravada = estado.revisoesMetas.find(r => r.tipo === tipo && r.periodo === periodo) ?? null;
  const [passo, setPasso] = useState(0);
  const [respostas, setRespostas] = useState(() => ({ andou: '', travou: '', ajuste: '', ...(gravada?.respostas ?? {}) }));
  const [andamento, setAndamento] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const salvas = useRef(JSON.stringify(gravada?.respostas ?? {}));
  const campo = useRef(null);
  const [de, ate] = valida ? intervaloDaRevisao(tipo, periodo) : [null, null];

  useEffect(() => {
    if (!valida) return undefined;
    let vivo = true;
    lerAndamento(de, ate).then(x => vivo && setAndamento(x)).catch(() => vivo && setAndamento([]));
    return () => { vivo = false; };
  }, [valida, de, ate]);

  useEffect(() => { campo.current?.focus(); }, [passo]);

  const limpas = () => Object.fromEntries(Object.entries(respostas).map(([k, v]) => [k, v.trim() || null]));

  async function guardarRascunho() {
    const agora = JSON.stringify(Object.fromEntries(Object.entries(limpas()).filter(([, v]) => v)));
    if (agora === salvas.current || gravada?.estado === 'feita') return;
    try {
      await gravarRevisao(tipo, periodo, { estado: 'rascunho', respostas: limpas() });
      salvas.current = agora;
    } catch (erro) { avisar(erro); }
  }

  async function ir(novo) {
    await guardarRascunho();
    setPasso(Math.max(0, Math.min(PASSOS.length - 1, novo)));
  }

  async function concluir() {
    setEnviando(true);
    try {
      await gravarRevisao(tipo, periodo, { estado: 'feita', respostas: limpas() });
      toast('Revisão feita. Até a próxima!');
      location.hash = '#/metas/revisoes';
    } catch (erro) { avisar(erro); setEnviando(false); }
  }

  async function sair() {
    await guardarRascunho();
    location.hash = '#/metas/revisoes';
  }

  // Ctrl+Enter avança (no último passo, conclui).
  useEffect(() => {
    const aoTeclar = (e) => {
      if (pilha.length || !(e.ctrlKey || e.metaKey) || e.key !== 'Enter') return;
      e.preventDefault();
      if (passo === PASSOS.length - 1) concluir(); else ir(passo + 1);
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  });

  if (!valida) {
    return <p className="rounded-2xl border border-dashed border-borda px-4 py-10 text-center text-sm text-texto-2">Esta revisão não existe. <a href="#/metas/revisoes" className="font-semibold text-marca-700">Ver revisões</a></p>;
  }

  const [chave, titulo, dica] = PASSOS[passo];
  const emAberto = abertas(estado.metas);
  const atras = emAberto.filter(m => m.estado === 'ativa' && ['atras', 'passou'].includes(ritmoDaMeta(m).tom));

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-2xs font-bold tracking-wider text-marca-700 uppercase">{NOME[tipo]}</p>
          <h1 className="font-titulo text-[24px] leading-tight tracking-[-0.01em] text-texto sm:text-[28px]">{rotuloDaRevisao(tipo, periodo)}</h1>
        </div>
        <button type="button" onClick={sair} className={btn('secundario', { tamanho: 'sm' })} title="Sair e continuar depois">
          <span className="max-sm:hidden!">Sair e continuar depois</span><span className="sm:hidden!">Continuar depois</span>
        </button>
      </header>

      <ol className="grid grid-cols-4 gap-1.5" aria-label="Passos">
        {PASSOS.map(([k, t], i) => (
          <li key={k}>
            <button type="button" onClick={() => ir(i)} aria-current={i === passo ? 'step' : undefined}
                    className="flex w-full cursor-pointer flex-col gap-1.5 text-left">
              <span className={cx('h-1.5 rounded-full transition-colors', i <= passo ? 'bg-marca-600' : 'bg-superficie-2')} />
              <span className={cx('text-2xs font-semibold max-sm:hidden', i === passo ? 'text-texto' : 'text-texto-3')}>{i + 1}. {t}</span>
            </button>
          </li>
        ))}
      </ol>

      <section className="flex flex-col gap-4 rounded-2xl border border-borda bg-superficie p-4 sm:p-6">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-texto">{titulo}</h2>
          <p className="mt-0.5 text-sm text-texto-2">{dica}</p>
        </div>

        {chave === 'andou' && <Andamento itens={andamento} />}
        {chave === 'travou' && atras.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-xl bg-superficie-2 px-3.5 py-3">
            <p className="text-2xs font-semibold text-texto-3">Pode ajudar a pensar</p>
            {atras.slice(0, 5).map(m => (
              <button key={m.id} type="button" onClick={() => abrirMeta(m.id)} className="flex cursor-pointer items-center gap-2 text-left text-sm text-texto hover:text-marca-700">
                <span className="size-1.5 shrink-0 rounded-full bg-amarelo-600" />{m.titulo}<span className="text-2xs text-texto-3">{ritmoDaMeta(m).texto.toLowerCase()}</span>
              </button>
            ))}
          </div>
        )}
        {chave === 'ajuste' && emAberto.length > 0 && (
          <div className="flex flex-col gap-1 rounded-xl bg-superficie-2 px-2 py-2">
            {(atras.length ? atras : emAberto).slice(0, 5).map(m => (
              <div key={m.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1">
                <span className="min-w-0 flex-1 truncate text-sm text-texto">{m.titulo}</span>
                <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('ajustar-meta', { metaId: m.id })}>Ajustar</button>
                {m.estado === 'ativa' && <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => mudarEstado(m, 'pausada')}>Pausar</button>}
              </div>
            ))}
          </div>
        )}

        {chave !== 'fim' ? (
          <textarea
            ref={campo} value={respostas[chave]} maxLength={1500} rows={4}
            onChange={e => setRespostas(r => ({ ...r, [chave]: e.target.value }))}
            placeholder={{ andou: 'Ex.: corri três vezes e terminei o livro.', travou: 'Ex.: a semana de trabalho apertou.', ajuste: 'Ex.: correr de manhã, antes do trabalho.' }[chave]}
            className="w-full resize-y rounded-xl border border-borda-forte bg-superficie px-3.5 py-3 text-base leading-relaxed placeholder:text-texto-3 focus:border-marca-600 focus:ring-3 focus:ring-marca-600/18 focus:outline-none sem-hover:text-[16px]"
          />
        ) : <Respostas respostas={limpas()} />}

        <div className="flex flex-wrap items-center gap-2 border-t border-borda/70 pt-4">
          {passo > 0 && <button type="button" className={btn('fantasma')} onClick={() => ir(passo - 1)}><Icone nome="chev-esq" />Voltar</button>}
          <span className="ml-auto text-2xs text-texto-3 max-sm:hidden">Ctrl Enter</span>
          {chave !== 'fim' && !respostas[chave]?.trim() && <button type="button" className={btn('secundario')} onClick={() => ir(passo + 1)}>Pular</button>}
          {chave !== 'fim'
            ? <button type="button" className={btn('marca')} onClick={() => ir(passo + 1)} disabled={!respostas[chave]?.trim()}>Continuar<Icone nome="chev-dir" /></button>
            : <button type="button" className={btn('marca')} onClick={concluir} disabled={enviando}><Icone nome="check" />Concluir revisão</button>}
        </div>
      </section>
    </div>
  );
}

function Andamento({ itens }) {
  if (itens == null) return <p className="text-sm text-texto-3">Olhando o que mudou…</p>;
  const linhas = itens.map(x => ({ ...x, meta: acharMeta(x.meta_id) })).filter(x => x.meta);
  if (!linhas.length) {
    return <p className="rounded-xl bg-superficie-2 px-3.5 py-3 text-sm text-texto-2">Nenhum número mudou no período. Tudo bem: às vezes a semana é de outra coisa.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5 rounded-xl bg-superficie-2 px-3.5 py-3">
      {linhas.map(({ meta, delta, resultados, marcos }) => {
        const partes = [];
        const opcoes = { dinheiro: meta.dinheiro, unidade: meta.unidade ?? unidadeDaFonte(meta.fonte) };
        if (delta > 0) partes.push(`+${fmtValor(delta, opcoes)}`);
        for (const [rid, v] of Object.entries(resultados ?? {})) {
          const r = meta.resultados?.find(k => k.id === rid);
          if (r && v > 0) partes.push(`${r.titulo ?? 'resultado-chave'}: +${fmtValor(v, { dinheiro: r.dinheiro, unidade: r.unidade ?? unidadeDaFonte(r.fonte) })}`);
        }
        if (marcos > 0) partes.push(`${marcos} ${marcos === 1 ? 'marco' : 'marcos'}`);
        return (
          <li key={meta.id} className="flex items-start gap-2 text-sm">
            <Icone nome="check" className="mt-0.5 size-4 shrink-0 text-verde-700" />
            <button type="button" onClick={() => abrirMeta(meta.id)} className="cursor-pointer text-left font-semibold text-texto hover:text-marca-700">{meta.titulo}</button>
            <span className="text-texto-2">{partes.join(' · ')}</span>
          </li>
        );
      })}
    </ul>
  );
}

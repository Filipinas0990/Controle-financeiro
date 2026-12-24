import { useEffect, useRef, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { pilhaModais, abrirModal, confirmar } from '../../lib/modais.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import {
  FORMATOS_META, FONTES, ESTADOS_META, LIMITES_METAS, acharMeta, salvarMeta, salvarResultado, criarResultado, apagarResultado,
  criarMarco, salvarMarco, apagarMarco, lerAtividades, progressoDaMeta, metaCumprida, ritmoDaMeta, proximoPasso, fmtValor,
  unidadeDaFonte, descreverFonte, nomeDaArea, rotuloDoPeriodo,
} from '../../lib/metas.js';
import { fmtData, ComMenu, digitando, pilula } from '../tarefas/pecas.jsx';
import {
  AnelProgresso, BarraMeta, SeloRitmo, COR_RITMO, MenuMeta, numerosDaMeta, fecharMeta, mudarEstado, avisar,
} from './pecas.jsx';
import { useNomesDasFontes } from './fontes.js';

/* ------------------------------------------------------------------ *
 *  Gaveta da meta (#/metas/…?m=id): presa à direita no computador,
 *  tela cheia no celular. Progresso e como foi calculado, atualizar o
 *  número ou ligar uma fonte, resultados-chave (OKR), próximo passo,
 *  descrição, marcos e o histórico.
 * ------------------------------------------------------------------ */

export function GavetaMeta({ id }) {
  const estado = useEstado();
  const pilha = useLoja(pilhaModais);
  const meta = acharMeta(id);

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape' && !pilha.length && !digitando()) fecharMeta(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [pilha.length]);

  return (
    <div className="fixed inset-0 z-90 flex justify-end bg-veu/25 backdrop-blur-[1px]" onMouseDown={e => { if (e.target === e.currentTarget) fecharMeta(); }}>
      <aside role="dialog" aria-modal="true" aria-label={meta?.titulo ?? 'Meta'}
             className="flex h-full w-full flex-col bg-superficie shadow-alta sm:max-w-150 sm:rounded-l-3xl">
        {meta ? <Conteudo meta={meta} /> : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <p className="text-lg font-bold text-texto">{estado.metasCarregadas ? 'Meta não encontrada' : 'Carregando…'}</p>
            {estado.metasCarregadas && <p className="max-w-xs text-sm text-texto-2">Ela pode ter sido apagada.</p>}
            <button type="button" className={btn('secundario')} onClick={fecharMeta}>Fechar</button>
          </div>
        )}
      </aside>
    </div>
  );
}

function Conteudo({ meta }) {
  const aberta = ['ativa', 'pausada'].includes(meta.estado);
  const area = nomeDaArea(meta.area);
  return (
    <>
      <header className="flex shrink-0 items-center gap-2 border-b border-borda px-4 py-3 sm:px-6">
        <p className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-xs text-texto-3">
          <span>{meta.contexto === 'trabalho' ? 'Trabalho' : 'Vida'}</span>
          {area && <><Icone nome="chev-dir" className="size-3 shrink-0" /><span className="truncate">{area}</span></>}
        </p>
        <MenuMeta meta={meta} />
        <button type="button" onClick={fecharMeta} aria-label="Fechar"
                className="grid size-8 cursor-pointer place-items-center rounded-full bg-superficie-2 text-texto-2 hover:bg-borda hover:text-texto">
          <Icone nome="fechar" className="size-4" />
        </button>
      </header>

      {!aberta && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 bg-superficie-2 px-4 py-2 text-sm text-texto-2 sm:px-6">
          <Icone nome={meta.estado === 'concluida' ? 'trofeu' : 'arquivo'} className="size-4" />
          {ESTADOS_META[meta.estado]}{meta.fechada_em && ` ${fmtData(String(meta.fechada_em).slice(0, 10)).replace(/^(Hoje|Amanhã)$/, x => x.toLowerCase()).replace(/^(\d)/, 'em $1')}`}. O número ficou guardado como estava.
          <button type="button" className="ml-auto cursor-pointer font-bold text-marca-700 underline" onClick={() => mudarEstado(meta, 'ativa')}>Reabrir</button>
        </div>
      )}
      {meta.estado === 'pausada' && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 bg-superficie-2 px-4 py-2 text-sm text-texto-2 sm:px-6">
          <Icone nome="pausa" className="size-4" />Pausada. Nada de cobrança enquanto isso.
          <button type="button" className="ml-auto cursor-pointer font-bold text-marca-700 underline" onClick={() => mudarEstado(meta, 'ativa')}>Retomar</button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-10 sm:px-7">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Titulo meta={meta} />
            <Pilulas meta={meta} />
          </div>
          <Progresso meta={meta} aberta={aberta} />
          {meta.formato === 'okr' && <Resultados meta={meta} aberta={aberta} />}
          {aberta && proximoPasso(meta) && (
            <div className="flex gap-3 rounded-2xl bg-marca-50/70 px-4 py-3">
              <Icone nome="brilho" className="mt-0.5 size-4.5 shrink-0 text-marca-700" />
              <div className="min-w-0">
                <p className="text-2xs font-bold tracking-wider text-marca-700 uppercase">Próximo passo</p>
                <p className="mt-0.5 text-sm text-texto">{proximoPasso(meta)}</p>
              </div>
            </div>
          )}
          {meta.formato === 'smart' && <Smart meta={meta} />}
          <Descricao meta={meta} />
          <Marcos meta={meta} />
          <Atividade meta={meta} />
        </div>
      </div>
    </>
  );
}

/* ---------- Título e pílulas ---------- */

function Titulo({ meta }) {
  const [texto, setTexto] = useState(meta.titulo);
  const campo = useRef(null);
  useEffect(() => { setTexto(meta.titulo); }, [meta.titulo]);
  useEffect(() => {
    const el = campo.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }
  }, [texto]);
  const salvar = () => {
    const limpo = texto.replace(/\s+/g, ' ').trim();
    if (!limpo) { setTexto(meta.titulo); return; }
    if (limpo !== meta.titulo) salvarMeta(meta.id, { titulo: limpo.slice(0, 120) }).catch((e) => { avisar(e); setTexto(meta.titulo); });
  };
  return (
    <textarea
      ref={campo} rows={1} value={texto} maxLength={120} aria-label="Título da meta"
      onChange={e => setTexto(e.target.value)} onBlur={salvar}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { setTexto(meta.titulo); e.currentTarget.blur(); e.stopPropagation(); } }}
      className="w-full resize-none overflow-hidden border-0 bg-transparent p-0 font-titulo text-[24px] leading-tight tracking-[-0.01em] text-texto focus:outline-none sm:text-[28px]"
    />
  );
}

function Pilulas({ meta }) {
  const ajustar = () => abrirModal('ajustar-meta', { metaId: meta.id });
  return (
    <div className="flex flex-wrap gap-1.5">
      <button type="button" className={pilula()} onClick={ajustar} title="Formato">{FORMATOS_META[meta.formato].rotulo}</button>
      <button type="button" className={pilula(!!meta.periodo)} onClick={ajustar} title="Horizonte">
        <Icone nome="horizonte" className="size-3.75" />{rotuloDoPeriodo(meta.horizonte, meta.periodo)}
      </button>
      <button type="button" className={pilula(!!meta.prazo)} onClick={ajustar} title="Prazo">
        <Icone nome="calendario" className="size-3.75" />{meta.prazo ? fmtData(meta.prazo) : 'Sem prazo'}
      </button>
      {meta.contexto === 'vida' && (
        <button type="button" className={pilula(!!meta.area)} onClick={ajustar} title="Área da vida">
          <Icone nome="roda" className="size-3.75" />{nomeDaArea(meta.area) ?? 'Sem área'}
        </button>
      )}
      <span className={cx(pilula(), 'cursor-default hover:border-borda hover:text-texto-2')} title="Início">
        Desde {fmtData(meta.inicio).replace(/^Hoje$/, 'hoje')}
      </span>
    </div>
  );
}

/* ---------- Progresso ---------- */

function Progresso({ meta, aberta }) {
  const pct = progressoDaMeta(meta);
  const ritmo = ritmoDaMeta(meta);
  const nomes = useNomesDasFontes(!!meta.fonte);
  const okr = meta.formato === 'okr';

  async function desligar() {
    const ok = await confirmar({
      titulo: 'Desligar a fonte?',
      mensagem: 'O número fica onde está agora, e daqui em diante você atualiza à mão.',
      botao: 'Desligar',
    });
    if (ok) salvarMeta(meta.id, { fonte: null }).catch(avisar);
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-borda p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <AnelProgresso pct={pct} cor={COR_RITMO[ritmo.tom]} tamanho={84} traco={8}>
          <span className="flex flex-col items-center leading-none"><b className="text-lg tabular-nums">{pct}%</b></span>
        </AnelProgresso>
        <div className="min-w-0 flex-1">
          <p className="text-md font-bold text-texto tabular-nums">{numerosDaMeta(meta)}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {aberta && <SeloRitmo ritmo={ritmo} />}
            {aberta && ritmo.esperado != null && ritmo.tom !== 'feita' && ritmo.tom !== 'passou' && (
              <span className="text-2xs text-texto-3">num ritmo constante, hoje seria {ritmo.esperado}%</span>
            )}
          </div>
          <button type="button" onClick={() => abrirModal('como-calculado', { metaId: meta.id })}
                  className="mt-1.5 cursor-pointer text-xs font-semibold text-marca-700 hover:underline">Como foi calculado</button>
        </div>
      </div>

      {!okr && <BarraMeta pct={pct} esperado={aberta ? ritmo.esperado : null} cor={COR_RITMO[ritmo.tom]} alta />}

      {!okr && meta.fonte && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-superficie-2 px-3 py-2.5 text-sm">
          <Icone nome="link" className="size-4 shrink-0 text-marca-700" />
          <span className="min-w-0 flex-1 text-texto-2">
            Vem de <b className="text-texto">{descreverFonte(meta.fonte, nomes)}</b>, desde {fmtData(meta.inicio)}{aberta ? '' : ' (congelado ao fechar)'}.
          </span>
          {aberta && (
            <span className="flex gap-1">
              <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('fonte-meta', { metaId: meta.id })}>Trocar</button>
              <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={desligar}>Desligar</button>
            </span>
          )}
        </div>
      )}

      {aberta && !okr && (
        <div className="flex flex-wrap gap-2">
          {!meta.fonte && (
            <button type="button" className={btn('marca', { tamanho: 'sm' })} onClick={() => abrirModal('atualizar-meta', { metaId: meta.id })}>
              <Icone nome="editar" />Atualizar o número
            </button>
          )}
          {!meta.fonte && (
            <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('fonte-meta', { metaId: meta.id })}>
              <Icone nome="link" />Ligar a uma fonte
            </button>
          )}
          {metaCumprida(meta) && (
            <button type="button" className={btn('contorno', { tamanho: 'sm' })} onClick={() => mudarEstado(meta, 'concluida')}>
              <Icone nome="trofeu" />Marcar como concluída
            </button>
          )}
        </div>
      )}
      {aberta && okr && metaCumprida(meta) && (
        <button type="button" className={cx(btn('contorno', { tamanho: 'sm' }), 'self-start')} onClick={() => mudarEstado(meta, 'concluida')}>
          <Icone nome="trofeu" />Marcar como concluída
        </button>
      )}
    </section>
  );
}

/* ---------- Resultados-chave (OKR) ---------- */

function Resultados({ meta, aberta }) {
  const resultados = meta.resultados ?? [];
  const [novo, setNovo] = useState(null);
  const nomes = useNomesDasFontes(resultados.some(r => r.fonte));

  async function adicionar() {
    const alvo = Number(String(novo.alvo).replace(',', '.'));
    if (!(alvo > 0)) { avisar(new Error('Diga o número do resultado-chave.')); return; }
    try {
      await criarResultado(meta.id, { titulo: novo.titulo.trim() || null, alvo, unidade: novo.unidade.trim() || null });
      setNovo(null);
    } catch (erro) { avisar(erro); }
  }

  async function tirar(r) {
    const ok = await confirmar({ titulo: 'Tirar este resultado-chave?', mensagem: 'O número e a fonte dele somem. O histórico fica.', botao: 'Tirar' });
    if (ok) apagarResultado(meta.id, r.id).catch(avisar);
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-2xs font-bold tracking-wider text-texto-3 uppercase">Resultados-chave</h2>
      <ul className="flex flex-col divide-y divide-borda/70 rounded-2xl border border-borda">
        {resultados.map((r) => {
          const pct = Math.min(100, Math.round((r.atual / r.alvo) * 100));
          const opcoes = { dinheiro: r.dinheiro, unidade: r.unidade ?? unidadeDaFonte(r.fonte) };
          return (
            <li key={r.id} className="flex flex-col gap-2 px-4 py-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-texto">{r.titulo ?? `Chegar a ${fmtValor(r.alvo, opcoes)}`}</p>
                  <p className="text-xs text-texto-2 tabular-nums">
                    {fmtValor(r.atual, { dinheiro: r.dinheiro })} de {fmtValor(r.alvo, opcoes)} · {pct}%
                    {r.fonte && <> · <Icone nome="link" className="inline size-3" /> {descreverFonte(r.fonte, nomes)}</>}
                  </p>
                </div>
                {aberta && (
                  <ComMenu largura={220} alinhar="fim" titulo="Ações do resultado-chave" botao={({ ref, alternar, ...a }) => (
                    <button ref={ref} type="button" onClick={alternar} {...a} aria-label="Ações do resultado-chave"
                            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-texto-3 hover:bg-superficie-2 hover:text-texto">
                      <Icone nome="reticencias" className="size-4" />
                    </button>
                  )}>
                    {fechar => (
                      <ul className="flex flex-col">
                        {[
                          !r.fonte && ['Atualizar o número', 'editar', () => abrirModal('atualizar-meta', { metaId: meta.id, resultadoId: r.id })],
                          [r.fonte ? 'Trocar a fonte' : 'Ligar a uma fonte', 'link', () => abrirModal('fonte-meta', { metaId: meta.id, resultadoId: r.id })],
                          r.fonte && ['Desligar a fonte', 'fechar', () => salvarResultado(meta.id, r.id, { fonte: null }).catch(avisar)],
                          resultados.length > LIMITES_METAS.resultadosMin && ['Tirar', 'lixeira', () => tirar(r)],
                        ].filter(Boolean).map(([rotulo, icone, acao]) => (
                          <li key={rotulo}>
                            <button type="button" onClick={() => { fechar(); acao(); }}
                                    className={cx('flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.75 text-left text-sm hover:bg-superficie-2', rotulo === 'Tirar' ? 'text-vermelho-600' : 'text-texto')}>
                              <Icone nome={icone} className="size-4" />{rotulo}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </ComMenu>
                )}
              </div>
              <BarraMeta pct={pct} cor={pct >= 100 ? 'var(--color-verde-600)' : 'var(--color-marca-600)'} />
            </li>
          );
        })}
      </ul>
      {aberta && resultados.length < LIMITES_METAS.resultadosMax && (novo ? (
        <form className="grid grid-cols-2 gap-2 rounded-2xl border border-dashed border-borda-forte p-3 sm:flex sm:flex-wrap sm:items-end" onSubmit={(e) => { e.preventDefault(); adicionar(); }}>
          <input autoFocus value={novo.titulo} onChange={e => setNovo({ ...novo, titulo: e.target.value })} placeholder="Resultado-chave (opcional)" maxLength={120}
                 className="col-span-2 h-9 min-w-0 rounded-lg border border-borda bg-superficie px-2.5 text-sm sm:min-w-40 sm:flex-1 sem-hover:text-[16px]" />
          <input value={novo.alvo} onChange={e => setNovo({ ...novo, alvo: e.target.value })} placeholder="Alvo" inputMode="decimal" aria-label="Alvo"
                 className="h-9 min-w-0 rounded-lg border border-borda bg-superficie px-2.5 text-sm tabular-nums sm:w-20 sem-hover:text-[16px]" />
          <input value={novo.unidade} onChange={e => setNovo({ ...novo, unidade: e.target.value })} placeholder="Unidade" maxLength={30} aria-label="Unidade"
                 className="h-9 min-w-0 rounded-lg border border-borda bg-superficie px-2.5 text-sm sm:w-24 sem-hover:text-[16px]" />
          <div className="col-span-2 flex flex-row-reverse gap-2 sm:contents">
            <button type="submit" className={btn('marca', { tamanho: 'sm' })}>Adicionar</button>
            <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => setNovo(null)}>Cancelar</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setNovo({ titulo: '', alvo: '', unidade: '' })}
                className="flex cursor-pointer items-center gap-1.5 self-start rounded-lg px-2 py-1 text-sm font-semibold text-marca-700 hover:bg-marca-50">
          <Icone nome="mais" className="size-4" />Resultado-chave
        </button>
      ))}
    </section>
  );
}

/* ---------- SMART, descrição ---------- */

const PERGUNTAS_SMART = [
  ['especifica', 'O que exatamente'],
  ['atingivel', 'Por que é possível'],
  ['relevante', 'Por que importa'],
];

function Smart({ meta }) {
  const s = meta.smart ?? {};
  if (!PERGUNTAS_SMART.some(([k]) => s[k])) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-2xs font-bold tracking-wider text-texto-3 uppercase">SMART</h2>
      <dl className="grid gap-2 sm:grid-cols-3">
        {PERGUNTAS_SMART.filter(([k]) => s[k]).map(([k, rotulo]) => (
          <div key={k} className="rounded-xl bg-superficie-2 px-3 py-2.5">
            <dt className="text-2xs font-semibold text-texto-3">{rotulo}</dt>
            <dd className="mt-0.5 text-sm whitespace-pre-line text-texto">{s[k]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Descricao({ meta }) {
  const [texto, setTexto] = useState(meta.descricao ?? '');
  const campo = useRef(null);
  useEffect(() => { setTexto(meta.descricao ?? ''); }, [meta.descricao]);
  useEffect(() => {
    const el = campo.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${Math.max(64, el.scrollHeight)}px`; }
  }, [texto]);
  const salvar = () => {
    const limpo = texto.trim();
    if (limpo !== (meta.descricao ?? '')) salvarMeta(meta.id, { descricao: limpo || null }).catch(avisar);
  };
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-2xs font-bold tracking-wider text-texto-3 uppercase">Descrição</h2>
      <textarea
        ref={campo} value={texto} maxLength={5000} onChange={e => setTexto(e.target.value)} onBlur={salvar}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.currentTarget.blur(); e.stopPropagation(); } }}
        placeholder="Por que esta meta importa? Anote o plano, links ou o que for ajudar."
        className="w-full resize-none rounded-xl border border-transparent bg-superficie-2/60 px-3 py-2.5 text-sm leading-relaxed text-texto placeholder:text-texto-3 hover:border-borda focus:border-marca-600 focus:bg-superficie focus:outline-none sem-hover:text-[16px]"
      />
    </section>
  );
}

/* ---------- Marcos ---------- */

function Marcos({ meta }) {
  const marcos = meta.marcos ?? [];
  const [novo, setNovo] = useState('');
  const feitos = marcos.filter(x => x.concluido_em).length;

  async function adicionar() {
    const limpo = novo.replace(/\s+/g, ' ').trim();
    if (!limpo) return;
    try {
      await criarMarco(meta.id, limpo.slice(0, 120));
      setNovo('');
    } catch (erro) { avisar(erro); }
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center justify-between text-2xs font-bold tracking-wider text-texto-3 uppercase">
        Marcos{marcos.length > 0 && <span className="font-semibold normal-case tracking-normal">{feitos} de {marcos.length}</span>}
      </h2>
      {marcos.length > 0 && (
        <ul className="flex flex-col">
          {marcos.map(x => (
            <li key={x.id} className="group flex items-center gap-2.5 rounded-lg px-1 py-1.25 hover:bg-superficie-2/70">
              <input type="checkbox" checked={!!x.concluido_em} aria-label={x.titulo}
                     onChange={e => salvarMarco(meta.id, x.id, { concluido: e.target.checked }).catch(avisar)}
                     className="size-4 shrink-0 cursor-pointer accent-marca-600" />
              <span className={cx('min-w-0 flex-1 text-sm', x.concluido_em ? 'text-texto-3 line-through' : 'text-texto')}>{x.titulo}</span>
              <button type="button" onClick={() => apagarMarco(meta.id, x.id).catch(avisar)} aria-label={`Tirar o marco ${x.titulo}`}
                      className="grid size-6 cursor-pointer place-items-center rounded text-texto-3 opacity-0 group-hover:opacity-100 hover:text-vermelho-600 focus:opacity-100 max-lg:opacity-100">
                <Icone nome="fechar" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {marcos.length < LIMITES_METAS.marcos && (
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); adicionar(); }}>
          <Icone nome="bandeira" className="ml-1 size-4 shrink-0 text-texto-3" />
          <input value={novo} onChange={e => setNovo(e.target.value)} placeholder="Novo marco" maxLength={120} aria-label="Novo marco"
                 onKeyDown={(e) => { if (e.key === 'Escape') { setNovo(''); e.currentTarget.blur(); e.stopPropagation(); } }}
                 className="h-8.5 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 text-sm placeholder:text-texto-3 hover:border-borda focus:border-marca-600 focus:outline-none sem-hover:text-[16px]" />
          {novo.trim() && <button type="submit" className={btn('secundario', { tamanho: 'sm' })}>Adicionar</button>}
        </form>
      )}
    </section>
  );
}

/* ---------- Histórico ---------- */

const ROTULO_ESTADO = { ativa: 'Reabriu', pausada: 'Pausou', concluida: 'Concluiu', arquivada: 'Arquivou' };

function fraseDaAtividade(a, meta) {
  const d = a.dados ?? {};
  const opcoes = d.resultado
    ? (() => { const r = meta.resultados?.find(x => x.id === d.resultado); return { dinheiro: r?.dinheiro, unidade: r?.unidade }; })()
    : { dinheiro: meta.dinheiro, unidade: meta.unidade };
  const onde = d.nome ? ` em “${d.nome}”` : '';
  switch (a.tipo) {
    case 'criou': return d.de ? 'Veio das metas financeiras' : 'Criou a meta';
    case 'atualizou': return `Atualizou${onde} de ${fmtValor(d.de, opcoes)} para ${fmtValor(d.para, opcoes)}`;
    case 'ligou_fonte': return `Ligou${onde} a ${FONTES[d.tipo]?.rotulo ?? 'uma fonte'}`;
    case 'desligou_fonte': return `Desligou a fonte${onde}; o número ficou guardado`;
    case 'ajustou':
      if (d.campo === 'prazo') return d.para ? `Mudou o prazo para ${fmtData(d.para)}` : 'Tirou o prazo';
      return `Mudou o alvo de ${fmtValor(d.de, meta)} para ${fmtValor(d.para, meta)}`;
    case 'estado': return d.de === 'pausada' && d.para === 'ativa' ? 'Retomou' : ROTULO_ESTADO[d.para] ?? 'Mudou a situação';
    case 'marco': return d.concluido ? `Concluiu o marco “${d.titulo}”` : `Reabriu o marco “${d.titulo}”`;
    default: return 'Mudou a meta';
  }
}

const QUANDO = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Atividade({ meta }) {
  const [itens, setItens] = useState(null);
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    let vivo = true;
    lerAtividades(meta.id).then(x => vivo && setItens(x)).catch(() => vivo && setItens([]));
    return () => { vivo = false; };
  }, [meta.id, meta.atualizado_em, meta.marcos?.length]);
  if (!itens?.length) return null;
  const visiveis = aberto ? itens : itens.slice(0, 5);
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-2xs font-bold tracking-wider text-texto-3 uppercase">Histórico</h2>
      <ol className="flex flex-col gap-2 border-l border-borda pl-4">
        {visiveis.map(a => (
          <li key={a.id} className="relative text-sm text-texto-2 before:absolute before:top-1.75 before:-left-[19px] before:size-1.5 before:rounded-full before:bg-borda-forte">
            {fraseDaAtividade(a, meta)}
            <span className="ml-1.5 text-2xs text-texto-3">{QUANDO.format(new Date(a.criado_em))}</span>
          </li>
        ))}
      </ol>
      {itens.length > 5 && (
        <button type="button" onClick={() => setAberto(x => !x)} className="cursor-pointer self-start text-xs font-semibold text-marca-700 hover:underline">
          {aberto ? 'Mostrar menos' : `Ver tudo (${itens.length})`}
        </button>
      )}
    </section>
  );
}

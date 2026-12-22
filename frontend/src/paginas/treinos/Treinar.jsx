import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { treinos, criarFicha, resumoDaSessao, serieValida, checkinDe } from '../../lib/treinos.js';
import { treinoDeHoje } from '../../lib/plano-treino.js';
import { gerarTreino, FOCOS, TEMPOS, SENSACOES, EQUIPAMENTOS_GERADOR } from '../../lib/gerador-treino.js';
import { EQUIPAMENTOS, GRUPOS, NIVEIS, OBJETIVOS } from '../../../../backend/src/compartilhado/treinos.js';
import { abrirModal } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, card, cardSub, cardTitulo, cx, linkSeta } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Escolhas, comecarTreino, ddmmaaaa, fmtDuracao, rotuloPequeno } from './pecas.jsx';
import { contextoDoGerador, minutosDoPerfil, sensacaoDoDia } from './acoes.js';
import { PrepararGps } from './Gps.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Treinar: como começar. #/treinos/treinar/gerar é o gerador por
 *  regras; #/treinos/treinar/gps[/<modalidade>], a preparação do GPS.
 * ------------------------------------------------------------------ */

export function Treinar({ sub }) {
  if (sub === 'gerar') return <Gerador />;
  if (sub === 'gps') return <PrepararGps />;
  return <Escolha />;
}

function Bloco({ icone, titulo, texto, children, tom = 'bg-marca-50 text-marca-700', className = '' }) {
  return (
    <section className={cx(card(), className)}>
      <div className="flex items-start gap-3.5">
        <span className={cx('grid size-10 shrink-0 place-items-center rounded-icone [&_svg]:size-5', tom)}><Icone nome={icone} /></span>
        <div className="min-w-0">
          <h2 className={cardTitulo}>{titulo}</h2>
          <p className="mt-1 text-sm text-texto-2">{texto}</p>
        </div>
      </div>
      {children && <div className="mt-auto flex flex-wrap gap-2">{children}</div>}
    </section>
  );
}

function Escolha() {
  const { fichas, sessoes, planejados } = useLoja(treinos);
  const doDia = treinoDeHoje(planejados, sessoes, fichas);
  const recentes = sessoes.slice(0, 5);
  return <>
    <p className="text-md text-texto-2">Escolha como começar. Sem cobrança: o treino possível de hoje já vale.</p>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {!doDia && (
        <Bloco icone="calendario" titulo="Montar um plano" texto="Nada planejado para hoje. Diga os dias que você tem e o Kelmor distribui as semanas, com descanso no meio.">
          <button type="button" className={btn('primario')} onClick={() => abrirModal('programa')}>Criar programa</button>
          <a className={btn('fantasma')} href="#/treinos/plano">Ver calendário</a>
        </Bloco>
      )}
      <Bloco icone="haltere" titulo="Treino livre" texto="Sem ficha: você vai escolhendo os exercícios enquanto treina." tom="bg-laranja-100 text-laranja-700">
        <button type="button" className={btn('primario')} onClick={() => comecarTreino()}>Começar livre</button>
      </Bloco>
      <Bloco icone="brilho" titulo="Gerar por regras" texto="Quatro respostas e o treino sai na hora, montado com o seu equipamento e o seu nível. Sem IA, roda aqui mesmo." tom="bg-violeta-100 text-violeta-700">
        <a className={btn('primario')} href="#/treinos/treinar/gerar">Gerar treino</a>
      </Bloco>
    </div>

    <section className={card()}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={cardTitulo}>Começar de uma ficha</h2>
          <p className={cardSub}>A ficha guarda os exercícios, as séries e o descanso: é só apertar e treinar.</p>
        </div>
        <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('ficha')}><Icone nome="mais" />Criar ficha</button>
      </div>
      {fichas.length ? (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {fichas.map(f => (
            <li key={f.id}>
              <button type="button" onClick={() => comecarTreino({ ficha: f })} disabled={!f.itens.length}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-borda px-3.5 py-3 text-left transition-colors duration-150 hover:border-marca-600/50 hover:bg-marca-50/50 disabled:cursor-not-allowed disabled:opacity-60">
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm">{f.nome}</b>
                  <span className="text-xs text-texto-2">{f.itens.length} exercícios · {f.itens.reduce((t, i) => t + i.series, 0)} séries</span>
                </span>
                <span className="text-xs font-bold text-marca-700">Começar</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-texto-2">Nenhuma ficha ainda. Ela guarda os exercícios do treino para você começar mais rápido da próxima vez.</p>}
    </section>

    <div className="grid gap-4 md:grid-cols-2">
      <Bloco icone="cronometro" titulo="Atividade com GPS" texto="Corrida, caminhada ou bike com o percurso. O traço é desenhado no aparelho e só você vê." tom="bg-azul-100 text-azul-700">
        <a className={btn('primario')} href="#/treinos/treinar/gps">Preparar o GPS</a>
      </Bloco>
      <Bloco icone="editar" titulo="Atividade sem GPS" texto="Natação, yoga, esporte, esteira ou um treino que já aconteceu: tipo, tempo e esforço." tom="bg-verde-100 text-verde-700">
        <button type="button" className={btn('primario')} onClick={() => abrirModal('atividade')}>Registrar à mão</button>
      </Bloco>
    </div>

    {recentes.length > 0 && (
      <section className={card('lista')}>
        <h2 className="border-b border-borda px-5 py-3.5 text-md font-bold">Treinos recentes</h2>
        <ul className="flex flex-col divide-y divide-borda">
          {recentes.map(s => (
            <li key={s.id} className="flex items-center gap-3 px-5 py-3">
              <a href={`#/treinos/historico/sessao/${s.id}`} className="min-w-0 flex-1 no-underline">
                <b className="block truncate text-sm text-texto">{s.nome}</b>
                <span className="text-xs text-texto-2">{ddmmaaaa(s.data)} · {fmtDuracao(s.duracao_min)} · {resumoDaSessao(s)}</span>
              </a>
              {s.tipo === 'forca' && (s.series ?? []).some(serieValida) && (
                <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => comecarTreino({ repetir: s })}><Icone nome="repetir" />Repetir</button>
              )}
            </li>
          ))}
        </ul>
      </section>
    )}
  </>;
}

/* ---------- Gerador por regras ---------- */

const OPCOES_TEMPO = TEMPOS.map(t => [t, `${t} min`]);
const OPCOES_FOCO = Object.entries(FOCOS);
const OPCOES_EQUIP = EQUIPAMENTOS_GERADOR.map(e => [e, EQUIPAMENTOS[e]]);
const OPCOES_SENSACAO = Object.entries(SENSACOES);

function Gerador() {
  const { preferencias: p, checkins } = useLoja(treinos);
  const [respostas, setRespostas] = useState(() => ({
    minutos: minutosDoPerfil(),
    foco: 'corpo',
    equipamentos: (p.equipamentos ?? []).filter(e => EQUIPAMENTOS_GERADOR.includes(e)).length
      ? p.equipamentos.filter(e => EQUIPAMENTOS_GERADOR.includes(e)) : ['halteres', 'peso-corporal'],
    sensacao: sensacaoDoDia(),
  }));
  const [troca, setTroca] = useState(0);
  const [gerado, setGerado] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const mudar = campo => valor => setRespostas(r => ({ ...r, [campo]: valor }));
  const dores = checkinDe(checkins)?.dores ?? [];

  function gerar(proximaTroca = troca) {
    if (!respostas.equipamentos.length) return toast('Marque pelo menos um equipamento (ou peso do corpo).', 'erro');
    setTroca(proximaTroca);
    setGerado(gerarTreino(respostas, contextoDoGerador({ troca: proximaTroca })));
    return undefined;
  }

  async function salvarComoFicha() {
    setSalvando(true);
    try {
      const ficha = await criarFicha({ nome: gerado.nome, dias: [], itens: gerado.itens });
      toast(`Ficha "${ficha.nome}" criada na Biblioteca.`);
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    }
    setSalvando(false);
  }

  return <>
    <a className="inline-flex items-center gap-1 self-start text-sm text-texto-2 no-underline hover:text-texto" href="#/treinos/treinar">
      <Icone nome="chev-esq" className="size-4" />Treinar
    </a>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section className={cx(card(), 'gap-6')}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-titulo text-2xl font-normal">Gerar treino por regras</h2>
            <p className={cardSub}>{gerado ? 'Passo 2 de 2. Confira, troque se quiser e comece.' : 'Passo 1 de 2. Quatro respostas e o treino sai na hora.'}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-verde-100 px-2.5 py-1 text-2xs font-bold text-verde-700"><Icone nome="check" className="size-3.5" />Sem IA, no aparelho</span>
        </div>

        {!gerado ? <>
          <Pergunta titulo="Quanto tempo você tem?"><Escolhas opcoes={OPCOES_TEMPO} valor={respostas.minutos} aoMudar={mudar('minutos')} rotulo="Tempo" /></Pergunta>
          <Pergunta titulo="Qual o foco?"><Escolhas opcoes={OPCOES_FOCO} valor={respostas.foco} aoMudar={mudar('foco')} rotulo="Foco" /></Pergunta>
          <Pergunta titulo="Que equipamento você tem hoje?" dica="Pode marcar mais de um.">
            <Escolhas multiplo opcoes={OPCOES_EQUIP} valor={respostas.equipamentos} aoMudar={mudar('equipamentos')} rotulo="Equipamento" />
          </Pergunta>
          <Pergunta titulo="Como você está?"><Escolhas opcoes={OPCOES_SENSACAO} valor={respostas.sensacao} aoMudar={mudar('sensacao')} rotulo="Como você está" /></Pergunta>
          <button type="button" className={cx(btn('primario', { tamanho: 'grande' }), 'self-start')} onClick={() => gerar(0)}><Icone nome="brilho" />Gerar treino</button>
        </> : <>
          <div>
            <h3 className="font-titulo text-[28px] font-normal leading-tight">{gerado.nome}</h3>
            <p className="mt-1 text-sm text-texto-2">{gerado.itens.length} exercícios · {gerado.itens.reduce((t, i) => t + i.series, 0)} séries · uns {gerado.estimado_min} min com aquecimento</p>
          </div>
          <ol className="flex flex-col divide-y divide-borda rounded-xl border border-borda">
            {gerado.itens.map((i, n) => (
              <li key={i.exercicio} className="flex items-center gap-3 px-4 py-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-superficie-2 font-mono text-xs text-texto-2">{n + 1}</span>
                <span className="min-w-0 flex-1">
                  <a className="block truncate text-sm font-semibold text-texto no-underline hover:underline" href={`#/treinos/biblioteca/exercicio/${i.exercicio}`}>{i.nome}</a>
                  <span className="text-xs text-texto-2">{GRUPOS[i.grupo]}</span>
                </span>
                <span className="shrink-0 text-right font-mono text-xs tabular-nums text-texto-2">{i.series} × {i.reps}<br />{i.descanso_s}s desc.</span>
              </li>
            ))}
          </ol>
          {gerado.avisos.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-xl bg-superficie-2 px-4 py-3 text-xs text-texto-2">
              {gerado.avisos.map(a => <li key={a}>{a}</li>)}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={() => comecarTreino({ itens: gerado.itens, nome: gerado.nome })}>
              <Icone nome="haltere" />Começar agora
            </button>
            <button type="button" className={btn('secundario', { tamanho: 'grande' })} onClick={() => gerar(troca + 1)}><Icone nome="repetir" />Trocar exercícios</button>
            <button type="button" className={btn('secundario', { tamanho: 'grande' })} onClick={salvarComoFicha} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar como ficha'}</button>
            <button type="button" className={btn('fantasma', { tamanho: 'grande' })} onClick={() => setGerado(null)}>Mudar respostas</button>
          </div>
        </>}
      </section>

      <aside className={cx(card(), 'self-start bg-superficie-2/60')}>
        <h2 className="text-md font-bold">O que o gerador usa</h2>
        <p className="-mt-2 text-xs text-texto-2">Tudo fica na sua conta: nada vai para outro serviço.</p>
        <dl className="flex flex-col gap-3 text-sm">
          <div><dt className={rotuloPequeno}>Suas respostas</dt><dd className="mt-0.5 text-texto-2">tempo, foco, equipamento e como você está</dd></div>
          <div>
            <dt className={rotuloPequeno}>Seu perfil de treino</dt>
            <dd className="mt-0.5 text-texto-2">
              {p.nivel || p.objetivo ? [p.nivel && NIVEIS[p.nivel], p.objetivo && OBJETIVOS[p.objetivo]].filter(Boolean).join(' · ') : 'Não preenchido: treino para quem está começando'}
            </dd>
          </div>
          <div>
            <dt className={rotuloPequeno}>Regiões a poupar e dores de hoje</dt>
            <dd className="mt-0.5 text-texto-2">{[...new Set([...(p.poupar ?? []), ...dores])].map(g => GRUPOS[g]).join(', ') || 'Nenhuma'}</dd>
          </div>
          <div><dt className={rotuloPequeno}>Onde roda</dt><dd className="mt-0.5 text-texto-2">Aqui no aparelho, com regras fixas. Sem IA.</dd></div>
        </dl>
        <a className={linkSeta} href="#/ajustes/treinos">Mudar o perfil<Icone nome="seta-dir" /></a>
      </aside>
    </div>
  </>;
}

function Pergunta({ titulo, dica, children }) {
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2.5 text-md font-semibold">{titulo}{dica && <span className="ml-2 text-xs font-normal text-texto-3">{dica}</span>}</legend>
      {children}
    </fieldset>
  );
}


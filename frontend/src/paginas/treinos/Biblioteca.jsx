import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import {
  treinos, alternarFavorito, exerciciosComHistorico, historicoDoExercicio, TIPOS_TREINO,
} from '../../lib/treinos.js';
import {
  biblioteca, filtrarExercicios, acharExercicio, semAcento, CATEGORIAS, GRUPOS, EQUIPAMENTOS, NIVEIS, MEDICOES,
} from '../../lib/exercicios.js';
import { estimarMinutos } from '../../lib/gerador-treino.js';
import { MODALIDADES, TIPOS_COM_GPS } from '../../../../backend/src/compartilhado/treinos.js';
import { abrirModal } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { dataLonga } from '../../lib/datas.js';
import { btn, busca, card, cardSub, cardTitulo, cx, iconeBtn, linkSeta, seletor } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { MapaMuscular, LegendaMapa, MiniaturaMusculo } from '../../componentes/MapaMuscular.jsx';
import {
  DiasDaFicha, GraficoLinha, Numero, SubAbas, comecarTreino, ddmm, fmtCarga, fmtDuracao, fmtNumero, rotuloPequeno,
} from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Biblioteca: exercícios (prontos e os seus), fichas e as outras
 *  modalidades. O detalhe de um exercício é
 *  #/treinos/biblioteca/exercicio/<id>.
 * ------------------------------------------------------------------ */

const SUBS = [['exercicios', 'Exercícios'], ['fichas', 'Fichas'], ['modalidades', 'Outras modalidades']];
const LIMITE_PROPRIOS = 100;
const LIMITE_FICHAS = 30;
const POR_PAGINA = 50;

export function Biblioteca({ sub, id }) {
  if (sub === 'exercicio' && id) return <DetalheExercicio id={decodeURIComponent(id)} />;
  const ativa = SUBS.some(([s]) => s === sub) ? sub : 'exercicios';
  return <>
    <SubAbas base="treinos/biblioteca" abas={SUBS} ativa={ativa} rotulo="Biblioteca" />
    {ativa === 'fichas' ? <Fichas /> : ativa === 'modalidades' ? <Modalidades /> : <Exercicios />}
  </>;
}

/* ---------- Exercícios ---------- */

const ESCOPOS = [['todos', 'Todos'], ['recentes', 'Recentes'], ['meus', 'Meus'], ['favoritos', 'Favoritos']];
const ORDENS = [['nome', 'A a Z'], ['feitos', 'Mais feitos'], ['grupo', 'Por músculo']];

function Exercicios() {
  const { exercicios: proprios, sessoes, preferencias } = useLoja(treinos);
  const [texto, setTexto] = useState('');
  const [musculo, setMusculo] = useState('');
  const [equipamento, setEquipamento] = useState('');
  const [nivel, setNivel] = useState('');
  const [categoria, setCategoria] = useState('');
  const [ordem, setOrdem] = useState('nome');
  const [escopo, setEscopo] = useState('todos');
  const [verMapa, setVerMapa] = useState(false);
  const [pagina, setPagina] = useState(1);

  const historico = exerciciosComHistorico(sessoes);
  const vezes = new Map(historico.map(e => [e.id, e.vezes]));
  const recentes = new Set(historico.slice(0, 30).map(e => e.id));
  const favoritos = new Set(preferencias.favoritos ?? []);
  const todos = biblioteca(proprios);
  const doEscopo = {
    todos,
    recentes: todos.filter(e => recentes.has(e.id)),
    meus: todos.filter(e => !e.pronto),
    favoritos: todos.filter(e => favoritos.has(e.id)),
  };

  let lista = filtrarExercicios(doEscopo[escopo], { texto, musculo, equipamento, nivel, categoria });
  if (ordem === 'nome') lista = [...lista].sort((a, b) => semAcento(a.nome).localeCompare(semAcento(b.nome)));
  if (ordem === 'feitos') lista = [...lista].sort((a, b) => (vezes.get(b.id) ?? 0) - (vezes.get(a.id) ?? 0));
  if (ordem === 'grupo') lista = [...lista].sort((a, b) => (GRUPOS[a.grupo] ?? '').localeCompare(GRUPOS[b.grupo] ?? '') || a.nome.localeCompare(b.nome));
  const filtrando = texto || musculo || equipamento || nivel || categoria;
  const mudar = setter => valor => { setter(valor); setPagina(1); };
  const limpar = () => { setTexto(''); setMusculo(''); setEquipamento(''); setNivel(''); setCategoria(''); setPagina(1); };
  const meus = proprios.length;

  return <>
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-texto-3 [&_svg]:size-4"><Icone nome="busca" /></span>
        <input className={busca} type="search" placeholder="Buscar por nome ou músculo" value={texto} onChange={e => mudar(setTexto)(e.target.value)} />
      </label>
      <select className={seletor('sm')} value={musculo} onChange={e => mudar(setMusculo)(e.target.value)} aria-label="Músculo">
        <option value="">Todos os músculos</option>
        {Object.entries(GRUPOS).filter(([g]) => g !== 'corpo-todo').map(([g, n]) => <option key={g} value={g}>{n}</option>)}
      </select>
      <select className={seletor('sm')} value={equipamento} onChange={e => mudar(setEquipamento)(e.target.value)} aria-label="Equipamento">
        <option value="">Todo equipamento</option>
        {Object.entries(EQUIPAMENTOS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
      <select className={seletor('sm')} value={nivel} onChange={e => mudar(setNivel)(e.target.value)} aria-label="Nível">
        <option value="">Todo nível</option>
        {Object.entries(NIVEIS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
      <select className={seletor('sm')} value={categoria} onChange={e => mudar(setCategoria)(e.target.value)} aria-label="Categoria">
        <option value="">Toda categoria</option>
        {Object.entries(CATEGORIAS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
      <select className={seletor('sm')} value={ordem} onChange={e => setOrdem(e.target.value)} aria-label="Ordenar">
        {ORDENS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
      <button type="button" className={btn(verMapa ? 'marca' : 'secundario', { tamanho: 'sm' })} aria-pressed={verMapa} onClick={() => setVerMapa(v => !v)}>
        Escolher no corpo
      </button>
      {filtrando && <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={limpar}>Limpar filtros</button>}
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-1 rounded-xl bg-superficie-2 p-1" role="group" aria-label="Quais exercícios">
        {ESCOPOS.map(([v, t]) => (
          <button key={v} type="button" aria-pressed={escopo === v} onClick={() => { setEscopo(v); setPagina(1); }}
                  className={cx('cursor-pointer rounded-lg px-3 py-1.5 text-sm font-semibold', escopo === v ? 'bg-superficie text-texto shadow-[0_1px_3px_rgb(13_30_61/0.1)]' : 'text-texto-2 hover:text-texto')}>
            {t} <span className="font-mono text-2xs text-texto-3">{doEscopo[v].length}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-texto-3">{meus} de {LIMITE_PROPRIOS} exercícios seus</span>
        <button type="button" className={btn('primario', { tamanho: 'sm' })} disabled={meus >= LIMITE_PROPRIOS} onClick={() => abrirModal('exercicio')}>
          <Icone nome="mais" />Exercício próprio
        </button>
      </div>
    </div>

    <div className={cx('grid gap-4', verMapa && 'lg:grid-cols-[15rem_minmax(0,1fr)]')}>
      {verMapa && (
        <section className={cx(card(), 'h-fit lg:sticky lg:top-4')}>
          <p className="text-sm text-texto-2">Toque num músculo para ver os exercícios dele (como principal ou auxiliar).</p>
          <MapaMuscular marcados={musculo ? [musculo] : []} aoTocar={m => mudar(setMusculo)(musculo === m ? '' : m)} />
          <p className="text-center text-sm font-semibold">{musculo ? GRUPOS[musculo] : 'Nenhum músculo escolhido'}</p>
        </section>
      )}
      <div className="flex flex-col gap-2">
        <p className="text-xs text-texto-3">{lista.length} {lista.length === 1 ? 'exercício' : 'exercícios'}</p>
        {!lista.length && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-borda-forte px-4 py-10 text-center">
            <strong className="text-md">{escopo === 'favoritos' && !filtrando ? 'Nenhum favorito ainda' : escopo === 'meus' && !filtrando ? 'Nenhum exercício seu ainda' : 'Nada encontrado'}</strong>
            <p className="max-w-[46ch] text-sm text-texto-2">
              {escopo === 'favoritos' && !filtrando ? 'Toque na estrela de um exercício para achar rápido aqui.' : 'Não achou? Crie o seu: nome, músculo, equipamento e como medir.'}
            </p>
          </div>
        )}
        <ul className="grid gap-2 xl:grid-cols-2">
          {lista.slice(0, pagina * POR_PAGINA).map(e => (
            <LinhaExercicio key={e.id} exercicio={e} vezes={vezes.get(e.id)} favorito={favoritos.has(e.id)} />
          ))}
        </ul>
        {lista.length > pagina * POR_PAGINA && (
          <button type="button" className={cx(btn('secundario'), 'self-center')} onClick={() => setPagina(p => p + 1)}>
            Mostrar mais ({lista.length - pagina * POR_PAGINA})
          </button>
        )}
      </div>
    </div>
  </>;
}

function LinhaExercicio({ exercicio: e, vezes, favorito }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-borda bg-superficie px-3 py-2.5 transition-colors duration-150 hover:border-marca-600/40">
      <MiniaturaMusculo grupo={e.grupo} auxiliares={e.auxiliares} />
      <a href={`#/treinos/biblioteca/exercicio/${encodeURIComponent(e.id)}`} className="min-w-0 flex-1 text-texto no-underline">
        <b className="block truncate text-sm">{e.nome}</b>
        <span className="block truncate text-xs text-texto-2">
          {GRUPOS[e.grupo]} · {EQUIPAMENTOS[e.equipamento] ?? 'Outro'}{e.nivel ? ` · ${NIVEIS[e.nivel]}` : ''}{vezes ? ` · ${vezes}× feito` : ''}
        </span>
      </a>
      {!e.pronto && <span className="rounded-full bg-marca-50 px-2 py-0.5 text-2xs font-bold text-marca-700">Seu</span>}
      <BotaoFavorito id={e.id} ativo={favorito} />
    </li>
  );
}

function BotaoFavorito({ id, ativo, grande = false }) {
  const [ocupado, setOcupado] = useState(false);
  async function alternar() {
    setOcupado(true);
    try {
      await alternarFavorito(id);
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    }
    setOcupado(false);
  }
  return (
    <button type="button" className={cx(iconeBtn('padrao', { tamanho: grande ? 'md' : 'sm' }), ativo && 'text-amarelo-600')} disabled={ocupado} onClick={alternar}
            aria-pressed={ativo} aria-label={ativo ? 'Tirar dos favoritos' : 'Marcar como favorito'} title={ativo ? 'Favorito' : 'Favoritar'}>
      <Icone nome={ativo ? 'estrela-cheia' : 'estrela'} />
    </button>
  );
}

/* ---------- Detalhe de um exercício ---------- */

const METRICAS_DETALHE = {
  carga_reps: [['carga', 'Maior carga', fmtCarga], ['umRm', '1RM estimado', fmtCarga], ['volume', 'Volume', v => `${fmtNumero(v)} kg`]],
  reps: [['repsTotal', 'Repetições na sessão', v => `${v} reps`], ['reps', 'Melhor série', v => `${v} reps`]],
  tempo: [['tempo', 'Melhor tempo', v => `${v} s`]],
  distancia: [['distancia', 'Maior distância', v => `${fmtNumero(v)} m`]],
};

function DetalheExercicio({ id }) {
  const { exercicios: proprios, sessoes, preferencias, fichas } = useLoja(treinos);
  const e = acharExercicio(id, proprios);
  const medicao = e?.medicao ?? 'carga_reps';
  const metricas = METRICAS_DETALHE[medicao];
  const [metrica, setMetrica] = useState(metricas[0][0]);
  if (!e) {
    return <>
      <a className={cx(linkSeta, 'w-fit')} href="#/treinos/biblioteca"><Icone nome="chev-esq" className="size-4" />Biblioteca</a>
      <p className="py-6 text-md text-texto-2">Esse exercício não existe mais.</p>
    </>;
  }

  const hist = historicoDoExercicio(sessoes, id);
  const [, rotuloMetrica, fmt] = metricas.find(([m]) => m === metrica) ?? metricas[0];
  const pontos = hist.filter(h => h[metrica]).map(h => ({ rotulo: ddmm(h.data), valor: h[metrica], dica: dataLonga(h.data) }));
  const melhor = campo => hist.reduce((m, h) => ((h[campo] ?? 0) > (m?.[campo] ?? 0) ? h : m), null);
  const recordesDoExercicio = metricas.map(([campo, rotulo, f]) => ({ campo, rotulo, linha: melhor(campo), f })).filter(r => r.linha);
  const nasFichas = fichas.filter(f => f.itens.some(i => i.exercicio === id));

  return <>
    <a className={cx(linkSeta, 'w-fit')} href="#/treinos/biblioteca"><Icone nome="chev-esq" className="size-4" />Biblioteca</a>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-titulo text-[30px] font-normal leading-tight sm:text-[34px]">{e.nome}</h2>
        <p className="mt-1 text-sm text-texto-2">
          {GRUPOS[e.grupo]} · {EQUIPAMENTOS[e.equipamento] ?? 'Outro'}{e.nivel ? ` · ${NIVEIS[e.nivel]}` : ''}{e.categoria ? ` · ${CATEGORIAS[e.categoria]}` : ''} · {MEDICOES[medicao]}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <BotaoFavorito id={e.id} ativo={(preferencias.favoritos ?? []).includes(e.id)} grande />
        {!e.pronto && <button type="button" className={btn('secundario')} onClick={() => abrirModal('exercicio', { exercicio: proprios.find(x => x.id === e.id) })}><Icone nome="editar" />Editar</button>}
        <button type="button" className={btn('secundario')} onClick={() => abrirModal('escolher-ficha', { exercicio: e })}><Icone nome="mais" />Adicionar a uma ficha</button>
        <button type="button" className={btn('primario')} onClick={() => comecarTreino({ itens: [{ exercicio: e.id, nome: e.nome, grupo: e.grupo, series: 3, reps: medicao === 'tempo' ? '30' : '10' }], nome: e.nome })}>
          <Icone nome="haltere" />Treinar agora
        </button>
      </div>
    </div>

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section className={card()}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className={cardTitulo}>Meu histórico</h3>
            <p className={cardSub}>{hist.length ? `${hist.length} ${hist.length === 1 ? 'sessão' : 'sessões'} com este exercício` : 'Você ainda não fez este exercício.'}</p>
          </div>
          {metricas.length > 1 && hist.length > 0 && (
            <select className={seletor('sm')} value={metrica} onChange={ev => setMetrica(ev.target.value)} aria-label="O que mostrar">
              {metricas.map(([m, t]) => <option key={m} value={m}>{t}</option>)}
            </select>
          )}
        </div>
        {hist.length ? <>
          <GraficoLinha pontos={pontos} formatar={fmt} vazio={`Sem ${rotuloMetrica.toLowerCase()} registrado ainda.`} />
          <ol className="flex flex-col divide-y divide-borda text-sm">
            {[...hist].reverse().slice(0, 6).map(h => (
              <li key={h.sessao} className="flex items-center justify-between gap-3 py-2">
                <a className="text-texto no-underline hover:underline" href={`#/treinos/historico/sessao/${h.sessao}`}>{dataLonga(h.data)}</a>
                <span className="font-mono text-xs tabular-nums text-texto-2">
                  {h.series}× · {medicao === 'tempo' ? `${h.tempo} s` : medicao === 'distancia' ? `${fmtNumero(h.distancia)} m` : medicao === 'reps' ? `${h.reps} reps` : `${fmtCarga(h.carga)} × ${h.reps}`}
                </span>
              </li>
            ))}
          </ol>
          {hist.length > 1 && <a className={cx(linkSeta, 'w-fit')} href={`#/treinos/historico/exercicios/${encodeURIComponent(e.id)}`}>Ver tudo deste exercício<Icone nome="seta-dir" className="size-4" /></a>}
        </> : <p className="text-sm text-texto-2">Quando você fizer, a evolução de carga, repetições e o 1RM estimado aparecem aqui.</p>}
      </section>

      <section className={card()}>
        <h3 className={cardTitulo}>Músculos</h3>
        <MapaMuscular principal={[e.grupo]} auxiliar={e.auxiliares ?? []} />
        <LegendaMapa />
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="rounded-full bg-laranja-100 px-2.5 py-1 font-semibold text-laranja-700">{GRUPOS[e.grupo]}</span>
          {(e.auxiliares ?? []).map(a => <span key={a} className="rounded-full bg-superficie-2 px-2.5 py-1 text-texto-2">{GRUPOS[a]}</span>)}
        </div>
      </section>
    </div>

    <div className="grid gap-4 md:grid-cols-2">
      <section className={card()}>
        <h3 className={cardTitulo}>Meus recordes</h3>
        {recordesDoExercicio.length ? (
          <div className="grid grid-cols-2 gap-3">
            {recordesDoExercicio.map(r => (
              <div key={r.campo} className="flex flex-col gap-0.5">
                <span className={rotuloPequeno}>{r.rotulo}</span>
                <Numero valor={r.f(r.linha[r.campo])} rotulo={<a className="text-texto-2" href={`#/treinos/historico/sessao/${r.linha.sessao}`}>{dataLonga(r.linha.data)}</a>} />
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-texto-2">Nenhum recorde ainda. O primeiro treino já conta como marca a bater.</p>}
      </section>
      <section className={card()}>
        <h3 className={cardTitulo}>Como fazer</h3>
        <p className="text-sm leading-relaxed text-texto-2">{e.dica || (e.pronto ? 'Movimento controlado, sem pressa na volta. Se doer (dor, não cansaço), pare.' : 'Exercício seu: as instruções ficam com você.')}</p>
        {nasFichas.length > 0 && <p className="text-xs text-texto-3">Está nas fichas: {nasFichas.map(f => f.nome).join(', ')}.</p>}
      </section>
    </div>
  </>;
}

/* ---------- Fichas ---------- */

function Fichas() {
  const { fichas } = useLoja(treinos);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-texto-2">{fichas.length ? 'Ficha é o seu treino pronto. Toque em "Começar" para treinar com o cronômetro.' : 'Ficha é o seu treino pronto: os exercícios, as séries e os dias da semana.'}</p>
      <div className="flex items-center gap-3">
        <span className="text-xs text-texto-3">{fichas.length} de {LIMITE_FICHAS} fichas</span>
        <button type="button" className={btn('primario')} disabled={fichas.length >= LIMITE_FICHAS} onClick={() => abrirModal('ficha')}><Icone nome="mais" />Nova ficha</button>
      </div>
    </div>

    {!fichas.length && (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-borda-forte px-4 py-10 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-marca-100 text-marca-700 [&_svg]:size-6"><Icone nome="haltere" /></span>
        <strong className="text-md">Nenhuma ficha ainda</strong>
        <p className="max-w-[48ch] text-sm text-texto-2">Exemplo: "Treino A (peito e tríceps)" às segundas e quintas. Ou gere um treino em Treinar e salve como ficha.</p>
      </div>
    )}

    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {fichas.map(f => {
        const series = f.itens.reduce((t, i) => t + i.series, 0);
        return (
          <section key={f.id} className={card()}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className={cardTitulo}>
                  {f.nome}
                  {f._pendente && <span className="ml-2 rounded-full bg-amarelo-100 px-2 py-0.5 text-2xs font-bold text-amarelo-700">Aguardando envio</span>}
                </h2>
                <p className={cardSub}>{f.itens.length} exercícios · {series} séries · cerca de {fmtDuracao(estimarMinutos(f.itens))}</p>
                <div className="mt-1.5"><DiasDaFicha dias={f.dias} /></div>
              </div>
              {!f._pendente && <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('ficha', { ficha: f })}><Icone nome="editar" />Editar</button>}
            </div>
            <ol className="flex flex-col divide-y divide-borda text-sm">
              {f.itens.map((item, i) => (
                // eslint-disable-next-line react/no-array-index-key -- o mesmo exercício pode aparecer duas vezes
                <li key={i} className="flex items-center justify-between gap-3 py-2">
                  <a className="min-w-0 truncate text-texto no-underline hover:underline" href={`#/treinos/biblioteca/exercicio/${encodeURIComponent(item.exercicio)}`}>{item.nome}</a>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-texto-2">{item.series}×{item.reps ?? '10'}{item.carga ? ` · ${fmtCarga(item.carga)}` : ''}</span>
                </li>
              ))}
            </ol>
            <button type="button" className={cx(btn('marca', { bloco: true }), 'mt-auto')} onClick={() => comecarTreino({ ficha: f })} disabled={!f.itens.length}>
              <Icone nome="haltere" />Começar
            </button>
          </section>
        );
      })}
    </div>
  </>;
}

/* ---------- Outras modalidades ---------- */

const ICONE_TIPO = { corrida: 'cronometro', caminhada: 'cronometro', bicicleta: 'cronometro', natacao: 'saude', funcional: 'alvo', esporte: 'trofeu', outro: 'haltere' };

function Modalidades() {
  const { sessoes } = useLoja(treinos);
  const contagem = sessoes.reduce((m, s) => ({ ...m, [s.tipo]: (m[s.tipo] ?? 0) + 1 }), {});
  return <>
    <p className="text-sm text-texto-2">Além da musculação: registre à mão (tempo, distância, esforço) ou grave com GPS no celular.</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {Object.entries(TIPOS_TREINO).filter(([t]) => t !== 'forca').map(([tipo, nome]) => (
        <section key={tipo} className={card()}>
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-azul-100 text-azul-700 [&_svg]:size-5"><Icone nome={ICONE_TIPO[tipo] ?? 'cronometro'} /></span>
            <div className="min-w-0">
              <h2 className="text-md font-bold">{nome}</h2>
              <p className="text-xs text-texto-2">{contagem[tipo] ? `${contagem[tipo]}× registrado` : 'Nenhum registro ainda'}</p>
            </div>
          </div>
          {Object.keys(MODALIDADES[tipo] ?? {}).length > 0 && <p className="text-xs text-texto-3">{Object.values(MODALIDADES[tipo]).join(' · ')}</p>}
          <div className="mt-auto flex flex-wrap gap-2">
            {TIPOS_COM_GPS.includes(tipo) && <a className={btn('primario', { tamanho: 'sm' })} href={`#/treinos/treinar/gps/${tipo}`}>Gravar com GPS</a>}
            <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('atividade', { tipo })}>Registrar à mão</button>
          </div>
        </section>
      ))}
    </div>
  </>;
}

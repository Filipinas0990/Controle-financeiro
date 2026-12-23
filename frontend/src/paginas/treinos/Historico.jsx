import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import {
  treinos, apagarTreino, resumoDaSessao, serieValida, volumeDaSessao, musculosDaSessao, exerciciosComHistorico,
  historicoDoExercicio, recordes, TIPOS_TREINO, TIPOS_SERIE,
} from '../../lib/treinos.js';
import { acharExercicio, medicaoDe, GRUPOS } from '../../lib/exercicios.js';
import { fmtRitmo, gpxDe } from '../../lib/gps.js';
import { MODALIDADES } from '../../../../backend/src/compartilhado/treinos.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { dataLonga, nomeMes, chaveDe, deIso, anoDe, hojeIso } from '../../lib/datas.js';
import { btn, card, cardSub, cardTitulo, cx, linkSeta, seletor } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { MapaMuscular, LegendaMapa } from '../../componentes/MapaMuscular.jsx';
import {
  GraficoLinha, Numero, Percurso, SubAbas, baixarArquivo, comecarTreino, ddmm, fmtCarga, fmtDuracao, fmtKm, fmtNumero, rotuloPequeno,
} from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Histórico
 *
 *  Sessões (por mês, com filtro e CSV), o detalhe de uma sessão
 *  (#/treinos/historico/sessao/<id>), a evolução por exercício
 *  (#/treinos/historico/exercicios[/<id>]) e os recordes.
 * ------------------------------------------------------------------ */

const SUBS = [['sessoes', 'Sessões'], ['exercicios', 'Por exercício'], ['recordes', 'Recordes']];

export function Historico({ sub, id }) {
  if (sub === 'sessao' && id) return <DetalheSessao id={id} />;
  const ativa = SUBS.some(([s]) => s === sub) ? sub : 'sessoes';
  return <>
    <SubAbas base="treinos/historico" abas={SUBS} ativa={ativa} rotulo="Histórico" />
    {ativa === 'exercicios' ? <PorExercicio id={id && decodeURIComponent(id)} /> : ativa === 'recordes' ? <Recordes /> : <Sessoes />}
  </>;
}

export const iconeDoTipo = tipo => (tipo === 'forca' ? 'haltere' : tipo === 'natacao' ? 'saude' : tipo === 'funcional' ? 'alvo' : tipo === 'esporte' ? 'trofeu' : 'cronometro');
export const tomDoTipo = tipo => (tipo === 'forca' ? 'bg-laranja-100 text-laranja-700' : 'bg-azul-100 text-azul-700');
const nomeModalidade = s => (s.modalidade && MODALIDADES[s.tipo]?.[s.modalidade]) || TIPOS_TREINO[s.tipo];

/* ---------- Sessões ---------- */

function Sessoes() {
  const { sessoes } = useLoja(treinos);
  const [tipo, setTipo] = useState('');
  const [quantos, setQuantos] = useState(60);
  const lista = tipo ? sessoes.filter(s => s.tipo === tipo) : sessoes;
  const tipos = [...new Set(sessoes.map(s => s.tipo))];

  const meses = [];
  for (const s of lista.slice(0, quantos)) {
    const chave = chaveDe(deIso(s.data));
    if (meses.at(-1)?.chave !== chave) meses.push({ chave, sessoes: [] });
    meses.at(-1).sessoes.push(s);
  }

  return <>
    <div className="flex flex-wrap items-center gap-2">
      <select className={seletor('sm')} value={tipo} onChange={e => setTipo(e.target.value)} aria-label="Modalidade">
        <option value="">Todas as modalidades</option>
        {tipos.map(t => <option key={t} value={t}>{TIPOS_TREINO[t]}</option>)}
      </select>
      <span className="text-sm text-texto-2">{lista.length ? `${lista.length} ${lista.length === 1 ? 'treino' : 'treinos'}` : 'Nenhum treino registrado ainda.'}</span>
      <div className="ml-auto flex gap-2">
        <button type="button" className={btn('secundario', { tamanho: 'sm' })} disabled={!sessoes.length} onClick={() => exportarCsv(sessoes)}><Icone nome="download" />Exportar CSV</button>
        <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('atividade')}><Icone nome="mais" />Registrar atividade</button>
      </div>
    </div>

    {!sessoes.length && (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-borda-forte px-4 py-10 text-center">
        <strong className="text-md">O histórico começa no primeiro treino</strong>
        <p className="max-w-[46ch] text-sm text-texto-2">Treinou sem o app? Registre à mão: dá para escolher a data.</p>
      </div>
    )}

    {meses.map(m => (
      <section key={m.chave} className={card('lista')}>
        <h2 className="flex justify-between border-b border-borda px-5 py-3 text-sm font-bold">
          <span>{nomeMes(m.chave)} de {anoDe(m.chave)}</span>
          <span className="font-normal text-texto-3">{m.sessoes.length} {m.sessoes.length === 1 ? 'treino' : 'treinos'} · {fmtDuracao(m.sessoes.reduce((t, s) => t + s.duracao_min, 0))}</span>
        </h2>
        <ul className="flex flex-col divide-y divide-borda">
          {m.sessoes.map(s => (
            <li key={s.id}>
              <a href={`#/treinos/historico/sessao/${s.id}`} className="flex items-center gap-3 px-5 py-3 text-texto no-underline transition-colors duration-150 hover:bg-superficie-2/60">
                <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-4.5', tomDoTipo(s.tipo))}><Icone nome={iconeDoTipo(s.tipo)} /></span>
                <span className="min-w-0 flex-1">
                  <b className="flex items-center gap-2 truncate text-sm">
                    <span className="truncate">{s.nome}</span>
                    {s._pendente && <span className="shrink-0 rounded-full bg-amarelo-100 px-2 py-0.5 text-2xs font-bold text-amarelo-700">Aguardando envio</span>}
                  </b>
                  <span className="block truncate text-xs text-texto-2">{dataLonga(s.data)} · {fmtDuracao(s.duracao_min)} · {resumoDaSessao(s)}</span>
                </span>
                {s.tipo === 'forca' && volumeDaSessao(s) > 0 && <span className="hidden font-mono text-xs text-texto-3 sm:inline">{fmtNumero(volumeDaSessao(s))} kg</span>}
                <Icone nome="chev-dir" className="size-4 text-texto-3" />
              </a>
            </li>
          ))}
        </ul>
      </section>
    ))}
    {lista.length > quantos && <button type="button" className={cx(btn('secundario'), 'self-center')} onClick={() => setQuantos(q => q + 60)}>Mostrar mais antigos</button>}
  </>;
}

const campoCsv = v => {
  const t = v == null ? '' : String(v);
  return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const decimal = v => (v == null || v === '' ? '' : String(v).replace('.', ','));

/** Uma linha por série (ou por sessão, se não tiver séries), separada por ponto e vírgula (abre certo no Excel em português). */
export function exportarCsv(sessoes) {
  const linhas = [['data', 'treino', 'tipo', 'modalidade', 'duracao_min', 'distancia_km', 'esforco', 'exercicio', 'tipo_serie', 'carga_kg', 'reps', 'tempo_s', 'distancia_m', 'notas']];
  for (const s of [...sessoes].reverse()) {
    const base = [s.data, s.nome, TIPOS_TREINO[s.tipo], s.modalidade ?? '', s.duracao_min, decimal(s.distancia_km), s.esforco ?? ''];
    const series = (s.series ?? []).filter(x => x.feita !== false);
    if (!series.length) linhas.push([...base, '', '', '', '', '', '', s.notas ?? '']);
    for (const x of series) linhas.push([...base, x.nome, TIPOS_SERIE[x.tipo ?? 'normal'], decimal(x.carga), x.reps ?? '', x.tempo_s ?? '', decimal(x.distancia_m), '']);
  }
  baixarArquivo(`treinos-${hojeIso()}.csv`, `\uFEFF${linhas.map(l => l.map(campoCsv).join(';')).join('\n')}\n`, 'text/csv');
}

/* ---------- Detalhe de uma sessão ---------- */

const SELO_SERIE = { aquecimento: ['A', 'bg-amarelo-100 text-amarelo-700'], drop: ['D', 'bg-violeta-100 text-violeta-700'], falha: ['F', 'bg-vermelho-100 text-vermelho-600'] };

export function SeloSerie({ tipo, indice }) {
  const [letra, classe] = SELO_SERIE[tipo] ?? [String(indice + 1), 'bg-superficie-2 text-texto-2'];
  return <span className={cx('grid size-6 shrink-0 place-items-center rounded-md font-mono text-2xs font-bold', classe)} title={TIPOS_SERIE[tipo ?? 'normal']}>{letra}</span>;
}

export const textoSerie = (x, medicao) => {
  if (medicao === 'tempo' || (x.tempo_s && !x.reps)) return `${x.tempo_s ?? 0} s`;
  if (medicao === 'distancia' || (x.distancia_m && !x.reps)) return `${fmtNumero(x.distancia_m ?? 0)} m`;
  return `${x.carga ? fmtCarga(x.carga) : 'corpo'} × ${x.reps ?? 0}`;
};

function DetalheSessao({ id }) {
  const { sessoes, exercicios: proprios } = useLoja(treinos);
  const [apagando, setApagando] = useState(false);
  const s = sessoes.find(x => x.id === id);
  const voltar = <a className={cx(linkSeta, 'w-fit')} href="#/treinos/historico"><Icone nome="chev-esq" className="size-4" />Histórico</a>;
  if (!s) return <>{voltar}<p className="py-6 text-md text-texto-2">Esse treino não está mais no histórico.</p></>;

  const series = (s.series ?? []).filter(x => x.feita !== false);
  const porExercicio = [];
  for (const serie of series) {
    if (porExercicio.at(-1)?.exercicio !== serie.exercicio) porExercicio.push({ exercicio: serie.exercicio, nome: serie.nome, series: [] });
    porExercicio.at(-1).series.push(serie);
  }
  const validas = series.filter(serieValida);
  const volume = volumeDaSessao(s);
  const { principal, auxiliar } = musculosDaSessao(s, proprios);
  const linha = s.percurso?.linha;
  const ritmo = s.distancia_km && ['corrida', 'caminhada'].includes(s.tipo) ? fmtRitmo(s.duracao_min * 60, s.distancia_km * 1000) : null;
  const velocidade = s.distancia_km && s.tipo === 'bicicleta' ? `${fmtNumero(s.distancia_km / (s.duracao_min / 60))} km/h` : null;

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar "${s.nome}" de ${dataLonga(s.data)}?`, mensagem: 'Some do histórico, da evolução, dos recordes e das conquistas.', botao: 'Apagar' });
    if (!ok) return;
    setApagando(true);
    try {
      await apagarTreino(s.id);
      toast('Treino apagado.');
      location.hash = '#/treinos/historico';
    } catch (falha) {
      setApagando(false);
      toast(traduzirErro(falha), 'erro');
    }
  }

  function salvarComoFicha() {
    const itens = porExercicio.map(e => {
      const boas = e.series.filter(serieValida);
      const ultima = boas.at(-1) ?? e.series.at(-1);
      return { exercicio: e.exercicio, nome: e.nome, grupo: ultima.grupo, series: Math.max(1, boas.length), reps: String(ultima.reps ?? ultima.tempo_s ?? 10), carga: ultima.carga ?? null };
    });
    abrirModal('ficha', { modelo: { nome: s.nome.slice(0, 60), itens } });
  }

  const metricas = [
    ['Duração', fmtDuracao(s.duracao_min)],
    s.tipo === 'forca' && ['Séries', String(validas.length)],
    s.tipo === 'forca' && volume > 0 && ['Volume', `${fmtNumero(volume)} kg`],
    s.distancia_km && ['Distância', fmtKm(s.distancia_km)],
    ritmo && ritmo !== '—' && ['Ritmo', `${ritmo} /km`],
    velocidade && ['Velocidade média', velocidade],
    s.piscina_m && ['Piscina', `${s.piscina_m} m`],
    s.esforco && ['Esforço', `${s.esforco} de 10`],
  ].filter(Boolean);

  return <>
    {voltar}
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className={cx('grid size-12 shrink-0 place-items-center rounded-2xl [&_svg]:size-6', tomDoTipo(s.tipo))}><Icone nome={iconeDoTipo(s.tipo)} /></span>
        <div className="min-w-0">
          <h2 className="font-titulo text-[30px] font-normal leading-tight sm:text-[34px]">{s.nome}</h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-texto-2">
            <span>{dataLonga(s.data)} · {nomeModalidade(s)}</span>
            {s._pendente && <span className="rounded-full bg-amarelo-100 px-2 py-0.5 text-2xs font-bold text-amarelo-700">Salvo offline · aguardando envio</span>}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {s.tipo === 'forca' && porExercicio.length > 0 && <>
          <button type="button" className={btn('primario')} onClick={() => comecarTreino({ repetir: s })}><Icone nome="repetir" />Repetir</button>
          <button type="button" className={btn('secundario')} onClick={salvarComoFicha}>Salvar como ficha</button>
        </>}
        {!s._pendente && <button type="button" className={btn('secundario')} onClick={() => abrirModal('editar-sessao', { sessaoId: s.id })}><Icone nome="editar" />Editar</button>}
        {linha && <button type="button" className={btn('secundario')} onClick={() => baixarArquivo(`${s.data}-${s.tipo}.gpx`, gpxDe(s.nome, linha), 'application/gpx+xml')}><Icone nome="download" />GPX</button>}
        <button type="button" className={cx(btn('fantasma'), 'text-vermelho-600')} disabled={apagando} onClick={apagar}><Icone nome="lixeira" />Apagar</button>
      </div>
    </div>

    <section className={cx(card(), 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6')}>
      {metricas.map(([r, v]) => <Numero key={r} valor={v} rotulo={r} />)}
    </section>

    <div className={cx('grid gap-4', (s.tipo === 'forca' && principal.size) || linha ? 'lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]' : '')}>
      {porExercicio.length > 0 && (
        <section className={card()}>
          <h3 className={cardTitulo}>Exercícios</h3>
          <ol className="flex flex-col gap-4">
            {porExercicio.map((e, i) => {
              const medicao = medicaoDe(e.exercicio, proprios);
              const grupo = acharExercicio(e.exercicio, proprios)?.grupo;
              let normais = 0;
              return (
                // eslint-disable-next-line react/no-array-index-key -- o mesmo exercício pode aparecer em dois blocos
                <li key={i} className="flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <a className="truncate text-sm font-bold text-texto no-underline hover:underline" href={`#/treinos/biblioteca/exercicio/${encodeURIComponent(e.exercicio)}`}>{e.nome}</a>
                    {grupo && <span className="shrink-0 text-xs text-texto-3">{GRUPOS[grupo]}</span>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {e.series.map((x, j) => {
                      const indice = SELO_SERIE[x.tipo] ? 0 : normais++;
                      return (
                        // eslint-disable-next-line react/no-array-index-key -- a posição é a série
                        <span key={j} className="inline-flex items-center gap-1.5 rounded-lg border border-borda py-1 pr-2.5 pl-1 font-mono text-xs tabular-nums">
                          <SeloSerie tipo={x.tipo} indice={indice} />{textoSerie(x, medicao)}
                        </span>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {s.tipo === 'forca' && principal.size > 0 && (
        <section className={card()}>
          <h3 className={cardTitulo}>Músculos trabalhados</h3>
          <MapaMuscular principal={[...principal]} auxiliar={[...auxiliar]} />
          <LegendaMapa />
        </section>
      )}
      {linha && (
        <section className={cx(card(), porExercicio.length ? '' : 'lg:col-span-2')}>
          <h3 className={cardTitulo}>Percurso</h3>
          <Percurso linha={linha} altura={260} />
          {s.percurso.trechos_sem_sinal > 0 && <p className="text-xs text-texto-3">{s.percurso.trechos_sem_sinal} {s.percurso.trechos_sem_sinal === 1 ? 'trecho' : 'trechos'} sem sinal (pausa ou tela desligada): a distância deles não entrou.</p>}
          <p className="text-xs text-texto-3">O traço é desenhado aqui mesmo, sem mapa de outro serviço. Para ver num mapa, baixe o GPX.</p>
        </section>
      )}
    </div>

    {s.parciais?.length > 0 && (
      <section className={card()}>
        <h3 className={cardTitulo}>Parciais</h3>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {s.parciais.map((p, i) => (
            // eslint-disable-next-line react/no-array-index-key -- a posição é a parcial
            <li key={i} className="flex justify-between rounded-lg bg-superficie-2 px-3 py-2 text-sm">
              <span><span className="text-texto-3">{i + 1}.</span> {p.metros} m</span>
              <span className="font-mono tabular-nums">{Math.floor(p.segundos / 60)}:{String(p.segundos % 60).padStart(2, '0')}{p.metros ? <span className="text-texto-3"> · {fmtRitmo(p.segundos * 10, p.metros)}/100 m</span> : null}</span>
            </li>
          ))}
        </ol>
      </section>
    )}

    {s.notas && (
      <section className={card()}>
        <h3 className={cardTitulo}>Notas</h3>
        <p className="whitespace-pre-line text-sm text-texto-2">{s.notas}</p>
      </section>
    )}
  </>;
}

/* ---------- Por exercício ---------- */

const METRICAS = [
  ['carga', 'Maior carga', v => fmtCarga(v)],
  ['repsTotal', 'Repetições', v => `${v} reps`],
  ['umRm', '1RM estimado', v => fmtCarga(v)],
  ['volume', 'Volume', v => `${fmtNumero(v)} kg`],
];

function PorExercicio({ id }) {
  const { sessoes } = useLoja(treinos);
  const feitos = exerciciosComHistorico(sessoes);
  const atual = feitos.find(e => e.id === id) ?? feitos[0];
  const [metrica, setMetrica] = useState('carga');
  if (!feitos.length) return <p className="py-6 text-center text-sm text-texto-2">Quando você fizer séries de musculação, a evolução de cada exercício aparece aqui.</p>;

  const hist = historicoDoExercicio(sessoes, atual.id);
  const [, rotulo, fmt] = METRICAS.find(([m]) => m === metrica);
  const pontos = hist.filter(h => h[metrica]).map(h => ({ rotulo: ddmm(h.data), valor: h[metrica], dica: `${dataLonga(h.data)}: ${fmt(h[metrica])}` }));
  const ultimo = hist.at(-1);
  const primeiro = hist[0];

  return <>
    <div className="flex flex-wrap items-center gap-2">
      <select className={seletor()} value={atual.id} onChange={e => { location.hash = `#/treinos/historico/exercicios/${encodeURIComponent(e.target.value)}`; }} aria-label="Exercício">
        {feitos.map(e => <option key={e.id} value={e.id}>{e.nome} ({e.vezes}×)</option>)}
      </select>
      <div className="flex rounded-lg bg-superficie-2 p-0.5" role="group" aria-label="O que mostrar">
        {METRICAS.map(([m, t]) => (
          <button key={m} type="button" aria-pressed={metrica === m} onClick={() => setMetrica(m)}
                  className={cx('cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold', metrica === m ? 'bg-superficie text-texto shadow-[0_1px_3px_rgb(13_30_61/0.1)]' : 'text-texto-2')}>{t}</button>
        ))}
      </div>
      <a className={cx(linkSeta, 'ml-auto')} href={`#/treinos/biblioteca/exercicio/${encodeURIComponent(atual.id)}`}>Ver na biblioteca<Icone nome="seta-dir" className="size-4" /></a>
    </div>
    <section className={card()}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={cardTitulo}>{atual.nome}</h2>
          <p className={cardSub}>{rotulo} por sessão · {hist.length} {hist.length === 1 ? 'sessão' : 'sessões'}</p>
        </div>
        {primeiro && ultimo && primeiro !== ultimo && primeiro[metrica] > 0 && ultimo[metrica] != null && (
          <span className={cx('rounded-full px-2.5 py-1 text-xs font-bold', ultimo[metrica] >= primeiro[metrica] ? 'bg-verde-100 text-verde-700' : 'bg-superficie-2 text-texto-2')}>
            {ultimo[metrica] >= primeiro[metrica] ? '+' : ''}{fmtNumero(((ultimo[metrica] - primeiro[metrica]) / primeiro[metrica]) * 100)}% desde {ddmm(primeiro.data)}
          </span>
        )}
      </div>
      <GraficoLinha pontos={pontos} formatar={fmt} altura={240} vazio={metrica === 'umRm' ? 'O 1RM estimado só aparece com séries de até 15 repetições e carga.' : undefined} />
      {metrica === 'umRm' && <p className="text-xs text-texto-3">1RM estimado: a carga que você levantaria uma vez, calculada pela fórmula de Epley a partir da melhor série. É uma estimativa, não um teste.</p>}
    </section>
    <section className={card('lista')}>
      <table className="w-full text-sm">
        <thead className="border-b border-borda text-left text-2xs uppercase tracking-wider text-texto-3">
          <tr><th className="px-5 py-2.5 font-bold">Data</th><th className="px-2 py-2.5 font-bold">Séries</th><th className="px-2 py-2.5 font-bold">Maior carga</th><th className="hidden px-2 py-2.5 font-bold sm:table-cell">1RM</th><th className="px-5 py-2.5 text-right font-bold">Volume</th></tr>
        </thead>
        <tbody className="divide-y divide-borda font-mono text-xs tabular-nums">
          {[...hist].reverse().map(h => (
            <tr key={h.sessao}>
              <td className="px-5 py-2.5 font-sans"><a className="text-texto no-underline hover:underline" href={`#/treinos/historico/sessao/${h.sessao}`}>{dataLonga(h.data)}</a></td>
              <td className="px-2 py-2.5">{h.series}</td>
              <td className="px-2 py-2.5">{h.carga ? `${fmtCarga(h.carga)} × ${h.reps}` : `${h.reps} reps`}</td>
              <td className="hidden px-2 py-2.5 sm:table-cell">{h.umRm ? fmtCarga(h.umRm) : '—'}</td>
              <td className="px-5 py-2.5 text-right">{h.volume ? `${fmtNumero(h.volume)} kg` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  </>;
}

/* ---------- Recordes ---------- */

function Recordes() {
  const { sessoes } = useLoja(treinos);
  const lista = recordes(sessoes);
  const distancias = sessoes.filter(s => s.distancia_km).reduce((m, s) => {
    const atual = m.get(s.tipo);
    return (!atual || s.distancia_km > atual.distancia_km) ? new Map(m).set(s.tipo, s) : m;
  }, new Map());

  if (!lista.length && !distancias.size) {
    return <p className="py-6 text-center text-sm text-texto-2">Os recordes aparecem conforme você treina: maior carga de cada exercício e maior distância de cada modalidade.</p>;
  }
  return <>
    {distancias.size > 0 && (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[...distancias].map(([tipo, s]) => (
          <a key={tipo} href={`#/treinos/historico/sessao/${s.id}`} className={cx(card(), 'text-texto no-underline hover:border-marca-600/40')}>
            <span className={rotuloPequeno}>Maior distância · {TIPOS_TREINO[tipo]}</span>
            <Numero valor={fmtKm(s.distancia_km)} rotulo={dataLonga(s.data)} />
          </a>
        ))}
      </div>
    )}
    {lista.length > 0 && (
      <section className={card('lista')}>
        <h2 className="border-b border-borda px-5 py-3 text-sm font-bold">Maior carga por exercício</h2>
        <ul className="flex flex-col divide-y divide-borda">
          {lista.map(r => (
            <li key={r.id}>
              <a href={`#/treinos/historico/exercicios/${encodeURIComponent(r.id)}`} className="flex items-center gap-3 px-5 py-3 text-texto no-underline hover:bg-superficie-2/60">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amarelo-100 text-amarelo-700 [&_svg]:size-4.5"><Icone nome="trofeu" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm">{r.nome}</b>
                  <span className="text-xs text-texto-2">{dataLonga(r.data)}{r.anterior ? ` · antes ${fmtCarga(r.anterior)}` : ''}{r.umRm ? ` · 1RM estimado ${fmtCarga(r.umRm)}` : ''}</span>
                </span>
                {r.novo && <span className="rounded-full bg-verde-100 px-2 py-0.5 text-2xs font-bold text-verde-700">Novo</span>}
                <span className="font-mono text-sm font-semibold tabular-nums">{fmtCarga(r.carga)} × {r.reps}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    )}
  </>;
}

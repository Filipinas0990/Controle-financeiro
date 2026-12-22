import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import {
  treinos, totaisDoDia, resumoUltimosDias, sequenciaDeTreino, exerciciosComHistorico, historicoDoExercicio,
  musculosDaSessao, resumoDaSessao, serieValida, checkinDe, TIPOS_TREINO,
} from '../../lib/treinos.js';
import { treinoDeHoje, proximosPlanejados } from '../../lib/plano-treino.js';
import { medicaoDe } from '../../lib/exercicios.js';
import { abrirModal } from '../../lib/modais.js';
import { hojeIso, dataLonga } from '../../lib/datas.js';
import { TIPOS_COM_GPS } from '../../../../backend/src/compartilhado/treinos.js';
import { btn, card, cardSub, cardTitulo, cx, linkSeta, seletor } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { MapaMuscular, LegendaMapa } from '../../componentes/MapaMuscular.jsx';
import {
  Aneis, GraficoLinha, Numero, comecarTreino, ddmm, ddmmaaaa, fmtCarga, fmtDuracao, intervaloCurto, rotuloPequeno,
} from './pecas.jsx';
import { comecarPlanejado, contarAgendaDeHoje, prontidaoDeHoje } from './acoes.js';

/* ------------------------------------------------------------------ *
 *  Aba Hoje: próxima sessão, últimos 7 dias, prontidão, anéis e
 *  sequência, evolução de um exercício e o mapa da última sessão.
 * ------------------------------------------------------------------ */

export function Hoje() {
  const { preferencias } = useLoja(treinos);
  return <>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <ProximaSessao />
      <UltimosDias />
    </div>
    <div className={cx('grid gap-4', preferencias.mostrar_prontidao && 'lg:grid-cols-2')}>
      {preferencias.mostrar_prontidao && <Prontidao />}
      <AneisESequencia />
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <EvolucaoExercicio />
      <MapaDaUltima />
    </div>
  </>;
}

/* ---------- Próxima sessão ---------- */

function ProximaSessao() {
  const { fichas, sessoes, planejados } = useLoja(treinos);
  const hoje = hojeIso();
  const doDia = treinoDeHoje(planejados, sessoes, fichas, hoje);
  const proximos = proximosPlanejados(planejados, hoje);
  const padrao = doDia?.tipo === 'planejado' ? 'plano' : doDia?.tipo === 'ficha' ? `f:${doDia.ficha.id}` : 'livre';
  const [escolha, setEscolha] = useState(padrao);
  const [outraData, setOutraData] = useState(false);
  const [data, setData] = useState(hoje);
  const prontidao = prontidaoDeHoje();

  const valida = escolha === 'plano' ? doDia?.tipo === 'planejado' : escolha === 'livre' || fichas.some(f => `f:${f.id}` === escolha);
  const atual = valida ? escolha : padrao;
  const ficha = atual.startsWith('f:') ? fichas.find(f => `f:${f.id}` === atual) : null;
  const planejado = atual === 'plano' ? doDia.planejado : null;
  const quando = outraData && data < hoje ? data : null;

  let titulo = 'Treino livre';
  let detalhe = 'Você escolhe os exercícios durante o treino.';
  if (planejado) {
    titulo = planejado.nome;
    const partes = [TIPOS_TREINO[planejado.tipo]];
    if (planejado.distancia_km) partes.push(`${String(planejado.distancia_km).replace('.', ',')} km`);
    if (planejado.duracao_min) partes.push(fmtDuracao(planejado.duracao_min));
    if (planejado.foco) partes.push('o Kelmor monta os exercícios na hora');
    detalhe = `Do seu plano · ${partes.join(' · ')}`;
  } else if (ficha) {
    titulo = ficha.nome;
    const series = ficha.itens.reduce((t, i) => t + i.series, 0);
    detalhe = `${ficha.itens.length} exercícios · ${series} séries · ${ficha.itens.slice(0, 4).map(i => i.nome).join(', ')}${ficha.itens.length > 4 ? '…' : ''}`;
  } else if (doDia?.tipo === 'descanso') {
    titulo = 'Dia de descanso';
    detalhe = 'Descanso planejado também conta para a sequência. Se der vontade, um treino livre leve vale.';
  }

  const atividade = planejado && planejado.tipo !== 'forca';
  function comecar() {
    if (planejado) return comecarPlanejado(planejado, { data: quando });
    return comecarTreino({ ficha, data: quando });
  }

  return (
    <section className={cx(card('futuro'), 'gap-5 p-6 sm:p-7')}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-texto-2">Próxima sessão</span>
        <span className="font-mono text-xs tabular-nums text-texto-2">{ddmmaaaa(quando ?? hoje)}</span>
      </div>
      <div>
        <h2 className="font-titulo text-[34px] font-normal leading-[1.05] tracking-[-0.01em] sm:text-[40px]">{titulo}</h2>
        <p className="mt-2 text-sm text-texto-2">{detalhe}</p>
        {prontidao?.faixa === 'baixa' && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amarelo-100 px-2.5 py-1 text-xs font-semibold text-amarelo-700">
            <Icone nome="alerta" className="size-3.5" />Prontidão baixa hoje: o treino gerado vem mais leve.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="ficha-de-hoje" className="text-xs font-semibold text-texto-2">Treino</label>
        <div className="flex flex-wrap gap-2">
          <select id="ficha-de-hoje" className={cx(seletor('campo'), 'min-w-0 flex-1 bg-superficie')} value={atual} onChange={e => setEscolha(e.target.value)}>
            {doDia?.tipo === 'planejado' && <option value="plano">Do plano: {doDia.planejado.nome}</option>}
            {fichas.map(f => <option key={f.id} value={`f:${f.id}`}>{f.nome}</option>)}
            <option value="livre">Treino livre</option>
          </select>
          {atividade ? <>
            {TIPOS_COM_GPS.includes(planejado.tipo) && !quando && (
              <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={() => comecarPlanejado(planejado, { gps: true })}>
                <Icone nome="cronometro" />Gravar com GPS
              </button>
            )}
            <button type="button" className={btn('secundario', { tamanho: 'grande' })} onClick={comecar}>Registrar à mão</button>
          </> : (
            <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={comecar}>
              <Icone nome="haltere" />Começar treino
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="inline-flex cursor-pointer items-center gap-1 text-sm text-texto-2 hover:text-texto" aria-expanded={outraData} onClick={() => setOutraData(v => !v)}>
          Registrar em outra data<Icone nome="chev-baixo" className={cx('size-4 transition-transform duration-150', outraData && 'rotate-180')} />
        </button>
        {outraData && (
          <label className="inline-flex items-center gap-2 text-sm text-texto-2">
            Dia do treino
            <input type="date" className="h-9 rounded-lg border border-borda-forte bg-superficie px-2.5 text-sm" value={data} max={hoje} onChange={e => setData(e.target.value || hoje)} />
          </label>
        )}
      </div>

      {proximos.length > 0 && (
        <div className="border-t border-marca-600/12 pt-4">
          <p className={rotuloPequeno}>Depois no plano</p>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm">
            {proximos.map(p => (
              <li key={p.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{p.nome}<span className="text-texto-3"> · {TIPOS_TREINO[p.tipo]}</span></span>
                <span className="shrink-0 text-xs text-texto-2">{dataLonga(p.data)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ---------- Últimos 7 dias ---------- */

function UltimosDias() {
  const { sessoes } = useLoja(treinos);
  const r = resumoUltimosDias(sessoes);
  const ultima = sessoes[0];
  return (
    <section className={card()}>
      <h2 className="text-sm text-texto-2">Últimos 7 dias <span className="font-mono text-xs">({intervaloCurto(r.desde, r.ate)})</span></h2>
      <div className="grid grid-cols-3 gap-3">
        <Numero valor={r.treinos} rotulo={r.treinos === 1 ? 'Treino' : 'Treinos'} />
        <Numero valor={r.min} rotulo="Minutos" />
        <Numero valor={r.series} rotulo="Séries feitas" />
      </div>
      <div className="mt-auto flex flex-col gap-1 border-t border-borda pt-4">
        <p className={rotuloPequeno}>Última sessão</p>
        {ultima ? <>
          <b className="truncate text-md">{ultima.nome}</b>
          <span className="text-xs text-texto-2">{ddmmaaaa(ultima.data)} · {fmtDuracao(ultima.duracao_min)} · {resumoDaSessao(ultima)}</span>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <a className={linkSeta} href={`#/treinos/historico/sessao/${ultima.id}`}>Ver sessão<Icone nome="seta-dir" /></a>
            {ultima.tipo === 'forca' && (ultima.series ?? []).some(serieValida) && (
              <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => comecarTreino({ repetir: ultima })}>
                <Icone nome="repetir" />Repetir
              </button>
            )}
          </div>
        </> : <span className="text-sm text-texto-2">Seu primeiro treino aparece aqui.</span>}
      </div>
    </section>
  );
}

/* ---------- Prontidão ---------- */

const FAIXAS = {
  alta:  { rotulo: 'Pronto para puxar', texto: 'Corpo e cabeça em dia. Se quiser, dá para ir um pouco além hoje.', cor: 'text-verde-700', barra: 'bg-verde-600' },
  media: { rotulo: 'Dia normal', texto: 'Siga o plano do jeito que ele está.', cor: 'text-marca-700', barra: 'bg-marca-600' },
  baixa: { rotulo: 'Vá com calma', texto: 'Menos séries ou um treino mais leve hoje também contam.', cor: 'text-amarelo-700', barra: 'bg-amarelo-600' },
};

function Prontidao() {
  const { checkins, preferencias } = useLoja(treinos);
  const checkin = checkinDe(checkins);
  const p = prontidaoDeHoje();
  return (
    <section className={card()}>
      <div className="flex items-start justify-between gap-3">
        <h2 className={cx(cardTitulo, 'font-titulo text-xl font-normal')}>Prontidão</h2>
        {checkin && <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('checkin-treino', { checkin })}>Refazer</button>}
      </div>
      {!checkin ? <>
        <p className="text-sm text-texto-2">Ainda sem check-in hoje. Quatro perguntas rápidas e o treino gerado se ajusta ao seu dia. Sem check-in, nada muda: o plano segue normal.</p>
        <button type="button" className={cx(btn('primario'), 'self-start')} onClick={() => abrirModal('checkin-treino')}>Check-in de 30 segundos</button>
      </> : (
        <div className="flex flex-col gap-3">
          <div className="flex items-end gap-4">
            <strong className={cx('font-titulo text-[52px] font-normal leading-none tabular-nums', FAIXAS[p.faixa].cor)}>{p.pontos}</strong>
            <div className="pb-1.5">
              <b className={cx('block text-md', FAIXAS[p.faixa].cor)}>{FAIXAS[p.faixa].rotulo}</b>
              <span className="text-xs text-texto-2">de 100 · {FAIXAS[p.faixa].texto}</span>
            </div>
          </div>
          <span className="block h-1.5 overflow-hidden rounded-full bg-superficie-2">
            <span className={cx('block h-full rounded-full', FAIXAS[p.faixa].barra)} style={{ width: `${p.pontos}%` }} />
          </span>
          <p className="text-xs text-texto-3">
            {[
              checkin.sono && `sono ${checkin.sono}/5`, checkin.energia && `energia ${checkin.energia}/5`,
              checkin.estresse && `estresse ${checkin.estresse}/5`, checkin.dores?.length ? `${checkin.dores.length} ${checkin.dores.length === 1 ? 'dor' : 'dores'}` : 'sem dor',
              preferencias.prontidao_agenda && `${contarAgendaDeHoje()} na agenda`,
            ].filter(Boolean).join(' · ')}
          </p>
        </div>
      )}
    </section>
  );
}

/* ---------- Anéis e sequência ---------- */

function AneisESequencia() {
  const { sessoes, fichas, planejados, preferencias } = useLoja(treinos);
  const seq = sequenciaDeTreino(sessoes, fichas, hojeIso(), planejados);
  const frase = seq.dias
    ? `Sequência de ${seq.dias} ${seq.dias === 1 ? 'dia' : 'dias'}${seq.recorde > seq.dias ? ` (seu recorde é ${seq.recorde})` : seq.dias > 1 ? ', o seu recorde' : ''}.`
    : 'Sequência zerada: hoje é um bom dia para começar outra.';
  return (
    <section className={card()}>
      <div className="flex items-start justify-between gap-3">
        <h2 className={cx(cardTitulo, 'font-titulo text-xl font-normal')}>{preferencias.aneis ? 'Anéis e sequência' : 'Sequência'}</h2>
        {preferencias.aneis && (
          <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('metas-treino')}><Icone nome="ajustes" />Metas</button>
        )}
      </div>
      {preferencias.aneis && <Aneis totais={totaisDoDia(sessoes)} preferencias={preferencias} tamanho={120} />}
      <p className="text-sm text-texto-2"><Icone nome="brilho" className="mr-1.5 inline size-4 align-[-3px] text-laranja-600" />{frase}</p>
      <a className={cx(linkSeta, 'mt-auto')} href="#/treinos/progresso/aneis">Ver anéis e sequência<Icone nome="seta-dir" /></a>
    </section>
  );
}

/* ---------- Evolução por exercício ---------- */

function EvolucaoExercicio() {
  const { sessoes, exercicios } = useLoja(treinos);
  const lista = exerciciosComHistorico(sessoes);
  const [escolhido, setEscolhido] = useState('');
  const id = lista.some(e => e.id === escolhido) ? escolhido : lista[0]?.id;
  const medicao = id ? medicaoDe(id, exercicios) : 'carga_reps';
  const historico = id ? historicoDoExercicio(sessoes, id) : [];
  const campo = { tempo: 'tempo', distancia: 'distancia', reps: 'repsTotal' }[medicao] ?? 'carga';
  const formatar = { tempo: v => `${v}s`, distancia: v => `${v}m`, repsTotal: v => `${v}` }[campo] ?? (v => `${v}`);

  return (
    <section className={card()}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={cx(cardTitulo, 'font-titulo text-xl font-normal')}>Evolução por exercício</h2>
          <p className={cardSub}>Séries válidas, na ordem em que você fez</p>
        </div>
        {lista.length > 0 && (
          <select className={cx(seletor(), 'max-w-56')} value={id} onChange={e => setEscolhido(e.target.value)} aria-label="Exercício">
            {lista.map(e => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        )}
      </div>
      {lista.length ? (
        <GraficoLinha altura={180} formatar={formatar}
                      pontos={historico.map(h => ({ rotulo: ddmm(h.data), valor: h[campo], dica: `${ddmm(h.data)}: ${campo === 'carga' ? `${fmtCarga(h.carga)} × ${h.reps}` : formatar(h[campo])}` }))}
                      vazio="Faça esse exercício mais uma vez para ver a linha." />
      ) : <p className="rounded-xl bg-superficie-2 px-4 py-6 text-center text-sm text-texto-2">O gráfico aparece depois do primeiro treino de musculação com séries feitas.</p>}
      {id && <a className={linkSeta} href={`#/treinos/historico/exercicios/${encodeURIComponent(id)}`}>Carga, repetições, 1RM e volume<Icone nome="seta-dir" /></a>}
    </section>
  );
}

/* ---------- Mapa muscular ---------- */

function MapaDaUltima() {
  const { sessoes, exercicios } = useLoja(treinos);
  const ultima = sessoes.find(s => s.tipo === 'forca' && (s.series ?? []).some(serieValida));
  const { principal, auxiliar } = musculosDaSessao(ultima, exercicios);
  return (
    <section className={card()}>
      <div>
        <h2 className={cx(cardTitulo, 'font-titulo text-xl font-normal')}>Mapa muscular</h2>
        <p className={cardSub}>
          {ultima ? <>Última sessão de força: <b className="font-semibold text-texto">{ultima.nome}</b>, {dataLonga(ultima.data)}</> : 'Só séries feitas e válidas entram no desenho.'}
        </p>
      </div>
      <MapaMuscular principal={[...principal]} auxiliar={[...auxiliar]} className="mx-auto w-full max-w-80" />
      {ultima ? <LegendaMapa /> : <p className="text-center text-sm text-texto-2">Nenhum músculo registrado ainda.</p>}
    </section>
  );
}

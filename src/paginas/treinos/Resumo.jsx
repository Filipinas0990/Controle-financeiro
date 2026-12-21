import { useLoja } from '../../hooks/useLoja.js';
import {
  treinos, totaisDoDia, resumoDaSemana, sequenciaDeTreino, seriesPorGrupo, recordes, proximaFicha, resumoDaSessao,
} from '../../lib/treinos.js';
import { GRUPOS } from '../../lib/exercicios.js';
import { abrirModal } from '../../lib/modais.js';
import { dataLonga, hojeIso } from '../../lib/datas.js';
import { btn, card, cardSub, cardTitulo, cx, kpis } from '../../estilos/classes.js';
import { Kpi } from '../../componentes/Kpi.jsx';
import { Icone } from '../../componentes/Icone.jsx';
import { Aneis, DiasDaFicha, comecarTreino, fmtCarga, fmtDuracao, fmtKm } from './pecas.jsx';

/* Aba Resumo: metas do dia, próximo treino, a semana, séries por grupo e recordes. */

export function Resumo() {
  const { fichas, sessoes, exercicios, preferencias } = useLoja(treinos);
  const hoje = hojeIso();
  const totais = totaisDoDia(sessoes, hoje);
  const semana = resumoDaSemana(sessoes, hoje);
  const sequencia = sequenciaDeTreino(sessoes, fichas, hoje);
  const grupos = seriesPorGrupo(sessoes, exercicios, hoje);
  const novos = recordes(sessoes, hoje).filter(r => r.novo);
  const proxima = proximaFicha(fichas, sessoes, hoje);
  const recentes = sessoes.filter(s => s.tipo === 'forca').slice(0, 3);

  return <>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section className={card()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className={cardTitulo}>Hoje</h2>
            <p className={cardSub}>{dataLonga(hoje)}</p>
          </div>
          <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('metas-treino')}>
            <Icone nome="ajustes" />Metas do dia
          </button>
        </div>
        <Aneis totais={totais} preferencias={preferencias} />
      </section>

      <section className={card('futuro')}>
        <h2 className={cardTitulo}>{proxima ? (proxima.data === hoje ? 'Treino de hoje' : 'Próximo treino') : 'Bora treinar?'}</h2>
        {proxima ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-texto-2">
              <b className="text-texto">{proxima.ficha.nome}</b> · {proxima.data === hoje ? 'hoje' : dataLonga(proxima.data)} · {proxima.ficha.itens.length} exercícios
            </p>
            <p className="line-clamp-2 text-sm text-texto-2">{proxima.ficha.itens.map(i => i.nome).join(' · ')}</p>
          </div>
        ) : (
          <p className="text-sm text-texto-2">
            {fichas.length ? 'Nenhuma ficha com dia marcado. Escolha uma ficha, comece um treino livre ou registre uma corrida.' : 'Monte sua primeira ficha ou comece um treino livre agora mesmo.'}
          </p>
        )}
        <div className="mt-auto flex flex-wrap gap-2">
          {proxima && (
            <button type="button" className={btn('primario')} onClick={() => comecarTreino({ ficha: proxima.ficha })}>
              <Icone nome="haltere" />Começar {proxima.ficha.nome}
            </button>
          )}
          {!fichas.length && (
            <button type="button" className={btn('primario')} onClick={() => abrirModal('ficha')}><Icone nome="mais" />Montar ficha</button>
          )}
          <button type="button" className={btn('secundario')} onClick={() => comecarTreino()}>Treino livre</button>
          <button type="button" className={btn('secundario')} onClick={() => abrirModal('atividade')}>Registrar corrida ou outra</button>
        </div>
      </section>
    </div>

    <section className={kpis(3)}>
      <Kpi destaque rotulo="Sequência" icone="brilho"
           valor={`${sequencia.dias} ${sequencia.dias === 1 ? 'dia' : 'dias'}`}
           nota={sequencia.planejada ? 'Treino ou descanso planejado, sem falhar' : 'Dias seguidos com treino'} />
      <Kpi rotulo="Esta semana" icone="haltere" tom="laranja" corPonto="var(--color-laranja-600)"
           valor={`${semana.treinos} ${semana.treinos === 1 ? 'treino' : 'treinos'}`}
           nota={semana.min ? `${fmtDuracao(semana.min)} em ${semana.dias} ${semana.dias === 1 ? 'dia' : 'dias'}` : 'Desde segunda-feira'} />
      <Kpi rotulo="Distância na semana" icone="cronometro" tom="amarelo" corPonto="var(--color-azul-600)"
           valor={fmtKm(semana.km)} nota="Corrida, caminhada, bike e natação" />
    </section>

    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card()}>
        <div>
          <h2 className={cardTitulo}>Séries por grupo</h2>
          <p className={cardSub}>Séries feitas nos últimos 7 dias, pelo músculo principal</p>
        </div>
        {grupos.length ? (
          <ul className="flex flex-col gap-2.5">
            {grupos.map(g => (
              <li key={g.grupo} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                <span className="truncate text-texto-2">{GRUPOS[g.grupo]}</span>
                <span className="h-2 overflow-hidden rounded-full bg-superficie-2">
                  <span className="block h-full rounded-full bg-laranja-600" style={{ width: `${(g.series / grupos[0].series) * 100}%` }} />
                </span>
                <span className="text-right font-mono tabular-nums">{g.series}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-texto-2">Nenhuma série nos últimos 7 dias. O mapa aparece quando você treina.</p>}
      </section>

      <section className={card()}>
        {novos.length ? <>
          <div>
            <h2 className={cardTitulo}>Recordes da semana 🏆</h2>
            <p className={cardSub}>Carga mais alta que você já levantou nesses exercícios</p>
          </div>
          <ul className="flex flex-col divide-y divide-borda">
            {novos.slice(0, 5).map(r => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0 truncate font-semibold">{r.nome}</span>
                <span className="shrink-0 font-mono tabular-nums">
                  {fmtCarga(r.carga)} × {r.reps} <span className="text-verde-700">(antes {fmtCarga(r.anterior)})</span>
                </span>
              </li>
            ))}
          </ul>
        </> : <>
          <div>
            <h2 className={cardTitulo}>Últimos treinos</h2>
            <p className={cardSub}>Repita com as cargas da última vez</p>
          </div>
          {recentes.length ? (
            <ul className="flex flex-col divide-y divide-borda">
              {recentes.map(s => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <b className="block truncate text-sm">{s.nome}</b>
                    <span className="text-xs text-texto-2">{dataLonga(s.data)} · {resumoDaSessao(s)}</span>
                  </span>
                  <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'shrink-0')} onClick={() => comecarTreino({ repetir: s })}>
                    <Icone nome="repetir" />Repetir
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-texto-2">Seus treinos de musculação aparecem aqui.</p>}
        </>}
      </section>
    </div>

    {fichas.length > 0 && (
      <section className={card()}>
        <div className="flex items-start justify-between gap-3">
          <h2 className={cardTitulo}>Suas fichas</h2>
          <a className={btn('fantasma', { tamanho: 'sm' })} href="#/treinos/fichas">Ver todas</a>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {fichas.slice(0, 6).map(f => (
            <li key={f.id}>
              <button type="button" onClick={() => comecarTreino({ ficha: f })}
                      className="flex w-full cursor-pointer flex-col items-start gap-1.5 rounded-xl border border-borda px-3.5 py-3 text-left transition-colors duration-150 hover:border-marca-600/50 hover:bg-marca-50/50">
                <span className="flex w-full items-center justify-between gap-2">
                  <b className="truncate text-sm">{f.nome}</b>
                  <span className="text-xs font-semibold text-marca-700">Começar</span>
                </span>
                <DiasDaFicha dias={f.dias} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    )}
  </>;
}

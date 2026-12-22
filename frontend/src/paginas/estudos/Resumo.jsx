import { useLoja } from '../../hooks/useLoja.js';
import { useAgora } from '../../hooks/useAgora.js';
import {
  estudos, foco, minutosDoDia, revisoesDoDia, sequenciaDeEstudo, resumoDaSemana, ultimosDias, minutosPorMateria,
  metasDaSemana, inicioDaSemana, restanteDoFoco, materiaPorId,
} from '../../lib/estudos.js';
import { abrirModal } from '../../lib/modais.js';
import { dataLonga, hojeIso, deIso } from '../../lib/datas.js';
import { btn, card, cardSub, cardTitulo, cx, kpis } from '../../estilos/classes.js';
import { Kpi } from '../../componentes/Kpi.jsx';
import { Icone } from '../../componentes/Icone.jsx';
import { Anel, PontoMateria, comecarFoco, corDe, fmtMinutos, fmtRelogio } from './pecas.jsx';

/* Aba Resumo: metas do dia, atalhos, a semana, os últimos 7 dias e as matérias. */

const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function Resumo() {
  const { materias, sessoes, baralhos, revisoes, preferencias: p } = useLoja(estudos);
  const f = useLoja(foco);
  const agora = useAgora(!!f?.fim, 1000);
  const hoje = hojeIso();
  const min = minutosDoDia(sessoes, hoje);
  const cartoesHoje = revisoesDoDia(revisoes, hoje).total;
  const sequencia = sequenciaDeEstudo(sessoes, revisoes, hoje);
  const semana = resumoDaSemana(sessoes, revisoes, hoje);
  const dias = ultimosDias(sessoes, revisoes, hoje);
  const maiorDia = Math.max(1, ...dias.map(d => d.min));
  const porMateria = minutosPorMateria(sessoes, materias, inicioDaSemana(hoje));
  const metas = metasDaSemana(materias, sessoes, hoje);
  const paraHoje = baralhos.reduce((t, b) => t + b.para_hoje, 0);
  const materiaDoFoco = f && materiaPorId(materias, f.materia_id);

  return <>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section className={card()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className={cardTitulo}>Hoje</h2>
            <p className={cardSub}>{dataLonga(hoje)}</p>
          </div>
          <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('metas-estudo')}>
            <Icone nome="ajustes" />Metas e tempos
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-3">
            <Anel valor={min} meta={p.meta_min} cor="stroke-marca-600">
              <b className="block font-mono text-md tabular-nums">{min}</b><small className="text-2xs text-texto-3">min</small>
            </Anel>
            <span className="text-sm"><b className="block">Estudo</b><span className="text-texto-2">meta {fmtMinutos(p.meta_min)}</span></span>
          </div>
          <div className="flex items-center gap-3">
            <Anel valor={cartoesHoje} meta={p.meta_cartoes} cor="stroke-violeta-600">
              <b className="block font-mono text-md tabular-nums">{cartoesHoje}</b><small className="text-2xs text-texto-3">cartões</small>
            </Anel>
            <span className="text-sm"><b className="block">Revisão</b><span className="text-texto-2">meta {p.meta_cartoes}</span></span>
          </div>
        </div>
      </section>

      <section className={card('futuro')}>
        {f ? <>
          <h2 className={cardTitulo}>{f.fase === 'foco' ? 'Foco contando' : f.fase === 'pausa' ? 'Pausa' : 'Pausa acabou'}</h2>
          <p className="text-sm text-texto-2">
            {f.fase === 'espera' ? 'Bora para o próximo foco?' : <><b className="font-mono text-xl tabular-nums text-texto">{fmtRelogio(restanteDoFoco(f, agora))}</b>{!f.fim && ' (parado)'}</>}
            {materiaDoFoco && <> · {materiaDoFoco.nome}</>}{f.assunto && <> · {f.assunto}</>}
          </p>
        </> : <>
          <h2 className={cardTitulo}>Hora de estudar?</h2>
          <p className="text-sm text-texto-2">
            {paraHoje ? `${paraHoje} ${paraHoje === 1 ? 'cartão espera' : 'cartões esperam'} revisão hoje. ` : ''}
            Um foco de {p.foco_min} min com {p.pausa_min} de pausa vai sozinho para o histórico.
          </p>
        </>}
        <div className="mt-auto flex flex-wrap gap-2">
          {f
            ? <a className={btn('primario')} href="#/estudos/foco"><Icone nome="cronometro" />Abrir o foco</a>
            : <button type="button" className={btn('primario')} onClick={() => comecarFoco()}><Icone nome="cronometro" />Começar foco de {p.foco_min} min</button>}
          {paraHoje > 0 && <a className={btn('secundario')} href="#/estudos/revisar">Revisar {paraHoje} {paraHoje === 1 ? 'cartão' : 'cartões'}</a>}
          <button type="button" className={btn('secundario')} onClick={() => abrirModal('sessao-estudo')}>Registrar estudo</button>
        </div>
      </section>
    </div>

    <section className={kpis(3)}>
      <Kpi destaque rotulo="Sequência" icone="brilho" valor={`${sequencia} ${sequencia === 1 ? 'dia' : 'dias'}`}
           nota="Dias seguidos com estudo ou revisão" />
      <Kpi rotulo="Esta semana" icone="capelo" tom="verde" corPonto="var(--color-marca-600)"
           valor={fmtMinutos(semana.min)} nota={semana.dias ? `Em ${semana.dias} ${semana.dias === 1 ? 'dia' : 'dias'}, desde segunda` : 'Desde segunda-feira'} />
      <Kpi rotulo="Cartões na semana" icone="livro" tom="amarelo" corPonto="var(--color-violeta-600)"
           valor={`${semana.cartoes}`} nota={paraHoje ? `${paraHoje} para revisar hoje` : 'Nada vencido hoje'} />
    </section>

    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card()}>
        <div>
          <h2 className={cardTitulo}>Últimos 7 dias</h2>
          <p className={cardSub}>Minutos de estudo por dia</p>
        </div>
        <ol className="grid h-40 grid-cols-7 items-end gap-2" aria-label="Minutos por dia">
          {dias.map(d => (
            <li key={d.data} className="flex h-full flex-col items-center justify-end gap-1.5" title={`${dataLonga(d.data)}: ${fmtMinutos(d.min)}${d.cartoes ? `, ${d.cartoes} cartões` : ''}`}>
              <span className="font-mono text-2xs tabular-nums text-texto-2">{d.min || ''}</span>
              <span className={cx('w-full max-w-10 rounded-t-md', d.data === hoje ? 'bg-marca-600' : 'bg-marca-600/35')}
                    style={{ height: `${Math.max(d.min ? 6 : 2, (d.min / maiorDia) * 100)}%` }} />
              <span className={cx('text-2xs', d.data === hoje ? 'font-bold text-texto' : 'text-texto-3')}>{DIAS_CURTOS[deIso(d.data).getDay()]}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className={card()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className={cardTitulo}>Matérias na semana</h2>
            <p className={cardSub}>Desde segunda{metas.length ? ', com a meta de cada uma' : ''}</p>
          </div>
          <a className={btn('fantasma', { tamanho: 'sm' })} href="#/estudos/materias">Matérias</a>
        </div>
        {porMateria.length || metas.length ? (
          <ul className="flex flex-col gap-3">
            {mesclar(porMateria, metas).map(({ materia, min: m, meta }) => (
              <li key={materia?.id ?? 'sem'} className="flex flex-col gap-1.5 text-sm">
                <span className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2"><PontoMateria materia={materia} /><span className="truncate">{materia?.nome ?? 'Sem matéria'}</span></span>
                  <span className="shrink-0 font-mono tabular-nums text-texto-2">{fmtMinutos(m)}{meta ? ` / ${fmtMinutos(meta)}` : ''}</span>
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-superficie-2">
                  <span className={cx('block h-full rounded-full', corDe(materia).ponto)}
                        style={{ width: `${Math.min(100, (m / (meta || Math.max(...porMateria.map(x => x.min), 1))) * 100)}%` }} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-texto-2">
            {materias.length ? 'Nenhum estudo desde segunda. Comece um foco e escolha a matéria.' : 'Cadastre suas matérias para ver o tempo de cada uma.'}
          </p>
        )}
        {!materias.length && (
          <button type="button" className={cx(btn('secundario'), 'self-start')} onClick={() => abrirModal('materia')}><Icone nome="mais" />Nova matéria</button>
        )}
      </section>
    </div>
  </>;
}

/** Junta o tempo por matéria com as metas (matéria com meta e sem estudo também aparece). */
function mesclar(porMateria, metas) {
  const linhas = porMateria.map(x => ({ ...x, meta: metas.find(m => m.materia.id === x.materia?.id)?.meta ?? null }));
  for (const m of metas) if (!linhas.some(l => l.materia?.id === m.materia.id)) linhas.push({ materia: m.materia, min: 0, meta: m.meta });
  return linhas.sort((a, b) => (a.materia ? 0 : 1) - (b.materia ? 0 : 1));
}

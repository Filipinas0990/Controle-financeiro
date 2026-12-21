import { useLoja } from '../../hooks/useLoja.js';
import { treinos } from '../../lib/treinos.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, card, cardTitulo } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { DiasDaFicha, comecarTreino, fmtCarga } from './pecas.jsx';

/* Aba Fichas: os modelos de treino (exercícios, séries, reps, carga e dias). */

export function Fichas() {
  const { fichas } = useLoja(treinos);

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-texto-2">{fichas.length ? 'Toque em "Começar" para treinar com o cronômetro.' : 'Ficha é o seu treino pronto: os exercícios, as séries e os dias da semana.'}</p>
      <button type="button" className={btn('primario')} onClick={() => abrirModal('ficha')}><Icone nome="mais" />Nova ficha</button>
    </div>

    {!fichas.length && (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-borda-forte px-4 py-10 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-marca-100 text-marca-700 [&_svg]:size-6"><Icone nome="haltere" /></span>
        <strong className="text-md">Nenhuma ficha ainda</strong>
        <p className="max-w-[46ch] text-sm text-texto-2">Exemplo: "Treino A (peito e tríceps)" às segundas e quintas, com supino, crucifixo e tríceps na polia.</p>
      </div>
    )}

    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {fichas.map(f => (
        <section key={f.id} className={card()}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className={cardTitulo}>{f.nome}</h2>
              <div className="mt-1.5"><DiasDaFicha dias={f.dias} /></div>
            </div>
            <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('ficha', { ficha: f })}>
              <Icone nome="editar" />Editar
            </button>
          </div>
          <ol className="flex flex-col divide-y divide-borda text-sm">
            {f.itens.map((item, i) => (
              // eslint-disable-next-line react/no-array-index-key -- o mesmo exercício pode aparecer duas vezes
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{item.nome}</span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-texto-2">
                  {item.series}×{item.reps ?? '10'}{item.carga ? ` · ${fmtCarga(item.carga)}` : ''}
                </span>
              </li>
            ))}
          </ol>
          <button type="button" className={btn('marca', { bloco: true })} onClick={() => comecarTreino({ ficha: f })} disabled={!f.itens.length}>
            <Icone nome="haltere" />Começar
          </button>
        </section>
      ))}
    </div>
  </>;
}

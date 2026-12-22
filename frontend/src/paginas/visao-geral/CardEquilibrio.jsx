import { useEstado } from '../../hooks/useEstado.js';
import { metaDoMes, avaliarEquilibrio } from '../../lib/calculos.js';
import { fmt } from '../../lib/formato.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, card, seloIcone, seloSaude } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { BarraMeta } from '../../componentes/BarraMeta.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { graficoVazio } from '../../graficos/classes.js';

/** Seu equilíbrio financeiro (regra 50-30-20). */
export function CardEquilibrio({ r }) {
  const { mesSel } = useEstado();
  const meta = metaDoMes(mesSel);
  const base = meta || r.receitasTotal;
  const gastos = r.despesasTotal;
  const abrirMeta = () => abrirModal('meta');

  const topo = (
    <TopoCard titulo="Seu equilíbrio financeiro" sub="Regra 50-30-20: até 50% em gastos, ao menos 20% guardado">
      <span className={seloIcone(true)}><Icone nome="brilho" /></span>
    </TopoCard>
  );

  if (!base) {
    return (
      <section className={card()}>
        {topo}
        <p className={graficoVazio}>Lance suas receitas ou defina uma renda de referência para ver o equilíbrio do mês.</p>
        <button className={btn('secundario', { tamanho: 'sm' })} onClick={abrirMeta}><Icone nome="ajustes" />Definir renda</button>
      </section>
    );
  }

  const e = avaliarEquilibrio(base, gastos);
  return (
    <section className={card()}>
      {topo}
      <span className={seloSaude(e.status)}><Icone nome={e.status === 'bom' ? 'check' : 'alerta'} />{e.texto}</span>
      <BarraMeta rotulo="Gastos" valor={fmt(gastos)} percentual={e.pGastos} meta={50} status={e.statusGastos} />
      <BarraMeta rotulo="Sobra" valor={fmt(Math.max(0, e.sobra))} percentual={e.pSobra} meta={20} status={e.statusSobra} />
      <footer className="mt-auto flex items-center justify-between gap-3 border-t border-borda pt-3.5 text-xs text-texto-2">
        <span>Base: <b className="text-texto">{fmt(base)}</b> · {meta ? 'renda definida por você' : 'receitas do mês'}</span>
        <button className={btn('fantasma', { tamanho: 'sm' })} onClick={abrirMeta}><Icone nome="ajustes" />Ajustar</button>
      </footer>
    </section>
  );
}

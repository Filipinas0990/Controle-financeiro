import { avaliarEquilibrio } from '../../lib/calculos.js';
import { fmt, fmtPct, pct, plural } from '../../lib/formato.js';
import { card, neg, seloSaude, tabela } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { BarraMeta } from '../../componentes/BarraMeta.jsx';
import { BotaoTabela, TabelaRecolhivel } from './CardGrafico.jsx';

/** Regra 50-30-20 somada no período (base = renda definida ou, sem ela, as receitas). */
export function Regra({ meses }) {
  const id = 'regra';
  const baseDe = m => m.metaRenda || m.entradas;
  const comBase = meses.filter(m => baseDe(m) > 0);
  if (!comBase.length) return null;

  const base    = comBase.reduce((a, m) => a + baseDe(m), 0);
  const gastos  = comBase.reduce((a, m) => a + m.saidas, 0);
  const semMeta = comBase.filter(m => !m.metaRenda).length;
  const batida  = comBase.filter(m => baseDe(m) - m.saidas >= baseDe(m) * 0.2).length;
  const e = avaliarEquilibrio(base, gastos);

  return (
    <section className={card()} id={`card-${id}`}>
      <TopoCard titulo="Regra 50-30-20 no período"
                sub={`Base somada: ${fmt(base)}${semMeta ? ` · ${plural(semMeta, 'mês usa', 'meses usam')} as receitas como base` : ''}`}>
        <BotaoTabela id={id} />
      </TopoCard>
      <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3.5">
          <BarraMeta rotulo="Gastos" valor={fmt(gastos)} percentual={e.pGastos} meta={50} status={e.statusGastos} />
          <BarraMeta rotulo="Sobra" valor={fmt(Math.max(0, e.sobra))} percentual={e.pSobra} meta={20} status={e.statusSobra} />
        </div>
        <div className="flex flex-col gap-2.5 text-sm text-texto-2 [&_b]:text-texto">
          <span className={seloSaude(e.status)}><Icone nome={e.status === 'bom' ? 'check' : 'alerta'} />{e.texto}</span>
          <p>Meta de guardar 20% batida em <b>{batida} de {plural(comBase.length, 'mês', 'meses')}</b>.</p>
        </div>
      </div>
      <TabelaRecolhivel id={id}>
        <table className={tabela}>
          <thead><tr><th>Mês</th><th>Base</th><th>Gastos</th><th>% da base</th><th>Sobra</th><th>Guardou 20%?</th></tr></thead>
          <tbody>
            {comBase.map(m => {
              const b = baseDe(m), sobra = b - m.saidas;
              return (
                <tr key={m.chave}>
                  <td>{m.nome}{!m.metaRenda && <> <small>(receitas)</small></>}</td>
                  <td>{fmt(b)}</td>
                  <td>{fmt(m.saidas)}</td>
                  <td className={pct(m.saidas, b) > 50 ? neg : undefined}>{fmtPct(pct(m.saidas, b))}</td>
                  <td className={sobra < 0 ? neg : undefined}>{fmt(sobra)}</td>
                  <td>{sobra >= b * 0.2 ? 'Sim' : 'Não'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TabelaRecolhivel>
    </section>
  );
}

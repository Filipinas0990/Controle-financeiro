import { fmt, fmtPct } from '../../lib/formato.js';
import { delta as classeDelta, kpis } from '../../estilos/classes.js';
import { Kpi } from '../../componentes/Kpi.jsx';

/** Chip de variação. `menorMelhor` inverte a leitura (saídas subindo é ruim). */
function Variacao({ atual, anterior, menorMelhor = false, pontos = false, destaque = false }) {
  if (anterior == null || anterior === 0) return null;
  const delta = pontos ? atual - anterior : ((atual - anterior) / Math.abs(anterior)) * 100;
  if (!isFinite(delta)) return null;
  const estavel = Math.abs(delta) < 0.05;
  const tom = destaque ? 'destaque' : estavel ? 'neutro' : (menorMelhor ? delta < 0 : delta > 0) ? 'bom' : 'critico';
  const texto = estavel ? 'estável'
    : `${delta > 0 ? '↑' : '↓'} ${Math.abs(delta).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${pontos ? ' p.p.' : '%'}`;
  return <span className={classeDelta(tom)}>{texto} <small>vs. período anterior</small></span>;
}

/** Resumo do período + comparação com o período anterior de mesmo tamanho. */
export function Resumo({ a, ant }) {
  return (
    <section className={kpis()} aria-label="Resumo do período">
      <Kpi destaque negativo={a.saldo < 0} rotulo="Saldo no período" icone="carteira" valor={fmt(a.saldo)}
           nota={`${a.positivos} ${a.positivos === 1 ? 'mês positivo' : 'meses positivos'} · ${a.negativos} ${a.negativos === 1 ? 'negativo' : 'negativos'}`}>
        {ant && <Variacao atual={a.saldo} anterior={ant.saldo} destaque />}
      </Kpi>
      <Kpi rotulo="Entradas" icone="seta-entrada" tom="verde" corPonto="var(--color-verde-600)" valor={fmt(a.entradas)}
           nota={`média de ${fmt(a.mediaEntradas)} por mês`}>
        {ant && <Variacao atual={a.entradas} anterior={ant.entradas} />}
      </Kpi>
      <Kpi rotulo="Saídas" icone="seta-saida" tom="laranja" corPonto="var(--color-laranja-600)" valor={fmt(a.saidas)}
           nota={`média de ${fmt(a.mediaSaidas)} por mês`}>
        {ant && <Variacao atual={a.saidas} anterior={ant.saidas} menorMelhor />}
      </Kpi>
      <Kpi rotulo="Taxa de poupança" icone="brilho" tom="amarelo" corPonto="var(--color-amarelo-600)" valor={fmtPct(a.taxaPoupanca)}
           nota={`${fmtPct(a.comprometido)} da renda comprometida`}>
        {ant && <Variacao atual={a.taxaPoupanca} anterior={ant.taxaPoupanca} pontos />}
      </Kpi>
    </section>
  );
}

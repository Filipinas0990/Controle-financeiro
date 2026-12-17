import { fmt, plural } from '../../lib/formato.js';
import { verPendentes } from '../../lib/acoes.js';
import { Kpi } from '../../componentes/Kpi.jsx';

/** Os quatro números do topo: saldo, receitas, despesas e a pagar. */
export function ResumoDoMes({ r }) {
  const notaReceber = r.qtdAReceber ? ` · ${fmt(r.aReceber)} a receber` : '';
  const notaPagar = r.qtdAPagar
    ? `${plural(r.qtdAPagar, 'lançamento pendente', 'lançamentos pendentes')}${r.vencidas ? ` · ${plural(r.vencidas, 'vencida', 'vencidas')}` : ''}`
    : 'Nada pendente neste mês';

  return (
    <>
      <Kpi destaque negativo={r.saldo < 0} rotulo="Saldo disponível" icone="carteira"
           valor={fmt(r.saldo)} nota="Receitas menos despesas pagas" />
      <Kpi rotulo="Receitas do mês" icone="seta-entrada" tom="verde" corPonto="var(--color-verde-600)"
           valor={fmt(r.receitas)} nota={`${plural(r.qtdReceitas, 'entrada confirmada', 'entradas confirmadas')}${notaReceber}`} />
      <Kpi rotulo="Despesas do mês" icone="seta-saida" tom="laranja" corPonto="var(--color-laranja-600)"
           valor={fmt(r.despesas)} nota={plural(r.qtdDespesas, 'saída confirmada', 'saídas confirmadas')} />
      <Kpi rotulo="A pagar" icone="calendario" tom="amarelo" corPonto="var(--color-amarelo-600)"
           valor={fmt(r.aPagar)} nota={notaPagar}
           href="#/transacoes" aoClicar={verPendentes} rotuloAria={`A pagar: ${fmt(r.aPagar)}. Ver pendentes`} />
    </>
  );
}

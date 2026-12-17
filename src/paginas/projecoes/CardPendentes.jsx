import { valorEfetivo } from '../../lib/calculos.js';
import { fmt } from '../../lib/formato.js';
import { card } from '../../estilos/classes.js';
import { LinhaTransacao } from '../../componentes/LinhaTransacao.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { graficoVazio } from '../../graficos/classes.js';

/** Contas pendentes de todos os meses do espaço (o sino e o card "Contas pendentes" trazem para cá). */
export function CardPendentes({ pend }) {
  const pagar = pend.filter(t => t.tipo === 'saida');
  const receber = pend.filter(t => t.tipo === 'entrada');
  const total = lista => lista.reduce((a, t) => a + valorEfetivo(t), 0);

  return (
    <section className={card()} id="pendentes">
      <TopoCard
        titulo="Contas pendentes"
        sub={pend.length
          ? `${fmt(total(pagar))} a pagar${receber.length ? ` · ${fmt(total(receber))} a receber` : ''}, em todos os meses`
          : 'Tudo em dia'}
      />
      {pend.length
        ? <ul className="flex flex-col">{pend.map(t => <LinhaTransacao key={t.id} t={t} />)}</ul>
        : <p className={graficoVazio}>Nenhuma conta a pagar nem valor a receber pendente.</p>}
    </section>
  );
}

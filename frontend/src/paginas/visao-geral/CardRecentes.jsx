import { useEstado } from '../../hooks/useEstado.js';
import { ordenarPorData } from '../../lib/calculos.js';
import { plural } from '../../lib/formato.js';
import { nomeMes } from '../../lib/datas.js';
import { abrirModal } from '../../lib/modais.js';
import { card, linkSeta } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { LinhaTransacao } from '../../componentes/LinhaTransacao.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { graficoVazio } from '../../graficos/classes.js';

/** Últimos 5 lançamentos do mês. */
export function CardRecentes({ lista }) {
  const { mesSel } = useEstado();
  const recentes = ordenarPorData(lista).slice(0, 5);
  return (
    <section className={card()}>
      <TopoCard titulo="Últimos lançamentos" sub={`${plural(lista.length, 'lançamento', 'lançamentos')} em ${nomeMes(mesSel).toLowerCase()}`}>
        <a className={linkSeta} href="#/transacoes">Ver todas<Icone nome="seta-dir" /></a>
      </TopoCard>
      {recentes.length ? (
        <ul className="flex flex-col">{recentes.map(t => <LinhaTransacao key={t.id} t={t} acoes={false} />)}</ul>
      ) : (
        <p className={graficoVazio}>
          Nenhum lançamento neste mês. <button className={linkSeta} onClick={() => abrirModal('transacao')}>Adicionar o primeiro<Icone nome="seta-dir" /></button>
        </p>
      )}
    </section>
  );
}

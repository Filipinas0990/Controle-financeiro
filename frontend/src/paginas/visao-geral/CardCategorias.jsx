import { areaDisponivel } from '../../lib/areas.js';
import { useEstado } from '../../hooks/useEstado.js';
import { valorEfetivo } from '../../lib/calculos.js';
import { infoCategoria, COR_NEUTRA } from '../../lib/categorias.js';
import { fmt, fmtPct, pct } from '../../lib/formato.js';
import { rotuloMes, nomeMes } from '../../lib/datas.js';
import { verCategoria } from '../../lib/acoes.js';
import { card, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Ponto } from '../../componentes/Ponto.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { Rosca } from '../../graficos/Rosca.jsx';
import { LinhaDica, NotaDica } from '../../graficos/Dica.jsx';
import { graficoVazio } from '../../graficos/classes.js';

/* ------------------------------------------------------------------ *
 *  Para onde vai seu dinheiro (rosca por categoria)
 *
 *  As 5 maiores categorias, da maior para a menor; o resto vira "Outros".
 *  A cor é da categoria (não da posição), então não muda de um mês para outro.
 * ------------------------------------------------------------------ */

function fatiasDoMes(despesas, contexto) {
  const porCategoria = new Map();
  despesas.forEach(t => porCategoria.set(t.categoria || '', (porCategoria.get(t.categoria || '') || 0) + valorEfetivo(t)));

  const nomeadas = [...porCategoria].filter(([id]) => id && id !== 'outros').sort((a, b) => b[1] - a[1]);
  const principais = nomeadas.slice(0, 5);
  const dobradas = nomeadas.slice(5);
  const outros = (porCategoria.get('outros') || 0) + dobradas.reduce((a, [, v]) => a + v, 0);
  const semCategoria = porCategoria.get('') || 0;

  const fatias = principais.map(([id, valor]) => {
    const info = infoCategoria(id, contexto, 'saida');
    return { id, rotulo: info.rotulo, cor: info.cor, valor };
  });
  if (outros) fatias.push({
    id: dobradas.length ? '' : 'outros', rotulo: 'Outros', cor: COR_NEUTRA, valor: outros,
    inclui: dobradas.map(([id]) => infoCategoria(id, contexto, 'saida').rotulo),
  });
  if (semCategoria) fatias.push({ id: '__sem', rotulo: 'Sem categoria', cor: infoCategoria('').cor, valor: semCategoria });
  return fatias;
}

export function CardCategorias({ lista }) {
  const { contexto, mesSel } = useEstado();
  const despesas = lista.filter(t => t.tipo === 'saida' && t.status === 'pago');
  const total = despesas.reduce((a, t) => a + valorEfetivo(t), 0);

  const topo = (
    <TopoCard titulo="Para onde vai seu dinheiro?" sub="Despesas por categoria">
      {areaDisponivel('relatorios') && <a className={iconeBtn()} href="#/relatorios" title="Ver relatórios" aria-label="Ver relatórios"><Icone nome="relatorios" /></a>}
    </TopoCard>
  );

  if (!total) {
    return (
      <section className={card('categorias')}>
        {topo}
        <p className={graficoVazio}>Sem despesas pagas em {nomeMes(mesSel).toLowerCase()}.</p>
      </section>
    );
  }

  const fatias = fatiasDoMes(despesas, contexto).map(f => ({
    ...f,
    dica: (
      <>
        <strong>{f.rotulo}</strong>
        <LinhaDica cor={f.cor} rotulo={fmt(f.valor)} valor={fmtPct(pct(f.valor, total))} />
        {f.inclui?.length > 0 && <NotaDica>Inclui {f.inclui.join(', ')}</NotaDica>}
      </>
    ),
  }));

  return (
    <section className={card('categorias')}>
      {topo}
      <Rosca
        fatias={fatias}
        centro={{ rotulo: 'Total de despesas', valor: fmt(total) }}
        rotuloAria={`Despesas por categoria em ${rotuloMes(mesSel)}: ${fatias.map(f => `${f.rotulo} ${fmtPct(pct(f.valor, total))}`).join(', ')}`}
      />
      <ul className="grid grid-cols-1 gap-x-4.5 gap-y-0.5 sm:grid-cols-2">
        {fatias.map(f => (
          <li key={f.id || f.rotulo}>
            <button
              className="flex w-full items-center gap-2 rounded-md bg-transparent p-1.5 text-left text-xs cursor-pointer hover:bg-superficie-2"
              onClick={() => verCategoria(f.id)} title={`Ver lançamentos de ${f.rotulo}`}
            >
              <Ponto cor={f.cor} />
              <span className="min-w-0 flex-1 truncate">{f.rotulo}</span>
              <b className="font-bold tabular-nums">{fmtPct(Math.round(pct(f.valor, total)))}</b>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { useEstado } from '../../hooks/useEstado.js';
import { valorEfetivo } from '../../lib/calculos.js';
import { infoCategoria } from '../../lib/categorias.js';
import { fmt, fmtPct, pct } from '../../lib/formato.js';
import { tabela as classeTabela } from '../../estilos/classes.js';
import { BarrasHorizontais } from '../../graficos/BarrasHorizontais.jsx';
import { LinhaDica } from '../../graficos/Dica.jsx';
import { CardGrafico } from './CardGrafico.jsx';

/** Despesas por categoria no período, da maior para a menor. */
export function DespesasPorCategoria({ meses }) {
  const { contexto } = useEstado();
  const mapa = new Map();
  meses.forEach(m => m.transacoes.filter(t => t.tipo === 'saida').forEach(t => {
    mapa.set(t.categoria || '', (mapa.get(t.categoria || '') || 0) + valorEfetivo(t));
  }));
  const total = [...mapa.values()].reduce((a, v) => a + v, 0);
  const itens = [...mapa].sort((a, b) => b[1] - a[1]).map(([id, valor]) => {
    const info = infoCategoria(id, contexto, 'saida');
    return { rotulo: info.rotulo, cor: info.cor, valor };
  });

  return (
    <CardGrafico
      id="categorias" titulo="Despesas por categoria" sub="Soma do período, da maior para a menor"
      vazio={itens.length ? '' : 'Nenhuma despesa paga no período.'}
      tabela={
        <table className={classeTabela}>
          <thead><tr><th>Categoria</th><th>Total</th><th>% das despesas</th></tr></thead>
          <tbody>
            {itens.map(i => <tr key={i.rotulo}><td>{i.rotulo}</td><td>{fmt(i.valor)}</td><td>{fmtPct(pct(i.valor, total))}</td></tr>)}
          </tbody>
        </table>
      }
    >
      <BarrasHorizontais
        itens={itens}
        dicas={itens.map(i => (
          <>
            <strong>{i.rotulo}</strong>
            <LinhaDica cor={i.cor} rotulo={fmt(i.valor)} valor={fmtPct(pct(i.valor, total))} />
          </>
        ))}
      />
    </CardGrafico>
  );
}

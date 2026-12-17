import { valorEfetivo } from '../../lib/calculos.js';
import { COR_DESPESA, COR_NEUTRA } from '../../lib/categorias.js';
import { fmt, fmtPct, pct, plural } from '../../lib/formato.js';
import { abrirModal } from '../../lib/modais.js';
import { tabela as classeTabela } from '../../estilos/classes.js';
import { BarrasHorizontais } from '../../graficos/BarrasHorizontais.jsx';
import { LinhaDica, NotaDica } from '../../graficos/Dica.jsx';
import { CardGrafico } from './CardGrafico.jsx';
import { chaveDescricao } from './dados.js';

/** Maiores despesas agrupadas pela descrição; clicar abre os lançamentos. */
export function MaioresDespesas({ meses }) {
  const mapa = new Map();
  meses.forEach(m => m.transacoes.filter(t => t.tipo === 'saida').forEach(t => {
    const chave = chaveDescricao(t.descricao);
    const atual = mapa.get(chave) || { chave, rotulo: t.descricao.trim(), valor: 0, vezes: 0, lancamentos: [] };
    atual.valor += valorEfetivo(t);
    atual.vezes += 1;
    atual.lancamentos.push(t);
    mapa.set(chave, atual);
  }));
  const todas = [...mapa.values()].sort((a, b) => b.valor - a.valor);
  const total = todas.reduce((a, d) => a + d.valor, 0);
  const topo = todas.slice(0, 8).map(d => ({ ...d, cor: COR_DESPESA, clicavel: true }));
  const resto = todas.slice(8);
  if (resto.length) {
    topo.push({
      chave: '__outras', rotulo: `Outras (${resto.length})`, cor: COR_NEUTRA,
      valor: resto.reduce((a, d) => a + d.valor, 0), vezes: resto.reduce((a, d) => a + d.vezes, 0),
    });
  }

  const abrirLancamentos = (item) => {
    const lista = [...item.lancamentos].sort((a, b) => b.dataEf.localeCompare(a.dataEf));
    abrirModal('lancamentos', { lista });
  };

  return (
    <CardGrafico
      id="maiores" titulo="Maiores despesas" sub="Agrupadas pela descrição · clique para ver os lançamentos"
      vazio={topo.length ? '' : 'Nenhuma despesa paga no período.'}
      tabela={
        <table className={classeTabela}>
          <thead><tr><th>Descrição</th><th>Lançamentos</th><th>Total</th><th>% das despesas</th></tr></thead>
          <tbody>
            {topo.map(d => <tr key={d.chave}><td>{d.rotulo}</td><td>{d.vezes}</td><td>{fmt(d.valor)}</td><td>{fmtPct(pct(d.valor, total))}</td></tr>)}
          </tbody>
        </table>
      }
    >
      <BarrasHorizontais
        itens={topo}
        aoClicar={abrirLancamentos}
        dicas={topo.map(d => (
          <>
            <strong>{d.rotulo}</strong>
            <LinhaDica cor={d.cor} rotulo={fmt(d.valor)} valor={fmtPct(pct(d.valor, total))} />
            <NotaDica>{plural(d.vezes, 'lançamento', 'lançamentos')}</NotaDica>
          </>
        ))}
      />
    </CardGrafico>
  );
}

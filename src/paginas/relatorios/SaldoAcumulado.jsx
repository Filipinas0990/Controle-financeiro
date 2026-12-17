import { COR_RECEITA, COR_DESPESA } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { GraficoLinhas } from '../../graficos/GraficoLinhas.jsx';
import { LinhaDica, NotaDica } from '../../graficos/Dica.jsx';
import { CardGrafico, TabelaMeses } from './CardGrafico.jsx';
import { rotuloCurto } from './dados.js';

/** Saldo acumulado: soma do que sobrou (ou faltou) mês a mês no período. */
export function SaldoAcumulado({ meses }) {
  let soma = 0;
  const pontos = meses.map(m => ({ ...m, acumulado: +(soma += m.saldo).toFixed(2) }));
  const cor = soma < 0 ? COR_DESPESA : COR_RECEITA;
  const passo = Math.ceil(pontos.length / 12);

  return (
    <CardGrafico
      id="acumulado" titulo="Saldo acumulado" sub="Soma do que sobrou (ou faltou) mês a mês no período"
      vazio={pontos.length < 2 ? 'É preciso pelo menos dois meses no período.' : ''}
      tabela={<TabelaMeses meses={pontos} colunas={['Saldo do mês', 'Acumulado']}
                           celulas={p => [[fmt(p.saldo), p.saldo < 0], [fmt(p.acumulado), p.acumulado < 0]]} />}
    >
      <GraficoLinhas
        key={pontos.length}
        series={[{ nome: 'Saldo acumulado', cor, valores: pontos.map(p => p.acumulado), area: true }]}
        rotulosX={pontos.map((p, i) => rotuloCurto(p.chave, i, pontos))}
        marcasX={pontos.map((_, i) => i).filter(i => i % passo === 0 || i === pontos.length - 1)}
        rotuloAria="Saldo acumulado ao longo dos meses"
        dica={i => (
          <>
            <strong>{pontos[i].nome}</strong>
            <LinhaDica cor={cor} rotulo="Acumulado" valor={fmt(pontos[i].acumulado)} />
            <NotaDica>No mês: {fmt(pontos[i].saldo)}</NotaDica>
          </>
        )}
      />
    </CardGrafico>
  );
}

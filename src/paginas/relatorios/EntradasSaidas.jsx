import { COR_RECEITA, COR_DESPESA } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { ticksBonitos } from '../../graficos/escalas.js';
import { colunaCima } from '../../graficos/formas.js';
import { GradeY, AlvosColunas } from '../../graficos/Eixos.jsx';
import { Grafico } from '../../graficos/Grafico.jsx';
import { Legenda } from '../../graficos/Legenda.jsx';
import { LinhaDica } from '../../graficos/Dica.jsx';
import { G } from '../../graficos/classes.js';
import { CardGrafico, TabelaMeses } from './CardGrafico.jsx';
import { MARGENS, ALTURA, RotulosMeses } from './colunas.jsx';

/** Entradas e saídas por mês: duas colunas lado a lado. */
export function EntradasSaidas({ meses }) {
  return (
    <CardGrafico
      id="entradas-saidas" titulo="Entradas e saídas por mês" sub="Valores pagos e recebidos"
      legenda={<Legenda itens={[{ cor: COR_RECEITA, rotulo: 'Entradas' }, { cor: COR_DESPESA, rotulo: 'Saídas' }]} />}
      tabela={<TabelaMeses meses={meses} colunas={['Entradas', 'Saídas', 'Saldo']}
                           celulas={m => [fmt(m.entradas), fmt(m.saidas), [fmt(m.saldo), m.saldo < 0]]} />}
    >
      <Grafico desenhar={(W, dica) => {
        const { mE, mD, mT, mB } = MARGENS, H = ALTURA;
        const larg = W - mE - mD, alt = H - mT - mB;
        const ticks = ticksBonitos(Math.max(1, ...meses.map(m => Math.max(m.entradas, m.saidas))));
        const topo = ticks[ticks.length - 1];
        const y = v => mT + alt * (1 - v / topo);
        const banda = larg / meses.length;
        const bw = Math.max(3, Math.min(24, (banda - 8) / 2 - 1));
        const cx = i => mE + banda * i + banda / 2;

        return (
          <svg className={G.svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Entradas e saídas por mês">
            <GradeY marcas={ticks} y={y} W={W} mE={mE} mD={mD} />
            <line className={G.eixo} x1={mE} x2={W - mD} y1={mT + alt} y2={mT + alt} />
            {meses.map((m, i) => (
              <g key={m.chave}>
                <path d={colunaCima(cx(i) - bw - 1, y(m.entradas), bw, mT + alt - y(m.entradas))} fill={COR_RECEITA} />
                <path d={colunaCima(cx(i) + 1, y(m.saidas), bw, mT + alt - y(m.saidas))} fill={COR_DESPESA} />
              </g>
            ))}
            <RotulosMeses meses={meses} banda={banda} x={cx} H={H} />
            <AlvosColunas
              quantidade={meses.length} banda={banda} mE={mE} mT={mT} alt={alt} dica={dica}
              rotulo={i => `${meses[i].nome}: entradas ${fmt(meses[i].entradas)}, saídas ${fmt(meses[i].saidas)}`}
              conteudo={i => (
                <>
                  <strong>{meses[i].nome}</strong>
                  <LinhaDica cor={COR_RECEITA} rotulo="Entradas" valor={fmt(meses[i].entradas)} />
                  <LinhaDica cor={COR_DESPESA} rotulo="Saídas" valor={fmt(meses[i].saidas)} />
                  <LinhaDica total rotulo="Saldo" valor={fmt(meses[i].saldo)} />
                </>
              )}
            />
          </svg>
        );
      }} />
    </CardGrafico>
  );
}

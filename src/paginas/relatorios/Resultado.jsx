import { COR_RECEITA, COR_DESPESA } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { ticksBonitos, f } from '../../graficos/escalas.js';
import { colunaCima, colunaBaixo } from '../../graficos/formas.js';
import { GradeY, AlvosColunas } from '../../graficos/Eixos.jsx';
import { Grafico } from '../../graficos/Grafico.jsx';
import { Legenda } from '../../graficos/Legenda.jsx';
import { LinhaDica, NotaDica } from '../../graficos/Dica.jsx';
import { G } from '../../graficos/classes.js';
import { CardGrafico, TabelaMeses } from './CardGrafico.jsx';
import { MARGENS, ALTURA, RotulosMeses } from './colunas.jsx';

/** Resultado de cada mês: sobrou (acima do zero) ou faltou (abaixo). */
export function Resultado({ meses }) {
  return (
    <CardGrafico
      id="resultado" titulo="Resultado de cada mês" sub="Quanto sobrou (acima do zero) ou faltou (abaixo)"
      legenda={<Legenda itens={[{ cor: COR_RECEITA, rotulo: 'Sobrou' }, { cor: COR_DESPESA, rotulo: 'Faltou' }]} />}
      tabela={<TabelaMeses meses={meses} colunas={['Saldo', 'Situação']}
                           celulas={m => [[fmt(m.saldo), m.saldo < 0], m.saldo > 0 ? 'Sobrou' : m.saldo < 0 ? 'Faltou' : 'Zerado']} />}
    >
      <Grafico desenhar={(W, dica) => {
        const { mE, mD, mT, mB } = MARGENS, H = ALTURA;
        const larg = W - mE - mD, alt = H - mT - mB;
        const maxPos = Math.max(0, ...meses.map(m => m.saldo));
        const maxNeg = Math.max(0, ...meses.map(m => -m.saldo));
        const ticks  = ticksBonitos(Math.max(maxPos, maxNeg, 1));
        const passo  = ticks[1];
        // Cada lado do zero recebe só o espaço que os dados usam.
        const topoPos = maxPos > 0 ? Math.ceil(maxPos / passo - 1e-9) * passo : (maxNeg > 0 ? 0 : passo);
        const topoNeg = maxNeg > 0 ? Math.ceil(maxNeg / passo - 1e-9) * passo : 0;
        const escala = alt / (topoPos + topoNeg || passo);
        const yZero = mT + topoPos * escala;
        const y = v => yZero - v * escala;
        const marcas = [];
        for (let v = -topoNeg; v <= topoPos + passo * 1e-4; v += passo) marcas.push(+v.toFixed(6));
        const banda = larg / meses.length;
        const bw = Math.max(4, Math.min(24, banda - 12));
        const cx = i => mE + banda * i + banda / 2;

        return (
          <svg className={G.svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Quanto sobrou ou faltou em cada mês">
            <GradeY marcas={marcas} y={y} W={W} mE={mE} mD={mD} />
            {meses.map((m, i) => {
              const h = Math.abs(m.saldo) * escala, x = cx(i) - bw / 2;
              return m.saldo >= 0
                ? <path key={m.chave} d={colunaCima(x, yZero - h, bw, h)} fill={COR_RECEITA} />
                : <path key={m.chave} d={colunaBaixo(x, yZero, bw, h)} fill={COR_DESPESA} />;
            })}
            <line className={G.eixo} x1={mE} x2={W - mD} y1={f(yZero)} y2={f(yZero)} />
            <RotulosMeses meses={meses} banda={banda} x={cx} H={H} />
            <AlvosColunas
              quantidade={meses.length} banda={banda} mE={mE} mT={mT} alt={alt} dica={dica}
              rotulo={i => `${meses[i].nome}: ${meses[i].saldo >= 0 ? 'sobrou' : 'faltou'} ${fmt(Math.abs(meses[i].saldo))}`}
              conteudo={i => {
                const m = meses[i], sobrou = m.saldo >= 0;
                return (
                  <>
                    <strong>{m.nome}</strong>
                    <LinhaDica cor={sobrou ? COR_RECEITA : COR_DESPESA} rotulo={sobrou ? 'Sobrou' : 'Faltou'} valor={fmt(Math.abs(m.saldo))} />
                    <NotaDica>Entradas {fmt(m.entradas)} · saídas {fmt(m.saidas)}</NotaDica>
                  </>
                );
              }}
            />
          </svg>
        );
      }} />
    </CardGrafico>
  );
}

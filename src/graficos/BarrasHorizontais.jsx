import { fmt, fmtCompacto } from '../lib/formato.js';
import { f } from './escalas.js';
import { barraDireita, truncar } from './formas.js';
import { Grafico } from './Grafico.jsx';
import { G, alvo } from './classes.js';

/* ------------------------------------------------------------------ *
 *  Barras horizontais (ranking)
 *
 *  itens: [{ rotulo, valor, cor, clicavel? }]
 *  dicas[i]: conteúdo da dica · aoClicar(item): itens clicáveis abrem detalhes
 * ------------------------------------------------------------------ */

export function BarrasHorizontais({ itens, dicas, aoClicar }) {
  return (
    <Grafico desenhar={(W, d) => {
      const mE = Math.round(Math.min(190, Math.max(110, W * 0.32))), mD = 70, mT = 4;
      const linhaH = 34, barraH = 14;
      const H = mT + itens.length * linhaH + 4;
      const larg = W - mE - mD;
      const max = Math.max(...itens.map(i => i.valor));
      const caracteres = Math.floor((mE - 16) / 7);

      return (
        <svg className={G.svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Barras horizontais">
          {itens.map((item, i) => {
            const y = mT + i * linhaH, yb = y + (linhaH - barraH) / 2;
            const w = (item.valor / max) * larg;
            const abrir = item.clicavel && aoClicar ? () => aoClicar(item) : null;
            return (
              <g key={i}>
                <text className={G.rotulo} x={mE - 12} y={f(yb + barraH / 2 + 4)} textAnchor="end">{truncar(item.rotulo, caracteres)}</text>
                <rect className={G.trilho} x={mE} y={yb} width={f(larg)} height={barraH} rx={barraH / 2} />
                <path d={barraDireita(mE, yb, w, barraH, barraH / 2)} fill={item.cor} />
                <text className={G.valor} x={f(mE + larg + 10)} y={f(yb + barraH / 2 + 4)}>{fmtCompacto(item.valor)}</text>
                <rect
                  className={alvo(d.ativo === i, !!abrir)}
                  x="0" y={y} width={W} height={linhaH} tabIndex={0}
                  role={abrir ? 'button' : undefined}
                  aria-label={`${item.rotulo}: ${fmt(item.valor)}${abrir ? '. Abre os lançamentos' : ''}`}
                  onClick={abrir || undefined}
                  onKeyDown={abrir ? (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } }) : undefined}
                  {...d.alvo(i, dicas[i])}
                />
              </g>
            );
          })}
        </svg>
      );
    }} />
  );
}

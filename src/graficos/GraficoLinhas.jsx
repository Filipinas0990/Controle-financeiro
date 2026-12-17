import { useId, useRef } from 'react';
import { ticksBonitos, rotulosQueCabem, f } from './escalas.js';
import { GradeY, RotuloX } from './Eixos.jsx';
import { Grafico } from './Grafico.jsx';
import { G, TRACO_LINHA, TRACO_REF } from './classes.js';

/* ------------------------------------------------------------------ *
 *  Linhas (com área opcional) — cursor vertical + dica
 *
 *  series: [{ nome, cor, valores: (number|null)[], area?, referencia? }]
 *  Uma série de referência é tracejada, fina e cinza (meta, ritmo ideal).
 *  dica(i) devolve o conteúdo da dica do ponto i.
 * ------------------------------------------------------------------ */

export function GraficoLinhas({ series, rotulosX, marcasX, dica, rotuloAria, altura = 260, minimo = 0 }) {
  const idBase = useId();
  const svgRef = useRef(null);
  const ultimo = useRef(-1);   // ponto em que o teclado continua

  return (
    <Grafico desenhar={(W, d) => {
      const H = altura, mE = 54, mD = 24, mT = 14, mB = 32;
      const n = rotulosX.length;
      const larg = W - mE - mD, alt = H - mT - mB;

      const valores = series.flatMap(s => s.valores.filter(v => v != null));
      const maxAbs  = Math.max(1, ...valores.map(Math.abs));
      const ticks   = ticksBonitos(maxAbs, 4);
      const topo    = ticks[ticks.length - 1];
      const temNeg  = Math.min(minimo, ...valores) < 0;
      const piso    = temNeg ? -topo : 0;
      const marcas  = temNeg ? [...ticks.slice(1).map(t => -t).reverse(), ...ticks] : ticks;

      const x = i => mE + (n <= 1 ? larg / 2 : (i / (n - 1)) * larg);
      const y = v => mT + alt * (1 - (v - piso) / (topo - piso));
      const yBase = y(Math.max(piso, 0));
      // "01 dez", "jan/26": ~40px cada; no celular parte das marcas pedidas não cabe.
      const marcasVisiveis = rotulosQueCabem(marcasX, x, 44);

      const mostrar = (i) => {
        const j = Math.max(0, Math.min(n - 1, i));
        ultimo.current = j;
        d.mostrar(j, dica(j), x(j), mT);
      };
      const indiceEm = (clientX) => {
        const r = svgRef.current.getBoundingClientRect();
        const px = (clientX - r.left) * (W / r.width);
        return Math.round(((px - mE) / larg) * (n - 1));
      };
      const aoTeclar = (e) => {
        const passos = { ArrowLeft: -1, ArrowRight: 1, Home: -n, End: n };
        if (!(e.key in passos)) return;
        e.preventDefault();
        mostrar((ultimo.current < 0 ? n - 1 : ultimo.current) + passos[e.key]);
      };

      const desenhos = series.map((s, k) => {
        // Trechos contínuos (null interrompe a linha).
        const trechos = [];
        let atual = [];
        s.valores.forEach((v, i) => {
          if (v == null) { if (atual.length) trechos.push(atual); atual = []; }
          else atual.push([x(i), y(v)]);
        });
        if (atual.length) trechos.push(atual);
        if (!trechos.length) return null;

        const linha = trechos.map(t => t.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])},${f(p[1])}`).join(' ')).join(' ');
        if (s.referencia) return <path key={k} className={G.ref} d={linha} {...TRACO_REF} />;

        const idGradiente = `${idBase}-${k}`;
        const ultimoPonto = trechos[trechos.length - 1].at(-1);
        return (
          <g key={k}>
            {s.area && (
              <>
                <defs>
                  <linearGradient id={idGradiente} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={s.cor} stopOpacity="0.16" />
                    <stop offset="1" stopColor={s.cor} stopOpacity="0" />
                  </linearGradient>
                </defs>
                {trechos.map((t, i) => (
                  <path key={i} fill={`url(#${idGradiente})`}
                        d={`M${f(t[0][0])},${f(yBase)} ${t.map(p => `L${f(p[0])},${f(p[1])}`).join(' ')} L${f(t[t.length - 1][0])},${f(yBase)} Z`} />
                ))}
              </>
            )}
            <path className={G.linha} d={linha} stroke={s.cor} {...TRACO_LINHA} />
            <circle className={G.ponto} cx={f(ultimoPonto[0])} cy={f(ultimoPonto[1])} r="4" fill={s.cor} />
          </g>
        );
      });

      const foco = d.ativo;
      return (
        <svg ref={svgRef} className={G.svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" tabIndex={0}
             aria-label={`${rotuloAria}. Use as setas para percorrer os pontos.`}
             onFocus={() => mostrar(ultimo.current < 0 ? n - 1 : ultimo.current)} onBlur={d.esconder} onKeyDown={aoTeclar}>
          <GradeY marcas={marcas} y={y} W={W} mE={mE} mD={mD} />
          <line className={G.eixo} x1={mE} x2={W - mD} y1={f(yBase)} y2={f(yBase)} />
          {desenhos}
          {foco != null && (
            <>
              <line className={G.cruz} x1={x(foco)} x2={x(foco)} y1={mT} y2={mT + alt} />
              {series.map((s, k) => !s.referencia && s.valores[foco] != null && (
                <circle key={k} className={G.ponto} r="4.5" fill={s.cor} cx={x(foco)} cy={y(s.valores[foco])} />
              ))}
            </>
          )}
          {marcasVisiveis.map(i => <RotuloX key={i} x={x(i)} H={H}>{rotulosX[i]}</RotuloX>)}
          {/* touch-pan-y: arrastar o dedo na horizontal percorre os pontos; na vertical, rola a página. */}
          <rect className={`${G.captura} touch-pan-y`} x={mE - 8} y={mT} width={larg + 16} height={alt}
                onMouseMove={e => mostrar(indiceEm(e.clientX))} onMouseLeave={d.esconder}
                onTouchStart={e => mostrar(indiceEm(e.touches[0].clientX))}
                onTouchMove={e => mostrar(indiceEm(e.touches[0].clientX))} />
        </svg>
      );
    }} />
  );
}

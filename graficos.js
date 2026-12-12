import { esc, fmtCompacto } from './core.js';

/* ------------------------------------------------------------------ *
 *  Gráficos em SVG puro
 *
 *  Cada gráfico é desenhado na largura real do contêiner (texto sempre
 *  no tamanho certo) e redesenhado quando a largura muda.
 * ------------------------------------------------------------------ */

let observadores = [];

/** Chamado antes de trocar o conteúdo da página: solta os observadores antigos. */
export function limparGraficos() {
  observadores.forEach(o => o.disconnect());
  observadores = [];
}

/**
 * desenhar(largura) → { svg, ligar?(contêiner) }
 */
export function montar(container, desenhar) {
  if (!container) return;
  let largura = 0;
  const render = () => {
    const w = Math.round(container.clientWidth);
    if (!w || Math.abs(w - largura) < 2) return;
    largura = w;
    const r = desenhar(w);
    container.innerHTML = `${r.svg}<div class="tip" hidden></div>`;
    r.ligar?.(container);
  };
  render();
  const obs = new ResizeObserver(render);
  obs.observe(container);
  observadores.push(obs);
}

/* ------------------------------------------------------------------ *
 *  Escalas
 * ------------------------------------------------------------------ */

/** Passo "redondo" (1/2/2,5/5 × 10ⁿ) para uma escala que precisa cobrir `max`. */
export function passoBonito(max, alvo = 4) {
  if (!(max > 0)) return 1;
  const bruto = max / alvo;
  const mag   = Math.pow(10, Math.floor(Math.log10(bruto)));
  const norm  = bruto / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
}

/** Ticks de 0 até o primeiro múltiplo do passo que cobre `max`. */
export function ticksBonitos(max, alvo = 4) {
  if (!(max > 0)) return [0, 1];
  const passo = passoBonito(max, alvo);
  const topo  = Math.ceil(max / passo - 1e-9) * passo;
  const ticks = [];
  for (let v = 0; v <= topo + passo * 1e-4; v += passo) ticks.push(+v.toFixed(6));
  return ticks;
}

/* ------------------------------------------------------------------ *
 *  Formas
 * ------------------------------------------------------------------ */

/** Coluna: topo arredondado (4px), base reta na linha de base. */
export function colunaCima(x, y, w, h, r = 4) {
  if (h <= 0.5) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

/** Coluna que desce a partir da linha de base (valores negativos). */
export function colunaBaixo(x, y, w, h, r = 4) {
  if (h <= 0.5) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y} L${x},${y + h - rr} Q${x},${y + h} ${x + rr},${y + h} L${x + w - rr},${y + h} Q${x + w},${y + h} ${x + w},${y + h - rr} L${x + w},${y} Z`;
}

/** Barra horizontal: ponta direita arredondada, início reto. */
export function barraDireita(x, y, w, h, r = 4) {
  if (w <= 0.5) return '';
  const rr = Math.min(r, h / 2, w);
  return `M${x},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h - rr} Q${x + w},${y + h} ${x + w - rr},${y + h} L${x},${y + h} Z`;
}

export function truncar(texto, max) {
  const t = String(texto);
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/* ------------------------------------------------------------------ *
 *  Dicas (tooltip) — complementam; o valor também está na tabela
 * ------------------------------------------------------------------ */

function posicionarDica(tip, container, html, xCentro, yTopo) {
  tip.innerHTML = html;
  tip.hidden = false;
  const largura = tip.offsetWidth;
  const maxX    = container.clientWidth - largura - 4;
  let x = xCentro + 14;
  if (x > maxX) x = xCentro - largura - 14;
  tip.style.left = `${Math.max(4, x)}px`;
  tip.style.top  = `${Math.max(4, yTopo)}px`;
}

/** Elementos com data-i mostram dicas[i] ao passar o mouse ou focar. */
export function ligarDicas(container, dicas) {
  const tip = container.querySelector('.tip');
  if (!tip) return;
  const alvos = container.querySelectorAll('[data-i]');
  alvos.forEach(alvo => {
    const mostrar = () => {
      const html = dicas[Number(alvo.dataset.i)];
      if (!html) return;
      const caixa = alvo.getBoundingClientRect();
      const base  = container.getBoundingClientRect();
      container.classList.add('grafico--foco');
      alvo.classList.add('ativo');
      posicionarDica(tip, container, html, caixa.left + caixa.width / 2 - base.left, caixa.top - base.top);
    };
    const esconder = () => {
      tip.hidden = true;
      alvo.classList.remove('ativo');
      container.classList.remove('grafico--foco');
    };
    alvo.addEventListener('mouseenter', mostrar);
    alvo.addEventListener('focus', mostrar);
    alvo.addEventListener('mouseleave', esconder);
    alvo.addEventListener('blur', esconder);
  });
}

/* ------------------------------------------------------------------ *
 *  Linhas (com área opcional) — cursor vertical + dica
 *
 *  series: [{ nome, cor, valores: (number|null)[], area?, referencia? }]
 *  Uma série de referência é tracejada, fina e cinza (meta, ritmo ideal).
 * ------------------------------------------------------------------ */

let idGradiente = 0;

export function graficoLinhas({ series, rotulosX, marcasX, dica, rotuloAria, altura = 260, minimo = 0 }) {
  return (W) => {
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
    const f = v => v.toFixed(1);

    const grade = marcas.map(t => `
      <line class="g-grade${t === 0 ? ' g-grade--zero' : ''}" x1="${mE}" x2="${W - mD}" y1="${f(y(t))}" y2="${f(y(t))}"/>
      <text class="g-tick" x="${mE - 10}" y="${f(y(t) + 4)}" text-anchor="end">${fmtCompacto(t)}</text>`).join('');

    const rotulos = marcasX.map(i => `
      <text class="g-tick" x="${f(x(i))}" y="${H - 8}" text-anchor="middle">${esc(rotulosX[i])}</text>`).join('');

    const defs = [];
    const desenhos = series.map(s => {
      // Trechos contínuos (null interrompe a linha).
      const trechos = [];
      let atual = [];
      s.valores.forEach((v, i) => {
        if (v == null) { if (atual.length) trechos.push(atual); atual = []; }
        else atual.push([x(i), y(v)]);
      });
      if (atual.length) trechos.push(atual);
      if (!trechos.length) return '';

      const linha = trechos.map(t => t.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])},${f(p[1])}`).join(' ')).join(' ');
      let area = '';
      if (s.area) {
        const id = `grad-${++idGradiente}`;
        defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${s.cor}" stop-opacity="0.16"/><stop offset="1" stop-color="${s.cor}" stop-opacity="0"/></linearGradient>`);
        const base = y(Math.max(piso, 0));
        area = trechos.map(t => `<path d="M${f(t[0][0])},${f(base)} ${t.map(p => `L${f(p[0])},${f(p[1])}`).join(' ')} L${f(t[t.length - 1][0])},${f(base)} Z" fill="url(#${id})"/>`).join('');
      }
      if (s.referencia) return `<path class="g-ref" d="${linha}"/>`;

      const ultimo = trechos[trechos.length - 1].at(-1);
      return `${area}
        <path class="g-linha" d="${linha}" stroke="${s.cor}"/>
        <circle class="g-ponto" cx="${f(ultimo[0])}" cy="${f(ultimo[1])}" r="4" fill="${s.cor}"/>`;
    }).join('');

    const focos = series.map(s => s.referencia ? '' : `<circle class="g-ponto g-foco" r="4.5" fill="${s.cor}" visibility="hidden"/>`).join('');

    const svg = `
      <svg class="g-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" tabindex="0"
           aria-label="${esc(rotuloAria)}. Use as setas para percorrer os pontos.">
        <defs>${defs.join('')}</defs>
        ${grade}
        <line class="g-eixo" x1="${mE}" x2="${W - mD}" y1="${f(y(Math.max(piso, 0)))}" y2="${f(y(Math.max(piso, 0)))}"/>
        ${desenhos}
        <line class="g-cruz" x1="0" x2="0" y1="${mT}" y2="${mT + alt}" visibility="hidden"/>
        ${focos}
        ${rotulos}
        <rect class="g-captura" x="${mE - 8}" y="${mT}" width="${larg + 16}" height="${alt}"/>
      </svg>`;

    function ligar(container) {
      const el   = container.querySelector('svg');
      const tip  = container.querySelector('.tip');
      const cruz = el.querySelector('.g-cruz');
      const pontos = [...el.querySelectorAll('.g-foco')];
      const visiveis = series.filter(s => !s.referencia);
      let atual = -1;

      const mostrar = (i) => {
        atual = Math.max(0, Math.min(n - 1, i));
        const cx = x(atual);
        cruz.setAttribute('x1', cx); cruz.setAttribute('x2', cx);
        cruz.setAttribute('visibility', 'visible');
        visiveis.forEach((s, k) => {
          const v = s.valores[atual];
          pontos[k].setAttribute('visibility', v == null ? 'hidden' : 'visible');
          if (v != null) { pontos[k].setAttribute('cx', cx); pontos[k].setAttribute('cy', y(v)); }
        });
        posicionarDica(tip, container, dica(atual), cx, mT);
      };
      const esconder = () => {
        tip.hidden = true;
        cruz.setAttribute('visibility', 'hidden');
        pontos.forEach(p => p.setAttribute('visibility', 'hidden'));
      };
      const indiceEm = (clientX) => {
        const r = el.getBoundingClientRect();
        const px = (clientX - r.left) * (W / r.width);
        return Math.round(((px - mE) / larg) * (n - 1));
      };

      const captura = el.querySelector('.g-captura');
      captura.addEventListener('mousemove', e => mostrar(indiceEm(e.clientX)));
      captura.addEventListener('mouseleave', esconder);
      captura.addEventListener('touchstart', e => mostrar(indiceEm(e.touches[0].clientX)), { passive: true });
      captura.addEventListener('touchmove',  e => mostrar(indiceEm(e.touches[0].clientX)), { passive: true });
      el.addEventListener('focus', () => mostrar(atual < 0 ? n - 1 : atual));
      el.addEventListener('blur', esconder);
      el.addEventListener('keydown', e => {
        const passos = { ArrowLeft: -1, ArrowRight: 1, Home: -n, End: n };
        if (!(e.key in passos)) return;
        e.preventDefault();
        mostrar((atual < 0 ? n - 1 : atual) + passos[e.key]);
      });
    }

    return { svg, ligar };
  };
}

/* ------------------------------------------------------------------ *
 *  Rosca — fatias separadas por 2px de superfície; o centro é HTML
 *
 *  fatias: [{ rotulo, valor, cor, dica }]
 * ------------------------------------------------------------------ */

export function rosca({ fatias, tamanho = 188, espessura = 26, centro, rotuloAria }) {
  const total = fatias.reduce((a, s) => a + s.valor, 0);
  const c = tamanho / 2, r = (tamanho - espessura) / 2;
  const folga = fatias.length > 1 ? 2.5 / r : 0;
  let angulo = -Math.PI / 2;

  const arcos = fatias.map((s, i) => {
    const varredura = (s.valor / total) * Math.PI * 2;
    const comum = `class="g-fatia" stroke="${s.cor}" stroke-width="${espessura}" fill="none" data-i="${i}" tabindex="0" aria-label="${esc(s.rotulo)}"`;
    if (fatias.length === 1) return `<circle cx="${c}" cy="${c}" r="${r}" ${comum}/>`;
    const a0 = angulo + folga / 2, a1 = angulo + varredura - folga / 2;
    angulo += varredura;
    if (a1 <= a0) return '';
    const p = a => `${(c + r * Math.cos(a)).toFixed(2)},${(c + r * Math.sin(a)).toFixed(2)}`;
    return `<path d="M${p(a0)} A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}" ${comum}/>`;
  }).join('');

  return `
    <div class="rosca grafico" style="--tamanho:${tamanho}px">
      <svg viewBox="0 0 ${tamanho} ${tamanho}" width="${tamanho}" height="${tamanho}" role="img" aria-label="${esc(rotuloAria)}">${arcos}</svg>
      <div class="rosca__centro"><span>${esc(centro.rotulo)}</span><strong>${esc(centro.valor)}</strong></div>
      <div class="tip" hidden></div>
    </div>`;
}

/* ------------------------------------------------------------------ *
 *  Legenda (identidade nunca fica só na cor)
 * ------------------------------------------------------------------ */

export function legenda(itens) {
  return `<div class="legenda">${itens.map(i => `
    <span class="legenda__item"><i class="legenda__marca${i.tracejado ? ' legenda__marca--linha' : ''}${i.clara ? ' legenda__marca--clara' : ''}" style="--cor:${i.cor}"></i>${esc(i.rotulo)}</span>`).join('')}
  </div>`;
}

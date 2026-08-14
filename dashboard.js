import { supabase, estado, fmt } from './script.js';

/* ------------------------------------------------------------------ *
 *  Estado local do dashboard
 * ------------------------------------------------------------------ */

const dash = {
  meses:      [],     // [{ id, nome, ordem, entradas, saidas, saldo, transacoes: [] }]
  carregado:  false,
  carregando: false,
  periodo:    12,     // 6 | 12 | 0 (0 = tudo)
  tabelas:    {},     // id do gráfico -> visível?
};

/* ------------------------------------------------------------------ *
 *  Utilitários
 * ------------------------------------------------------------------ */

function esc(texto) {
  return String(texto).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Valor efetivo: mesma regra usada no resto do app (restante quando houver abatimento).
function valorEfetivo(t) {
  return Number(t.valor_restante ?? t.valor);
}

function fmtCompacto(v) {
  const abs = Math.abs(v);
  if (abs >= 1e6) return (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'M';
  if (abs >= 1e3) return (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k';
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

function pct(parte, total) {
  if (!total) return 0;
  return +((parte / total) * 100).toFixed(1);
}

const MESES_PT = {
  janeiro: 1, jan: 1, fevereiro: 2, fev: 2, marco: 3, mar: 3, abril: 4, abr: 4,
  maio: 5, mai: 5, junho: 6, jun: 6, julho: 7, jul: 7, agosto: 8, ago: 8,
  setembro: 9, set: 9, outubro: 10, out: 10, novembro: 11, nov: 11,
  dezembro: 12, dez: 12,
};

function semAcento(texto) {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Tenta extrair uma chave cronológica (ano * 12 + mês) do nome do mês.
 * Reconhece "Janeiro 2025", "jan/25", "03/2025", "2025-01".
 * Devolve null quando não dá pra interpretar — aí o fallback é a data de criação.
 */
function chaveTemporal(nome) {
  const limpo = semAcento(String(nome).toLowerCase());

  const porExtenso = limpo.match(/([a-z]{3,9})\s*[\/\-\s]?\s*(\d{2,4})?/);
  if (porExtenso && MESES_PT[porExtenso[1]]) {
    const mes = MESES_PT[porExtenso[1]];
    let ano = porExtenso[2] ? parseInt(porExtenso[2], 10) : null;
    if (ano === null) return null;
    if (ano < 100) ano += 2000;
    return ano * 12 + mes;
  }

  const numerico = limpo.match(/(\d{1,2})\s*[\/\-]\s*(\d{4})/);
  if (numerico) return parseInt(numerico[2], 10) * 12 + parseInt(numerico[1], 10);

  const iso = limpo.match(/(\d{4})\s*[\/\-]\s*(\d{1,2})/);
  if (iso) return parseInt(iso[1], 10) * 12 + parseInt(iso[2], 10);

  return null;
}

/* ------------------------------------------------------------------ *
 *  Carga de dados
 * ------------------------------------------------------------------ */

/**
 * Duas consultas para o período inteiro — antes era 1 + 2N (uma por mês, mais
 * config). Os totais já vêm somados pela view; as transações vêm de uma vez e
 * são agrupadas por mês aqui. O RLS limita tudo ao usuário logado.
 */
async function carregarDados() {
  const [resMeses, resTransacoes] = await Promise.all([
    supabase.from('meses_resumo').select('*'),
    supabase.from('transacoes').select('*'),
  ]);
  if (resMeses.error)      throw resMeses.error;
  if (resTransacoes.error) throw resTransacoes.error;

  const porMes = new Map();
  (resTransacoes.data || []).forEach(t => {
    if (!porMes.has(t.mes_id)) porMes.set(t.mes_id, []);
    porMes.get(t.mes_id).push(t);
  });

  const meses = (resMeses.data || []).map(m => ({
    id:         m.id,
    nome:       m.nome || 'Sem nome',
    criadoEm:   m.criado_em || '',
    chave:      chaveTemporal(m.nome || ''),
    transacoes: porMes.get(m.id) || [],
    metaRenda:  m.meta_renda ? Number(m.meta_renda) : null,
    entradas:   Number(m.entradas),
    saidas:     Number(m.saidas),
    saldo:      Number(m.saldo),
  }));

  // Cronológico quando o nome permite; senão, ordem de criação.
  const temChave = meses.filter(m => m.chave !== null).sort((a, b) => a.chave - b.chave);
  const semChave = meses.filter(m => m.chave === null).sort((a, b) => String(a.criadoEm).localeCompare(String(b.criadoEm)));
  dash.meses     = [...semChave, ...temChave];
  dash.carregado = true;
}

function mesesDoPeriodo() {
  if (!dash.periodo) return dash.meses;
  return dash.meses.slice(-dash.periodo);
}

/** Janela de mesmo tamanho imediatamente anterior à exibida — base das comparações. */
function mesesPeriodoAnterior() {
  if (!dash.periodo) return [];
  const fim = Math.max(0, dash.meses.length - dash.periodo);
  return dash.meses.slice(Math.max(0, fim - dash.periodo), fim);
}

/* ------------------------------------------------------------------ *
 *  Agregações
 * ------------------------------------------------------------------ */

function agregar(meses) {
  const entradas = meses.reduce((a, m) => a + m.entradas, 0);
  const saidas   = meses.reduce((a, m) => a + m.saidas, 0);
  const comMovimento = meses.filter(m => m.entradas > 0 || m.saidas > 0);

  return {
    entradas,
    saidas,
    saldo:          entradas - saidas,
    positivos:      meses.filter(m => m.saldo > 0).length,
    negativos:      meses.filter(m => m.saldo < 0).length,
    mediaGastos:    comMovimento.length ? saidas / comMovimento.length : 0,
    mediaEntradas:  comMovimento.length ? entradas / comMovimento.length : 0,
    taxaPoupanca:   pct(entradas - saidas, entradas),
    comprometido:   pct(saidas, entradas),
    qtdMeses:       comMovimento.length,
  };
}

/**
 * Base da regra 50-30-20 por mês: a renda de referência configurada na tela de
 * lançamentos quando existe, senão as entradas do próprio mês.
 */
function baseDoMes(m) {
  return m.metaRenda || m.entradas || 0;
}

function agregarRegra(meses) {
  const comBase   = meses.filter(m => baseDoMes(m) > 0);
  const base      = comBase.reduce((a, m) => a + baseDoMes(m), 0);
  const gastos    = comBase.reduce((a, m) => a + m.saidas, 0);
  const semMeta   = comBase.filter(m => !m.metaRenda).length;
  const sobra     = base - gastos;
  const mesesMeta = comBase.filter(m => baseDoMes(m) - m.saidas >= baseDoMes(m) * 0.2).length;

  return {
    meses: comBase, base, gastos, semMeta, mesesMeta,
    sobra:      Math.max(0, sobra),
    pctGastos:  pct(gastos, base),
    pctSobra:   pct(Math.max(0, sobra), base),
    qtdMeses:   comBase.length,
  };
}

/** Agrupa as saídas por descrição normalizada, somando todos os meses do período. */
function despesasPorDescricao(meses) {
  const mapa = new Map();
  meses.forEach(m => {
    m.transacoes.filter(t => t.tipo === 'saida').forEach(t => {
      const chave = semAcento(String(t.descricao || 'Sem descrição').trim().toLowerCase());
      const atual = mapa.get(chave) || { chave, rotulo: String(t.descricao || 'Sem descrição').trim(), total: 0, ocorrencias: 0 };
      atual.total       += valorEfetivo(t);
      atual.ocorrencias += 1;
      mapa.set(chave, atual);
    });
  });
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}

/* ------------------------------------------------------------------ *
 *  Primitivas de gráfico (SVG puro)
 * ------------------------------------------------------------------ */

const VB_W = 760;

/** Passo "redondo" (1/2/5 × 10ⁿ) para uma escala que precisa cobrir `max`. */
function passoBonito(max, alvo = 4) {
  if (!(max > 0)) return 1;
  const bruto = max / alvo;
  const mag   = Math.pow(10, Math.floor(Math.log10(bruto)));
  const norm  = bruto / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
}

/** Ticks de 0 até o primeiro múltiplo do passo que cobre `max` — o topo nunca corta a maior marca. */
function ticksBonitos(max, alvo = 4) {
  if (!(max > 0)) return [0, 1];
  const passo = passoBonito(max, alvo);
  const topo  = Math.ceil(max / passo) * passo;
  const ticks = [];
  for (let v = 0; v <= topo + passo * 0.0001; v += passo) ticks.push(+v.toFixed(6));
  return ticks;
}

const ABREV_MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** Rótulo curto para o eixo x ("Set/24"). O nome completo fica no tooltip e na tabela. */
function rotuloCurto(mes, maxCaracteres = 10) {
  if (mes.chave === null) return truncar(mes.nome, maxCaracteres);
  let m   = mes.chave % 12;
  let ano = (mes.chave - m) / 12;
  if (m === 0) { m = 12; ano -= 1; }
  return `${ABREV_MES[m - 1]}/${String(ano).slice(-2)}`;
}

/** Barra vertical: topo arredondado (4px), base quadrada na linha de base. */
function barraVertical(x, y, w, h, r = 4) {
  if (h <= 0.5) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} `
       + `L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

/** Barra vertical invertida (cresce para baixo a partir da base). */
function barraVerticalBaixo(x, y, w, h, r = 4) {
  if (h <= 0.5) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y} L${x},${y + h - rr} Q${x},${y + h} ${x + rr},${y + h} `
       + `L${x + w - rr},${y + h} Q${x + w},${y + h} ${x + w},${y + h - rr} L${x + w},${y} Z`;
}

/** Barra horizontal: ponta direita arredondada (4px), início quadrado. */
function barraHorizontal(x, y, w, h, r = 4) {
  if (w <= 0.5) return '';
  const rr = Math.min(r, h / 2, w);
  return `M${x},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} `
       + `L${x + w},${y + h - rr} Q${x + w},${y + h} ${x + w - rr},${y + h} L${x},${y + h} Z`;
}

/**
 * Curva suave por interpolação cúbica monotônica (Fritsch–Carlson).
 * Diferente de um spline comum, ela nunca cria picos ou vales que os dados
 * não têm — num gráfico de dinheiro, inventar um vale seria mentir.
 */
function caminhoSuave(pts) {
  const n = pts.length;
  if (n < 2) return '';
  if (n === 2) return `M${pts[0].x},${pts[0].y} L${pts[1].x},${pts[1].y}`;

  const dx = [], inclinacao = [], m = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    inclinacao[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }
  m[0] = inclinacao[0];
  for (let i = 1; i < n - 1; i++) {
    if (inclinacao[i - 1] * inclinacao[i] <= 0) {
      m[i] = 0;                                   // ponto de virada: derivada zero
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      m[i] = (w1 + w2) / (w1 / inclinacao[i - 1] + w2 / inclinacao[i]);
    }
  }
  m[n - 1] = inclinacao[n - 2];

  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const c1x = pts[i].x + dx[i] / 3,     c1y = pts[i].y + m[i] * dx[i] / 3;
    const c2x = pts[i + 1].x - dx[i] / 3, c2y = pts[i + 1].y - m[i + 1] * dx[i] / 3;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${pts[i + 1].x.toFixed(1)},${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

/** Encurta rótulos longos para caber no eixo. */
function truncar(texto, max) {
  const t = String(texto);
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

/**
 * Casca de um card de gráfico: título, subtítulo, legenda, ação de tabela e o slot do SVG.
 * A tabela é a visão equivalente acessível — nenhum valor fica preso no tooltip.
 */
function cardGrafico({ id, titulo, subtitulo, legenda = '', svg, tabela }) {
  const visivel = !!dash.tabelas[id];
  return `
    <section class="graf-card" id="card-${id}">
      <div class="graf-card__topo">
        <div class="graf-card__textos">
          <h3 class="graf-card__titulo">${titulo}</h3>
          <p class="graf-card__sub">${subtitulo}</p>
        </div>
        <button class="graf-card__acao" onclick="alternarTabela('${id}')" aria-expanded="${visivel}">
          ${visivel ? '▤ Ocultar tabela' : '▤ Ver tabela'}
        </button>
      </div>
      ${legenda}
      <div class="graf-plot" data-graf="${id}">
        ${svg}
        <div class="graf-tooltip graf-tooltip--oculto" id="tip-${id}"></div>
      </div>
      <div class="graf-tabela ${visivel ? '' : 'graf-tabela--oculta'}">${tabela}</div>
    </section>`;
}

function legendaSeries(itens) {
  return `<div class="graf-legenda">${itens.map(i => `
    <span class="graf-legenda__item">
      <span class="graf-legenda__marca" style="background:${i.cor}"></span>${i.rotulo}
    </span>`).join('')}</div>`;
}

function tabelaVazia(mensagem) {
  return `<p class="graf-vazio">${mensagem}</p>`;
}

function svgVazio(mensagem) {
  return `<div class="graf-vazio graf-vazio--plot">${mensagem}</div>`;
}

/* ------------------------------------------------------------------ *
 *  Gráfico 1 — Entradas e saídas por mês (colunas agrupadas)
 * ------------------------------------------------------------------ */

function graficoEntradasSaidas(meses) {
  const id = 'entradas-saidas';
  const dados = meses.filter(m => m.entradas > 0 || m.saidas > 0);

  if (dados.length === 0) {
    return cardGrafico({
      id, titulo: 'Entradas e saídas por mês',
      subtitulo: 'Valores em R$',
      svg: svgVazio('Sem movimentação no período selecionado.'),
      tabela: tabelaVazia('Sem dados para listar.'),
    });
  }

  const H = 300, mEsq = 62, mDir = 20, mTopo = 20, mBase = 54;
  const larguraPlot = VB_W - mEsq - mDir;
  const alturaPlot  = H - mTopo - mBase;

  const maxValor = Math.max(...dados.map(m => Math.max(m.entradas, m.saidas)));
  const ticks    = ticksBonitos(maxValor);
  const topo     = ticks[ticks.length - 1];
  const yDe      = v => mTopo + alturaPlot - (v / topo) * alturaPlot;

  const banda    = larguraPlot / dados.length;
  const larguraBarra = Math.min(24, Math.max(6, (banda - 20) / 2));
  const GAP = 2; // gap de superfície entre as duas barras

  const grade = ticks.map(t => `
    <line class="graf-grade" x1="${mEsq}" y1="${yDe(t).toFixed(1)}" x2="${VB_W - mDir}" y2="${yDe(t).toFixed(1)}" />
    <text class="graf-tick" x="${mEsq - 10}" y="${(yDe(t) + 4).toFixed(1)}" text-anchor="end">${fmtCompacto(t)}</text>
  `).join('');

  const colunas = dados.map((m, i) => {
    const centro = mEsq + banda * i + banda / 2;
    const xEnt   = centro - larguraBarra - GAP / 2;
    const xSai   = centro + GAP / 2;
    const hEnt   = (m.entradas / topo) * alturaPlot;
    const hSai   = (m.saidas   / topo) * alturaPlot;
    return `
      <path class="graf-marca" d="${barraVertical(xEnt, yDe(m.entradas), larguraBarra, hEnt)}" fill="var(--cor-entrada)" />
      <path class="graf-marca" d="${barraVertical(xSai, yDe(m.saidas),   larguraBarra, hSai)}" fill="var(--cor-saida)" />`;
  }).join('');

  // Com bandas estreitas, rotula um mês sim outro não para os textos não colidirem.
  const passoRotulo = banda >= 42 ? 1 : banda >= 26 ? 2 : 3;
  const rotulosX = dados.map((m, i) => {
    if (i % passoRotulo !== 0 && i !== dados.length - 1) return '';
    const centro = mEsq + banda * i + banda / 2;
    return `<text class="graf-rotulo-x" x="${centro.toFixed(1)}" y="${H - mBase + 22}" text-anchor="middle">${esc(rotuloCurto(m, Math.floor(banda / 6)))}</text>`;
  }).join('');

  const alvos = dados.map((m, i) => `
    <rect class="graf-alvo" x="${(mEsq + banda * i).toFixed(1)}" y="${mTopo}" width="${banda.toFixed(1)}" height="${alturaPlot}"
          data-idx="${i}" tabindex="0" role="button"
          aria-label="${esc(m.nome)}: entradas ${fmt(m.entradas)}, saídas ${fmt(m.saidas)}" />`).join('');

  const svg = `
    <svg class="graf-svg" viewBox="0 0 ${VB_W} ${H}" role="img"
         aria-label="Colunas agrupadas de entradas e saídas por mês">
      ${grade}
      <line class="graf-eixo" x1="${mEsq}" y1="${mTopo + alturaPlot}" x2="${VB_W - mDir}" y2="${mTopo + alturaPlot}" />
      ${colunas}
      ${rotulosX}
      ${alvos}
    </svg>`;

  const tabela = `
    <table class="graf-tab">
      <thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>Saldo</th></tr></thead>
      <tbody>${dados.map(m => `
        <tr>
          <td>${esc(m.nome)}</td>
          <td>${fmt(m.entradas)}</td>
          <td>${fmt(m.saidas)}</td>
          <td class="${m.saldo < 0 ? 'neg' : 'pos'}">${fmt(m.saldo)}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;

  const card = cardGrafico({
    id,
    titulo:    'Entradas e saídas por mês',
    subtitulo: 'Valores em R$ · barras lado a lado por mês',
    legenda:   legendaSeries([
      { cor: 'var(--cor-entrada)', rotulo: '↑ Entradas' },
      { cor: 'var(--cor-saida)',   rotulo: '↓ Saídas' },
    ]),
    svg, tabela,
  });

  registrarTooltip(id, dados.map(m => `
    <strong>${esc(m.nome)}</strong>
    <span><i style="background:var(--cor-entrada)"></i>↑ Entradas <b>${fmt(m.entradas)}</b></span>
    <span><i style="background:var(--cor-saida)"></i>↓ Saídas <b>${fmt(m.saidas)}</b></span>
    <span class="tip-saldo">Saldo <b>${fmt(m.saldo)}</b></span>`));

  return card;
}

/* ------------------------------------------------------------------ *
 *  Gráfico 2 — Saldo acumulado (linha + área, série única)
 * ------------------------------------------------------------------ */

function graficoSaldoAcumulado(meses) {
  const id = 'saldo-acumulado';
  const dados = meses.filter(m => m.entradas > 0 || m.saidas > 0);

  if (dados.length < 2) {
    return cardGrafico({
      id, titulo: 'Saldo acumulado',
      subtitulo: 'Valores em R$',
      svg: svgVazio('É preciso pelo menos dois meses com movimentação.'),
      tabela: tabelaVazia('Sem dados para listar.'),
    });
  }

  let acumulado = 0;
  const pontos = dados.map(m => {
    acumulado += m.saldo;
    return { nome: m.nome, curto: rotuloCurto(m), valor: +acumulado.toFixed(2), doMes: m.saldo };
  });

  const H = 300, mEsq = 62, mDir = 62, mTopo = 24, mBase = 54;
  const larguraPlot = VB_W - mEsq - mDir;
  const alturaPlot  = H - mTopo - mBase;

  const valores = pontos.map(p => p.valor);
  const maxAbs  = Math.max(...valores.map(Math.abs), 1);
  const ticks   = ticksBonitos(maxAbs);
  const topo    = ticks[ticks.length - 1];
  const temNeg  = Math.min(...valores) < 0;
  const dMin    = temNeg ? -topo : 0;
  const yDe     = v => mTopo + alturaPlot - ((v - dMin) / (topo - dMin)) * alturaPlot;
  const xDe     = i => mEsq + (pontos.length === 1 ? larguraPlot / 2 : (larguraPlot / (pontos.length - 1)) * i);

  const ticksCompletos = temNeg ? [...ticks.slice(1).map(t => -t).reverse(), ...ticks] : ticks;
  const grade = ticksCompletos.map(t => `
    <line class="graf-grade" x1="${mEsq}" y1="${yDe(t).toFixed(1)}" x2="${VB_W - mDir}" y2="${yDe(t).toFixed(1)}" />
    <text class="graf-tick" x="${mEsq - 10}" y="${(yDe(t) + 4).toFixed(1)}" text-anchor="end">${fmtCompacto(t)}</text>
  `).join('');

  const linha = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${xDe(i).toFixed(1)},${yDe(p.valor).toFixed(1)}`).join(' ');
  const base  = yDe(Math.max(dMin, 0));
  const area  = `${linha} L${xDe(pontos.length - 1).toFixed(1)},${base.toFixed(1)} L${xDe(0).toFixed(1)},${base.toFixed(1)} Z`;

  const ultimo   = pontos[pontos.length - 1];
  const corSerie = ultimo.valor < 0 ? 'var(--cor-saida)' : 'var(--cor-entrada)';

  const marcadores = pontos.map((p, i) => `
    <circle class="graf-ponto" cx="${xDe(i).toFixed(1)}" cy="${yDe(p.valor).toFixed(1)}" r="4" fill="${corSerie}" />`).join('');

  // Rótulo direto apenas no ponto final — o eixo e o tooltip carregam o resto.
  const yFim = yDe(ultimo.valor);
  const rotuloFim = `
    <text class="graf-rotulo-fim" x="${(xDe(pontos.length - 1) + 10).toFixed(1)}" y="${(yFim + 4).toFixed(1)}">${fmtCompacto(ultimo.valor)}</text>`;

  const passoRotulo = larguraPlot / Math.max(1, pontos.length - 1) >= 46 ? 1 : 2;
  const rotulosX = pontos.map((p, i) => {
    if (i % passoRotulo !== 0 && i !== pontos.length - 1) return '';
    return `<text class="graf-rotulo-x" x="${xDe(i).toFixed(1)}" y="${H - mBase + 22}" text-anchor="middle">${esc(p.curto)}</text>`;
  }).join('');

  const passo = larguraPlot / Math.max(1, pontos.length - 1);
  const alvos = pontos.map((p, i) => `
    <rect class="graf-alvo" x="${(xDe(i) - passo / 2).toFixed(1)}" y="${mTopo}" width="${passo.toFixed(1)}" height="${alturaPlot}"
          data-idx="${i}" tabindex="0" role="button"
          aria-label="${esc(p.nome)}: saldo acumulado ${fmt(p.valor)}" />`).join('');

  const svg = `
    <svg class="graf-svg" viewBox="0 0 ${VB_W} ${H}" role="img"
         aria-label="Linha do saldo acumulado ao longo dos meses">
      ${grade}
      ${temNeg ? `<line class="graf-eixo" x1="${mEsq}" y1="${yDe(0).toFixed(1)}" x2="${VB_W - mDir}" y2="${yDe(0).toFixed(1)}" />` : ''}
      <path d="${area}" fill="${corSerie}" opacity="0.10" />
      <path d="${linha}" fill="none" stroke="${corSerie}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      ${marcadores}
      ${rotuloFim}
      ${rotulosX}
      ${alvos}
    </svg>`;

  const tabela = `
    <table class="graf-tab">
      <thead><tr><th>Mês</th><th>Saldo do mês</th><th>Acumulado</th></tr></thead>
      <tbody>${pontos.map(p => `
        <tr>
          <td>${esc(p.nome)}</td>
          <td class="${p.doMes < 0 ? 'neg' : 'pos'}">${fmt(p.doMes)}</td>
          <td class="${p.valor < 0 ? 'neg' : 'pos'}">${fmt(p.valor)}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;

  const card = cardGrafico({
    id,
    titulo:    'Saldo acumulado',
    subtitulo: 'Soma progressiva dos saldos mensais · valores em R$',
    svg, tabela,
  });

  registrarTooltip(id, pontos.map(p => `
    <strong>${esc(p.nome)}</strong>
    <span class="tip-saldo">Acumulado <b>${fmt(p.valor)}</b></span>
    <span class="tip-saldo">No mês <b>${fmt(p.doMes)}</b></span>`));

  return card;
}

/* ------------------------------------------------------------------ *
 *  Gráfico 3 — Saldo por mês (colunas divergentes em torno do zero)
 * ------------------------------------------------------------------ */

function graficoSaldoMensal(meses) {
  const id = 'saldo-mensal';
  const dados = meses.filter(m => m.entradas > 0 || m.saidas > 0);

  if (dados.length === 0) {
    return cardGrafico({
      id, titulo: 'Resultado de cada mês',
      subtitulo: 'Valores em R$',
      svg: svgVazio('Sem movimentação no período selecionado.'),
      tabela: tabelaVazia('Sem dados para listar.'),
    });
  }

  const H = 280, mEsq = 62, mDir = 20, mTopo = 20, mBase = 54;
  const larguraPlot = VB_W - mEsq - mDir;
  const alturaPlot  = H - mTopo - mBase;

  // Escala divergente assimétrica: cada lado do zero recebe só o espaço que os dados usam.
  const maxPos = Math.max(0, ...dados.map(m =>  m.saldo));
  const maxNeg = Math.max(0, ...dados.map(m => -m.saldo));
  const passo  = passoBonito(Math.max(maxPos, maxNeg, 1));
  const topoPos = Math.max(maxPos > 0 ? Math.ceil(maxPos / passo) * passo : 0, maxNeg > 0 ? 0 : passo);
  const topoNeg = maxNeg > 0 ? Math.ceil(maxNeg / passo) * passo : 0;
  const amplitude = topoPos + topoNeg || passo;

  const escala = alturaPlot / amplitude;
  const yZero  = mTopo + topoPos * escala;

  const ticksCompletos = [];
  for (let v = -topoNeg; v <= topoPos + passo * 0.0001; v += passo) ticksCompletos.push(+v.toFixed(6));
  const grade = ticksCompletos.map(t => {
    const y = yZero - t * escala;
    return `
      <line class="graf-grade" x1="${mEsq}" y1="${y.toFixed(1)}" x2="${VB_W - mDir}" y2="${y.toFixed(1)}" />
      <text class="graf-tick" x="${mEsq - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end">${fmtCompacto(t)}</text>`;
  }).join('');

  const banda = larguraPlot / dados.length;
  const larguraBarra = Math.min(24, Math.max(6, banda - 16));

  const colunas = dados.map((m, i) => {
    const x = mEsq + banda * i + (banda - larguraBarra) / 2;
    const h = Math.abs(m.saldo) * escala;
    const positivo = m.saldo >= 0;
    const d = positivo
      ? barraVertical(x, yZero - h, larguraBarra, h)
      : barraVerticalBaixo(x, yZero, larguraBarra, h);
    return `<path class="graf-marca" d="${d}" fill="${positivo ? 'var(--cor-entrada)' : 'var(--cor-saida)'}" />`;
  }).join('');

  // Com bandas estreitas, rotula um mês sim outro não para os textos não colidirem.
  const passoRotulo = banda >= 42 ? 1 : banda >= 26 ? 2 : 3;
  const rotulosX = dados.map((m, i) => {
    if (i % passoRotulo !== 0 && i !== dados.length - 1) return '';
    const centro = mEsq + banda * i + banda / 2;
    return `<text class="graf-rotulo-x" x="${centro.toFixed(1)}" y="${H - mBase + 22}" text-anchor="middle">${esc(rotuloCurto(m, Math.floor(banda / 6)))}</text>`;
  }).join('');

  const alvos = dados.map((m, i) => `
    <rect class="graf-alvo" x="${(mEsq + banda * i).toFixed(1)}" y="${mTopo}" width="${banda.toFixed(1)}" height="${alturaPlot}"
          data-idx="${i}" tabindex="0" role="button"
          aria-label="${esc(m.nome)}: saldo ${fmt(m.saldo)}" />`).join('');

  const svg = `
    <svg class="graf-svg" viewBox="0 0 ${VB_W} ${H}" role="img"
         aria-label="Colunas do saldo de cada mês, acima ou abaixo do zero">
      ${grade}
      ${colunas}
      <line class="graf-eixo" x1="${mEsq}" y1="${yZero}" x2="${VB_W - mDir}" y2="${yZero}" />
      ${rotulosX}
      ${alvos}
    </svg>`;

  const tabela = `
    <table class="graf-tab">
      <thead><tr><th>Mês</th><th>Saldo</th><th>Situação</th></tr></thead>
      <tbody>${dados.map(m => `
        <tr>
          <td>${esc(m.nome)}</td>
          <td class="${m.saldo < 0 ? 'neg' : 'pos'}">${fmt(m.saldo)}</td>
          <td>${m.saldo > 0 ? '↑ Sobrou' : m.saldo < 0 ? '↓ Faltou' : '— Zerado'}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;

  const card = cardGrafico({
    id,
    titulo:    'Resultado de cada mês',
    subtitulo: 'Quanto sobrou (↑) ou faltou (↓) por mês · valores em R$',
    legenda:   legendaSeries([
      { cor: 'var(--cor-entrada)', rotulo: '↑ Sobrou' },
      { cor: 'var(--cor-saida)',   rotulo: '↓ Faltou' },
    ]),
    svg, tabela,
  });

  registrarTooltip(id, dados.map(m => `
    <strong>${esc(m.nome)}</strong>
    <span class="tip-saldo">${m.saldo >= 0 ? '↑ Sobrou' : '↓ Faltou'} <b>${fmt(Math.abs(m.saldo))}</b></span>
    <span><i style="background:var(--cor-entrada)"></i>Entradas <b>${fmt(m.entradas)}</b></span>
    <span><i style="background:var(--cor-saida)"></i>Saídas <b>${fmt(m.saidas)}</b></span>`));

  return card;
}

/* ------------------------------------------------------------------ *
 *  Gráfico — Ritmo de gastos do mês corrente (curva acumulada)
 *  A linha tracejada é o ritmo que fecharia o mês exatamente na renda.
 *  Curva acima dela = gastando rápido demais.
 * ------------------------------------------------------------------ */

function graficoRitmoDoMes() {
  const id  = 'ritmo-mes';
  const mes = dash.meses.find(m => m.chave === chaveCorrente());
  if (!mes) return '';

  const hoje      = new Date();
  const diaHoje   = hoje.getDate();
  const diasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();

  // Soma as saídas por dia do mês, pela data de lançamento.
  const porDia = new Array(diasNoMes + 1).fill(0);
  mes.transacoes.filter(t => t.tipo === 'saida').forEach(t => {
    const d = t.criado_em ? new Date(t.criado_em).getDate() : 1;
    porDia[Math.min(Math.max(d, 1), diasNoMes)] += valorEfetivo(t);
  });

  const acumulado = [];
  let soma = 0;
  for (let d = 1; d <= diaHoje; d++) { soma += porDia[d]; acumulado.push({ dia: d, valor: +soma.toFixed(2) }); }

  if (soma === 0) {
    return cardGrafico({
      id, titulo: `Ritmo de gastos · ${esc(mes.nome)}`,
      subtitulo: 'Valores em R$',
      svg: svgVazio('Nenhuma saída lançada neste mês ainda.'),
      tabela: tabelaVazia('Sem dados para listar.'),
    });
  }

  const base = mes.metaRenda || mes.entradas || 0;
  const H = 300, mEsq = 62, mDir = 24, mTopo = 20, mBase = 48;
  const larguraPlot = VB_W - mEsq - mDir;
  const alturaPlot  = H - mTopo - mBase;

  const maxValor = Math.max(soma, base || 0);
  const ticks = ticksBonitos(maxValor);
  const topo  = ticks[ticks.length - 1];
  const xDe = d => mEsq + ((d - 1) / Math.max(1, diasNoMes - 1)) * larguraPlot;
  const yDe = v => mTopo + alturaPlot - (v / topo) * alturaPlot;

  const grade = ticks.map(t => `
    <line class="graf-grade" x1="${mEsq}" y1="${yDe(t).toFixed(1)}" x2="${VB_W - mDir}" y2="${yDe(t).toFixed(1)}" />
    <text class="graf-tick" x="${mEsq - 10}" y="${(yDe(t) + 4).toFixed(1)}" text-anchor="end">${fmtCompacto(t)}</text>`).join('');

  const pontos = acumulado.map(p => ({ x: xDe(p.dia), y: yDe(p.valor) }));
  const linha  = caminhoSuave(pontos);
  const yBase  = yDe(0);
  const area   = `${linha} L${pontos[pontos.length - 1].x.toFixed(1)},${yBase.toFixed(1)} L${pontos[0].x.toFixed(1)},${yBase.toFixed(1)} Z`;

  const noRitmo   = base > 0 ? (base / diasNoMes) * diaHoje : 0;
  const acimaDoRitmo = base > 0 && soma > noRitmo;
  const corSerie  = acimaDoRitmo ? 'var(--cor-saida)' : 'var(--cor-entrada)';

  const linhaMeta = base > 0 ? `
    <line class="graf-meta-linha" x1="${xDe(1)}" y1="${yDe(0).toFixed(1)}" x2="${xDe(diasNoMes)}" y2="${yDe(base).toFixed(1)}" />
    <text class="graf-rotulo-meta" x="${(xDe(diasNoMes) - 6).toFixed(1)}" y="${(yDe(base) - 8).toFixed(1)}" text-anchor="end">ritmo ideal</text>` : '';

  // Marca só o ponto de hoje — um por dia poluiria a curva.
  const ultimo = pontos[pontos.length - 1];
  const marcaHoje = `
    <circle class="graf-ponto" cx="${ultimo.x.toFixed(1)}" cy="${ultimo.y.toFixed(1)}" r="4.5" fill="${corSerie}" />
    <text class="graf-rotulo-fim" x="${Math.min(ultimo.x + 10, VB_W - mDir).toFixed(1)}" y="${(ultimo.y - 10).toFixed(1)}" text-anchor="${ultimo.x > VB_W - 120 ? 'end' : 'start'}">${fmtCompacto(soma)}</text>`;

  const passoDia = diasNoMes > 20 ? 5 : 2;
  const rotulosX = [];
  for (let d = 1; d <= diasNoMes; d += passoDia) {
    rotulosX.push(`<text class="graf-rotulo-x" x="${xDe(d).toFixed(1)}" y="${H - mBase + 22}" text-anchor="middle">${d}</text>`);
  }

  const largura = larguraPlot / Math.max(1, diasNoMes - 1);
  const alvos = acumulado.map((p, i) => `
    <rect class="graf-alvo" x="${(xDe(p.dia) - largura / 2).toFixed(1)}" y="${mTopo}" width="${largura.toFixed(1)}" height="${alturaPlot}"
          data-idx="${i}" tabindex="0" role="button"
          aria-label="Dia ${p.dia}: acumulado ${fmt(p.valor)}" />`).join('');

  const svg = `
    <svg class="graf-svg" viewBox="0 0 ${VB_W} ${H}" role="img"
         aria-label="Curva de gastos acumulados ao longo do mês, comparada ao ritmo ideal">
      ${grade}
      <line class="graf-eixo" x1="${mEsq}" y1="${yBase}" x2="${VB_W - mDir}" y2="${yBase}" />
      ${linhaMeta}
      <path d="${area}" fill="${corSerie}" opacity="0.12" />
      <path d="${linha}" fill="none" stroke="${corSerie}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      ${marcaHoje}
      ${rotulosX.join('')}
      ${alvos}
    </svg>`;

  const tabela = `
    <table class="graf-tab">
      <thead><tr><th>Dia</th><th>Gasto no dia</th><th>Acumulado</th></tr></thead>
      <tbody>${acumulado.filter(p => porDia[p.dia] > 0).map(p => `
        <tr>
          <td>${p.dia}</td>
          <td class="neg">${fmt(porDia[p.dia])}</td>
          <td>${fmt(p.valor)}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;

  const card = cardGrafico({
    id,
    titulo:    `Ritmo de gastos · ${esc(mes.nome)}`,
    subtitulo: `Acumulado por dia de lançamento · ${acimaDoRitmo ? 'acima' : 'dentro'} do ritmo ideal`,
    legenda:   base > 0 ? legendaSeries([
      { cor: corSerie, rotulo: 'Gasto acumulado' },
      { cor: 'var(--cor-texto-suave)', rotulo: '- - ritmo ideal (fecha o mês na renda)' },
    ]) : '',
    svg, tabela,
  });

  registrarTooltip(id, acumulado.map(p => `
    <strong>Dia ${p.dia}</strong>
    <span><i style="background:var(--cor-saida)"></i>No dia <b>${fmt(porDia[p.dia])}</b></span>
    <span class="tip-saldo">Acumulado <b>${fmt(p.valor)}</b></span>
    ${base > 0 ? `<span class="tip-saldo">Ritmo ideal <b>${fmt((base / diasNoMes) * p.dia)}</b></span>` : ''}`));

  return card;
}

/* ------------------------------------------------------------------ *
 *  Gráfico 4 — Para onde vai o dinheiro (barras horizontais, série única)
 * ------------------------------------------------------------------ */

function graficoMaioresDespesas(meses) {
  const id = 'maiores-despesas';
  const todas = despesasPorDescricao(meses);
  const totalSaidas = todas.reduce((a, d) => a + d.total, 0);

  if (todas.length === 0) {
    return cardGrafico({
      id, titulo: 'Para onde vai o dinheiro',
      subtitulo: 'Valores em R$',
      svg: svgVazio('Nenhuma saída registrada no período.'),
      tabela: tabelaVazia('Sem dados para listar.'),
    });
  }

  const LIMITE = 8;
  const topo    = todas.slice(0, LIMITE);
  const resto   = todas.slice(LIMITE);
  const outros  = resto.reduce((a, d) => a + d.total, 0);
  const barras  = outros > 0
    ? [...topo, { rotulo: `Outros (${resto.length})`, total: outros, ocorrencias: resto.reduce((a, d) => a + d.ocorrencias, 0) }]
    : topo;

  const mEsq = 168, mDir = 92, mTopo = 12;
  const alturaLinha = 30, alturaBarra = 16;
  const H = mTopo + barras.length * alturaLinha + 12;
  const larguraPlot = VB_W - mEsq - mDir;
  const maxValor = barras[0].total;

  const linhas = barras.map((d, i) => {
    const y = mTopo + i * alturaLinha;
    const w = (d.total / maxValor) * larguraPlot;
    const yBarra = y + (alturaLinha - alturaBarra) / 2;
    // Trilho cheio atrás da barra: dá a referência visual do "quanto do máximo".
    return `
      <text class="graf-rotulo-y" x="${mEsq - 12}" y="${(yBarra + alturaBarra / 2 + 4).toFixed(1)}" text-anchor="end">${esc(truncar(d.rotulo, 22))}</text>
      <rect class="graf-trilho" x="${mEsq}" y="${yBarra}" width="${larguraPlot}" height="${alturaBarra}" rx="${alturaBarra / 2}" />
      <path class="graf-marca" d="${barraHorizontal(mEsq, yBarra, w, alturaBarra, alturaBarra / 2)}" fill="var(--cor-saida)" />
      <text class="graf-rotulo-valor" x="${(mEsq + larguraPlot + 10).toFixed(1)}" y="${(yBarra + alturaBarra / 2 + 4).toFixed(1)}">${fmtCompacto(d.total)}</text>
      <rect class="graf-alvo" x="0" y="${y}" width="${VB_W}" height="${alturaLinha}"
            data-idx="${i}" ${d.chave ? `data-drill="${esc(d.chave)}"` : ''} tabindex="0" role="button"
            aria-label="${esc(d.rotulo)}: ${fmt(d.total)}, ${pct(d.total, totalSaidas)} por cento das saídas. Abre a lista de lançamentos." />`;
  }).join('');

  const svg = `
    <svg class="graf-svg" viewBox="0 0 ${VB_W} ${H}" role="img"
         aria-label="Barras horizontais das maiores despesas por descrição">
      <line class="graf-eixo" x1="${mEsq}" y1="${mTopo}" x2="${mEsq}" y2="${H - 12}" />
      ${linhas}
    </svg>`;

  const tabela = `
    <table class="graf-tab">
      <thead><tr><th>Descrição</th><th>Lançamentos</th><th>Total</th><th>% das saídas</th></tr></thead>
      <tbody>${barras.map(d => `
        <tr>
          <td>${esc(d.rotulo)}</td>
          <td>${d.ocorrencias}</td>
          <td class="neg">${fmt(d.total)}</td>
          <td>${pct(d.total, totalSaidas)}%</td>
        </tr>`).join('')}
      </tbody>
    </table>`;

  const card = cardGrafico({
    id,
    titulo:    'Para onde vai o dinheiro',
    subtitulo: `Saídas agrupadas por descrição · ${todas.length} descriç${todas.length === 1 ? 'ão' : 'ões'} no período`,
    svg, tabela,
  });

  registrarTooltip(id, barras.map(d => `
    <strong>${esc(d.rotulo)}</strong>
    <span><i style="background:var(--cor-saida)"></i>Total <b>${fmt(d.total)}</b></span>
    <span class="tip-saldo">${d.ocorrencias} lançamento${d.ocorrencias === 1 ? '' : 's'} · ${pct(d.total, totalSaidas)}% das saídas</span>`));

  return card;
}

/* ------------------------------------------------------------------ *
 *  Camada de tooltip (hover + foco por teclado)
 * ------------------------------------------------------------------ */

const conteudoTooltips = {};

function registrarTooltip(id, htmlPorIndice) {
  conteudoTooltips[id] = htmlPorIndice;
}

function ligarTooltips() {
  document.querySelectorAll('.graf-plot').forEach(plot => {
    const id  = plot.dataset.graf;
    const tip = document.getElementById(`tip-${id}`);
    const svg = plot.querySelector('.graf-svg');
    if (!tip || !svg || !conteudoTooltips[id]) return;

    const mostrar = (alvo) => {
      const idx = Number(alvo.dataset.idx);
      const html = conteudoTooltips[id][idx];
      if (!html) return;
      tip.innerHTML = html;
      tip.classList.remove('graf-tooltip--oculto');

      const caixaAlvo = alvo.getBoundingClientRect();
      const caixaPlot = plot.getBoundingClientRect();
      const centro    = caixaAlvo.left + caixaAlvo.width / 2 - caixaPlot.left;
      const largura   = tip.offsetWidth;
      const x = Math.max(6, Math.min(centro - largura / 2, caixaPlot.width - largura - 6));
      tip.style.left = `${x}px`;
      tip.style.top  = `${Math.max(6, caixaAlvo.top - caixaPlot.top + 8)}px`;
      alvo.classList.add('graf-alvo--ativo');
    };

    const esconder = (alvo) => {
      tip.classList.add('graf-tooltip--oculto');
      if (alvo) alvo.classList.remove('graf-alvo--ativo');
    };

    svg.querySelectorAll('.graf-alvo').forEach(alvo => {
      alvo.addEventListener('mouseenter', () => mostrar(alvo));
      alvo.addEventListener('focus',      () => mostrar(alvo));
      alvo.addEventListener('mouseleave', () => esconder(alvo));
      alvo.addEventListener('blur',       () => esconder(alvo));
      // Alvos com data-drill abrem a lista de lançamentos daquela descrição.
      if (alvo.dataset.drill) {
        alvo.classList.add('graf-alvo--clicavel');
        alvo.addEventListener('click', () => window.abrirUltimasTransacoes(alvo.dataset.drill));
        alvo.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); window.abrirUltimasTransacoes(alvo.dataset.drill); }
        });
      }
    });
    svg.addEventListener('mouseleave', () => esconder(null));
  });
}

/* ------------------------------------------------------------------ *
 *  Blocos de números (herói + tiles)
 * ------------------------------------------------------------------ */

/**
 * Chip de variação percentual contra o período anterior.
 * `menorMelhor` inverte a leitura de cor (crescer nas saídas é ruim).
 * Devolve '' quando não há base de comparação — melhor nada do que um número sem sentido.
 */
function chipVariacao(atual, anterior, { menorMelhor = false, pontos = false } = {}) {
  if (anterior === null || anterior === undefined || anterior === 0) return '';
  const delta = pontos ? atual - anterior : ((atual - anterior) / Math.abs(anterior)) * 100;
  if (!isFinite(delta)) return '';

  const subiu  = delta > 0;
  const estavel = Math.abs(delta) < 0.05;
  const tom    = estavel ? 'neutro' : (menorMelhor ? !subiu : subiu) ? 'bom' : 'ruim';
  const seta   = estavel ? '=' : subiu ? '↑' : '↓';
  const numero = Math.abs(delta).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const texto  = estavel ? 'estável' : `${numero}${pontos ? ' p.p.' : '%'}`;

  return `<span class="dash-delta dash-delta--${tom}">${seta} ${texto} vs. período anterior</span>`;
}

function blocoResumo(a, meses, anterior) {
  const positivo = a.saldo >= 0;
  const ultimo   = [...meses].reverse().find(m => m.entradas > 0 || m.saidas > 0);
  // Só compara quando a janela anterior existe e tem movimentação.
  const ant = anterior && anterior.qtdMeses > 0 ? anterior : null;

  const tiles = [
    {
      rotulo: 'Entradas',
      valor:  fmt(a.entradas),
      nota:   a.qtdMeses ? `média de ${fmt(a.mediaEntradas)} por mês` : 'sem movimentação',
      delta:  ant ? chipVariacao(a.entradas, ant.entradas) : '',
      cor:    'entrada',
    },
    {
      rotulo: 'Saídas',
      valor:  fmt(a.saidas),
      nota:   a.qtdMeses ? `média de ${fmt(a.mediaGastos)} por mês` : 'sem movimentação',
      delta:  ant ? chipVariacao(a.saidas, ant.saidas, { menorMelhor: true }) : '',
      cor:    'saida',
    },
    {
      rotulo: 'Taxa de poupança',
      valor:  `${a.taxaPoupanca}%`,
      nota:   a.taxaPoupanca >= 20 ? '✓ acima da meta de 20%' : a.taxaPoupanca > 0 ? '⚠ abaixo da meta de 20%' : '✕ nada guardado',
      delta:  ant ? chipVariacao(a.taxaPoupanca, ant.taxaPoupanca, { pontos: true }) : '',
      cor:    a.taxaPoupanca >= 20 ? 'entrada' : a.taxaPoupanca > 0 ? 'alerta' : 'saida',
    },
    {
      rotulo: 'Renda comprometida',
      valor:  `${a.comprometido}%`,
      nota:   a.comprometido <= 80 ? '✓ dentro do limite' : '⚠ acima de 80% da renda',
      delta:  ant ? chipVariacao(a.comprometido, ant.comprometido, { menorMelhor: true, pontos: true }) : '',
      cor:    a.comprometido <= 80 ? 'entrada' : 'alerta',
    },
  ];

  return `
    <section class="dash-heroi dash-heroi--${positivo ? 'positivo' : 'negativo'}">
      <span class="dash-heroi__rotulo">Saldo acumulado no período</span>
      <strong class="dash-heroi__valor">${fmt(a.saldo)}</strong>
      <span class="dash-heroi__nota">
        ${a.qtdMeses} ${a.qtdMeses === 1 ? 'mês' : 'meses'} com movimentação ·
        <span class="dash-chip dash-chip--entrada">↑ ${a.positivos} no positivo</span>
        <span class="dash-chip dash-chip--saida">↓ ${a.negativos} no negativo</span>
        ${ultimo ? `· último: ${esc(ultimo.nome)}` : ''}
      </span>
      ${ant ? `<span class="dash-heroi__comparativo">
        ${chipVariacao(a.saldo, ant.saldo)}
        <span class="dash-heroi__referencia">período anterior: ${fmt(ant.saldo)} em ${ant.qtdMeses} ${ant.qtdMeses === 1 ? 'mês' : 'meses'}</span>
      </span>` : ''}
    </section>

    <section class="dash-tiles">
      ${tiles.map(t => `
        <div class="dash-tile dash-tile--${t.cor}">
          <span class="dash-tile__rotulo">${t.rotulo}</span>
          <strong class="dash-tile__valor">${t.valor}</strong>
          <span class="dash-tile__nota">${t.nota}</span>
          ${t.delta}
        </div>`).join('')}
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Regra 50-30-20 consolidada no período
 * ------------------------------------------------------------------ */

function blocoRegra(meses) {
  const id = 'regra-503020';
  const r  = agregarRegra(meses);
  const visivel = !!dash.tabelas[id];

  if (r.qtdMeses === 0) {
    return `
      <section class="graf-card" id="card-${id}">
        <div class="graf-card__topo">
          <div class="graf-card__textos">
            <h3 class="graf-card__titulo">Regra 50-30-20 no período</h3>
            <p class="graf-card__sub">Gastos e sobra comparados com a renda de referência</p>
          </div>
        </div>
        ${svgVazio('Nenhum mês do período tem renda de referência nem entradas registradas.')}
      </section>`;
  }

  const statusGastos = r.pctGastos > 50 ? 'critico'  : r.pctGastos > 40 ? 'atencao' : 'positivo';
  const statusSobra  = r.pctSobra >= 20 ? 'positivo' : r.pctSobra  >  0 ? 'atencao' : 'critico';
  const cores = { positivo: 'var(--cor-entrada)', atencao: 'var(--cor-alerta)', critico: 'var(--cor-saida)' };

  const tabela = `
    <table class="graf-tab">
      <thead><tr><th>Mês</th><th>Renda de referência</th><th>Gastos</th><th>% da renda</th><th>Sobra</th><th>Meta 20%</th></tr></thead>
      <tbody>${r.meses.map(m => {
        const base  = baseDoMes(m);
        const sobra = base - m.saidas;
        return `
        <tr>
          <td>${esc(m.nome)}${m.metaRenda ? '' : ' <small>(entradas)</small>'}</td>
          <td>${fmt(base)}</td>
          <td class="neg">${fmt(m.saidas)}</td>
          <td class="${pct(m.saidas, base) > 50 ? 'neg' : 'pos'}">${pct(m.saidas, base)}%</td>
          <td class="${sobra < 0 ? 'neg' : 'pos'}">${fmt(sobra)}</td>
          <td>${sobra >= base * 0.2 ? '✓ Sim' : '✗ Não'}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>`;

  return `
    <section class="graf-card" id="card-${id}">
      <div class="graf-card__topo">
        <div class="graf-card__textos">
          <h3 class="graf-card__titulo">Regra 50-30-20 no período</h3>
          <p class="graf-card__sub">
            Renda de referência somada: ${fmt(r.base)}${r.semMeta ? ` · ${r.semMeta} ${r.semMeta === 1 ? 'mês usa' : 'meses usam'} as entradas como base` : ''}
          </p>
        </div>
        <button class="graf-card__acao" onclick="alternarTabela('${id}')" aria-expanded="${visivel}">
          ${visivel ? '▤ Ocultar tabela' : '▤ Ver tabela'}
        </button>
      </div>

      <div class="dash-regra">
        <div class="indicador-barra-wrap">
          <div class="indicador-barra-label">
            <span>Gastos</span>
            <span style="color:${cores[statusGastos]}">${fmt(r.gastos)} <small>(${r.pctGastos}% / meta 50%)</small></span>
          </div>
          <div class="indicador-barra">
            <div class="indicador-barra__fill indicador-barra__fill--${statusGastos}" style="width:${Math.min(r.pctGastos, 100)}%"></div>
            <div class="indicador-barra__meta" style="left:50%"></div>
          </div>
        </div>
        <div class="indicador-barra-wrap">
          <div class="indicador-barra-label">
            <span>Sobra / poupança</span>
            <span style="color:${cores[statusSobra]}">${fmt(r.sobra)} <small>(${r.pctSobra}% / meta 20%)</small></span>
          </div>
          <div class="indicador-barra">
            <div class="indicador-barra__fill indicador-barra__fill--${statusSobra}" style="width:${Math.min(r.pctSobra, 100)}%"></div>
            <div class="indicador-barra__meta" style="left:20%"></div>
          </div>
        </div>
        <div class="indicador-resumo">
          <span class="indicador-resumo__item indicador-resumo__item--${statusGastos}">Gastos: ${r.pctGastos}%</span>
          <span class="indicador-resumo__item indicador-resumo__item--${statusSobra}">Sobra: ${r.pctSobra}%</span>
          <span class="indicador-resumo__item indicador-resumo__item--${r.mesesMeta === r.qtdMeses ? 'positivo' : r.mesesMeta > 0 ? 'atencao' : 'critico'}">
            Meta de 20% batida em ${r.mesesMeta} de ${r.qtdMeses} ${r.qtdMeses === 1 ? 'mês' : 'meses'}
          </span>
        </div>
      </div>

      <div class="graf-tabela ${visivel ? '' : 'graf-tabela--oculta'}">${tabela}</div>
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Mês atual — ancorado na data de hoje, não no último mês criado.
 *  Vira sozinho quando o calendário vira.
 * ------------------------------------------------------------------ */

const MES_EXTENSO = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
                     'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function chaveCorrente() {
  const hoje = new Date();
  return hoje.getFullYear() * 12 + (hoje.getMonth() + 1);
}

function nomePorChave(chave) {
  let m = chave % 12;
  let ano = (chave - m) / 12;
  if (m === 0) { m = 12; ano -= 1; }
  return `${MES_EXTENSO[m - 1]} ${ano}`;
}

function blocoMesAtual() {
  const chave  = chaveCorrente();
  const nomeMes = nomePorChave(chave);
  const mes    = dash.meses.find(m => m.chave === chave);

  // Mês do calendário ainda não existe: oferece criar já com o nome certo.
  if (!mes) {
    return `
      <section class="mes-atual mes-atual--vazio">
        <div class="mes-atual__textos">
          <span class="mes-atual__rotulo">Mês atual</span>
          <h2 class="mes-atual__nome">${nomeMes}</h2>
          <p class="mes-atual__ajuda">Ainda não existe um mês com esse nome. Crie para acompanhar os gastos deste mês em tempo real.</p>
        </div>
        <button class="botao-primario botao-primario--sm" onclick="criarMesCorrente()">+ Criar ${nomeMes}</button>
      </section>`;
  }

  const hoje      = new Date();
  const dia       = hoje.getDate();
  const diasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  const progresso = pct(dia, diasNoMes);

  const base     = mes.metaRenda || mes.entradas || 0;
  const sobra    = base - mes.saidas;
  const ritmo    = mes.saidas / dia;              // média por dia corrido
  const projecao = ritmo * diasNoMes;             // fechamento no ritmo atual
  const pctGasto = pct(mes.saidas, base);

  const anterior = dash.meses.find(m => m.chave === chave - 1);
  const status   = !base ? 'neutro' : pctGasto > 100 ? 'critico' : pctGasto > 75 ? 'atencao' : 'positivo';
  const cores    = { positivo: 'var(--cor-entrada)', atencao: 'var(--cor-alerta)', critico: 'var(--cor-saida)', neutro: 'var(--cor-texto-suave)' };

  const maiores = despesasPorDescricao([mes]).slice(0, 3);

  return `
    <section class="mes-atual mes-atual--${status}">
      <div class="mes-atual__topo">
        <div class="mes-atual__textos">
          <span class="mes-atual__rotulo">Mês atual · em tempo real</span>
          <h2 class="mes-atual__nome">${esc(mes.nome)}</h2>
        </div>
        <div class="mes-atual__progresso">
          <span class="mes-atual__dia">Dia ${dia} de ${diasNoMes}</span>
          <div class="mes-atual__trilho"><div class="mes-atual__trilho-fill" style="width:${progresso}%"></div></div>
        </div>
      </div>

      <div class="mes-atual__numeros">
        <div class="mes-atual__num">
          <span class="mes-atual__num-rotulo">Já gastei</span>
          <strong class="mes-atual__num-valor" style="color:var(--cor-saida)">${fmt(mes.saidas)}</strong>
        </div>
        <div class="mes-atual__num">
          <span class="mes-atual__num-rotulo">Entradas</span>
          <strong class="mes-atual__num-valor" style="color:var(--cor-entrada)">${fmt(mes.entradas)}</strong>
        </div>
        <div class="mes-atual__num">
          <span class="mes-atual__num-rotulo">${sobra >= 0 ? 'Ainda posso gastar' : 'Passei do limite'}</span>
          <strong class="mes-atual__num-valor" style="color:${sobra >= 0 ? 'var(--cor-entrada)' : 'var(--cor-saida)'}">${fmt(Math.abs(sobra))}</strong>
        </div>
        <div class="mes-atual__num">
          <span class="mes-atual__num-rotulo">Ritmo</span>
          <strong class="mes-atual__num-valor">${fmt(ritmo)}<small>/dia</small></strong>
        </div>
      </div>

      ${base > 0 ? `
        <div class="indicador-barra-wrap">
          <div class="indicador-barra-label">
            <span>Gastos sobre ${mes.metaRenda ? 'a renda de referência' : 'as entradas do mês'}</span>
            <span style="color:${cores[status]}">${fmt(mes.saidas)} de ${fmt(base)} <small>(${pctGasto}%)</small></span>
          </div>
          <div class="indicador-barra">
            <div class="indicador-barra__fill indicador-barra__fill--${status === 'neutro' ? 'positivo' : status}" style="width:${Math.min(pctGasto, 100)}%"></div>
            <div class="indicador-barra__meta" style="left:${Math.min(progresso, 100)}%" title="Onde você está no mês"></div>
          </div>
        </div>` : `
        <p class="mes-atual__ajuda">Sem entradas nem renda de referência neste mês — defina uma para ver o quanto já comprometeu.</p>`}

      <div class="mes-atual__rodape">
        <span class="dash-chip dash-chip--neutro">No ritmo atual, fecha em <b>${fmt(projecao)}</b></span>
        ${anterior && anterior.saidas > 0
          ? chipVariacao(projecao, anterior.saidas, { menorMelhor: true }).replace('vs. período anterior', `vs. ${esc(anterior.nome)}`)
          : ''}
      </div>

      ${maiores.length ? `
        <div class="mes-atual__maiores">
          <span class="mes-atual__maiores-titulo">Maiores gastos do mês</span>
          ${maiores.map(d => `
            <div class="mes-atual__gasto">
              <span>${esc(truncar(d.rotulo, 28))}</span>
              <span class="mes-atual__gasto-valor">${fmt(d.total)}</span>
            </div>`).join('')}
        </div>` : ''}
    </section>`;
}

// Cria o mês do calendário corrente já com o nome padronizado.
window.criarMesCorrente = async function() {
  const nome = nomePorChave(chaveCorrente());
  const { error } = await supabase.from('meses').insert({ nome });
  if (error) { alert('Não foi possível criar o mês: ' + error.message); return; }
  window.atualizarDashboard();
};

/* ------------------------------------------------------------------ *
 *  Render principal
 * ------------------------------------------------------------------ */

function renderizarDashboard() {
  const alvo = document.getElementById('dash-conteudo');
  if (!alvo) return;

  if (dash.meses.length === 0) {
    alvo.innerHTML = `
      ${blocoMesAtual()}
      <div class="graf-vazio graf-vazio--plot">
        Nenhum mês criado ainda. Crie um mês e adicione lançamentos para o dashboard ganhar vida. ✦
      </div>`;
    return;
  }

  const meses    = mesesDoPeriodo();
  const a        = agregar(meses);
  const anterior = agregar(mesesPeriodoAnterior());

  alvo.innerHTML = `
    ${blocoMesAtual()}
    ${blocoResumo(a, meses, anterior)}
    ${graficoRitmoDoMes()}
    ${blocoRegra(meses)}
    ${graficoEntradasSaidas(meses)}
    ${graficoSaldoAcumulado(meses)}
    ${graficoSaldoMensal(meses)}
    ${graficoMaioresDespesas(meses)}`;

  ligarTooltips();
  atualizarBotoesPeriodo();
}

function atualizarBotoesPeriodo() {
  document.querySelectorAll('.dash-periodo__btn').forEach(btn => {
    btn.classList.toggle('dash-periodo__btn--ativo', Number(btn.dataset.periodo) === dash.periodo);
  });
}

/* ------------------------------------------------------------------ *
 *  API pública (window)
 * ------------------------------------------------------------------ */

window.abrirDashboard = async function() {
  if (!estado.usuarioAtual) return;
  window.mostrarTelaDashboard();

  const alvo = document.getElementById('dash-conteudo');
  if (!dash.carregado) {
    alvo.innerHTML = '<div class="graf-vazio graf-vazio--plot">Carregando seus dados…</div>';
    await recarregarDashboard();
  } else {
    renderizarDashboard();
    // Atualiza em segundo plano, mantendo o render anterior (sem flash de skeleton).
    recarregarDashboard(true);
  }
};

async function recarregarDashboard(emSegundoPlano = false) {
  if (dash.carregando) return;
  dash.carregando = true;
  const alvo = document.getElementById('dash-conteudo');
  if (emSegundoPlano && alvo) alvo.classList.add('dash-conteudo--atualizando');
  try {
    await carregarDados();
    renderizarDashboard();
  } catch (err) {
    console.error('Falha ao carregar o dashboard:', err);
    if (alvo) alvo.innerHTML = '<div class="graf-vazio graf-vazio--plot">Não foi possível carregar os dados. Tente novamente.</div>';
  } finally {
    dash.carregando = false;
    if (alvo) alvo.classList.remove('dash-conteudo--atualizando');
  }
}

window.atualizarDashboard = function() {
  dash.carregado = false;
  const alvo = document.getElementById('dash-conteudo');
  if (alvo) alvo.innerHTML = '<div class="graf-vazio graf-vazio--plot">Atualizando…</div>';
  recarregarDashboard();
};

// Chamada pelo canal Realtime do script.js a cada mudança em meses/transações.
window.recarregarDashboardSeVisivel = function() {
  const tela = document.getElementById('tela-dashboard');
  if (!tela || tela.classList.contains('tela--escondida')) return;
  if (!dash.carregado) return;
  recarregarDashboard(true);
};

window.definirPeriodoDashboard = function(meses) {
  dash.periodo = Number(meses);
  renderizarDashboard();
};

window.alternarTabela = function(id) {
  dash.tabelas[id] = !dash.tabelas[id];
  const card = document.getElementById(`card-${id}`);
  if (!card) return;
  const tabela = card.querySelector('.graf-tabela');
  const botao  = card.querySelector('.graf-card__acao');
  tabela.classList.toggle('graf-tabela--oculta', !dash.tabelas[id]);
  botao.textContent = dash.tabelas[id] ? '▤ Ocultar tabela' : '▤ Ver tabela';
  botao.setAttribute('aria-expanded', String(!!dash.tabelas[id]));
};

/* ------------------------------------------------------------------ *
 *  Modal de lançamentos — visão geral ou detalhe de uma descrição
 * ------------------------------------------------------------------ */

const LIMITE_MODAL = 80;

function todosOsLancamentos() {
  const linhas = [];
  dash.meses.forEach(m => m.transacoes.forEach(t => linhas.push({ ...t, mesNome: m.nome, mesChave: m.chave })));
  // Mais recentes primeiro; sem data, vão para o fim.
  return linhas.sort((a, b) => String(b.criado_em || '').localeCompare(String(a.criado_em || '')));
}

window.abrirUltimasTransacoes = function(filtroChave = null) {
  const modal  = document.getElementById('modal-transacoes');
  const titulo = document.getElementById('titulo-modal-transacoes');
  const corpo  = document.getElementById('lista-modal-transacoes');
  if (!modal || !corpo) return;

  let lista = todosOsLancamentos();
  let rotulo = 'Últimas transações';

  if (filtroChave) {
    lista = lista.filter(t => semAcento(String(t.descricao || 'Sem descrição').trim().toLowerCase()) === filtroChave);
    rotulo = lista[0]?.descricao ? `Lançamentos · ${lista[0].descricao}` : 'Lançamentos';
  }

  const total    = lista.reduce((a, t) => a + valorEfetivo(t) * (t.tipo === 'entrada' ? 1 : -1), 0);
  const exibidos = lista.slice(0, LIMITE_MODAL);

  titulo.textContent = `⊙ ${rotulo}`;

  if (lista.length === 0) {
    corpo.innerHTML = '<p class="graf-vazio">Nenhum lançamento encontrado.</p>';
  } else {
    corpo.innerHTML = `
      <div class="trans-modal__resumo">
        <span>${lista.length} lançamento${lista.length === 1 ? '' : 's'}${lista.length > LIMITE_MODAL ? ` · mostrando os ${LIMITE_MODAL} mais recentes` : ''}</span>
        <span class="${total < 0 ? 'neg' : 'pos'}">Saldo: ${fmt(total)}</span>
      </div>
      ${exibidos.map(t => {
        const vr      = valorEfetivo(t);
        const abatido = vr < Number(t.valor);
        const entrada = t.tipo === 'entrada';
        const quando  = t.criado_em
          ? new Date(t.criado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
          : '—';
        return `
          <div class="trans-modal__item">
            <span class="trans-modal__seta" style="color:${entrada ? 'var(--cor-entrada)' : 'var(--cor-saida)'}">${entrada ? '↑' : '↓'}</span>
            <div class="trans-modal__info">
              <span class="trans-modal__desc">${esc(t.descricao || 'Sem descrição')}</span>
              <span class="trans-modal__meta">${esc(t.mesNome)} · ${quando}${abatido ? ` · abatido de ${fmt(t.valor)}` : ''}</span>
            </div>
            <span class="trans-modal__valor" style="color:${entrada ? 'var(--cor-entrada)' : 'var(--cor-saida)'}">
              ${entrada ? '+' : '-'} ${fmt(vr)}
            </span>
          </div>`;
      }).join('')}`;
  }

  modal.classList.remove('modal-overlay--escondida');
};

window.fecharModalTransacoes = function() {
  document.getElementById('modal-transacoes')?.classList.add('modal-overlay--escondida');
};

/* ------------------------------------------------------------------ *
 *  Exportação CSV do período
 * ------------------------------------------------------------------ */

function csvCampo(valor) {
  const texto = String(valor ?? '');
  return /[";\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

// Separador ';' e vírgula decimal: é o que o Excel em pt-BR abre sem perguntar nada.
function csvNumero(valor) {
  return Number(valor || 0).toFixed(2).replace('.', ',');
}

window.exportarDashboardCsv = function() {
  const meses = mesesDoPeriodo();
  const linhas = [['Mês', 'Descrição', 'Tipo', 'Valor original', 'Valor efetivo', 'Criado em']];

  meses.forEach(m => {
    m.transacoes.forEach(t => {
      linhas.push([
        m.nome,
        t.descricao || 'Sem descrição',
        t.tipo === 'entrada' ? 'Entrada' : 'Saída',
        csvNumero(t.valor),
        csvNumero(valorEfetivo(t)),
        t.criadoEm ? new Date(t.criadoEm).toLocaleString('pt-BR') : '',
      ]);
    });
  });

  if (linhas.length === 1) {
    alert('Não há lançamentos no período selecionado para exportar.');
    return;
  }

  const csv  = '﻿' + linhas.map(l => l.map(csvCampo).join(';')).join('\r\n');
  const nome = `controle-financeiro-${dash.periodo ? `ultimos-${dash.periodo}-meses` : 'tudo'}.csv`;
  const url  = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));

  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

// Invalida o cache quando o usuário troca de conta.
window.limparCacheDashboard = function() {
  dash.meses     = [];
  dash.carregado = false;
  dash.tabelas   = {};
};
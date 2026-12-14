import {
  estado, doContexto, avisarMudanca, valorEfetivo, metaDoMes, infoCategoria, semAcento,
  fmt, fmtCompacto, fmtPct, pct, esc, plural, rotuloMes, mesCurto, anoDe, chaveHoje, chaveDoIso,
  COR_RECEITA, COR_DESPESA, COR_NEUTRA,
} from './core.js';
import { icone, cabecalhoPagina, barraContexto, registrarAcoes, abrirModal, toast, estadoVazio } from './ui.js';
import { montar, graficoLinhas, ticksBonitos, colunaCima, colunaBaixo, barraDireita, truncar, legenda, ligarDicas } from './graficos.js';
import { avaliarEquilibrio, barraMeta } from './visao-geral.js';
import { linhaTransacao } from './transacoes.js';

const rel = {
  periodo: 12,          // 6 | 12 | 0 (tudo)
  tabelas: {},          // id do card -> tabela aberta?
};

/* ------------------------------------------------------------------ *
 *  Dados: meses do calendário com o que foi pago/recebido
 * ------------------------------------------------------------------ */

function todosOsMeses() {
  const mapa = new Map();
  doContexto().filter(t => t.status === 'pago').forEach(t => {
    let m = mapa.get(t.chave);
    if (!m) mapa.set(t.chave, m = { chave: t.chave, entradas: 0, saidas: 0, transacoes: [] });
    if (t.tipo === 'entrada') m.entradas += valorEfetivo(t); else m.saidas += valorEfetivo(t);
    m.transacoes.push(t);
  });
  if (!mapa.size) return [];

  // Eixo de tempo honesto: meses sem movimento aparecem zerados, não somem.
  const chaves = [...mapa.keys()];
  const meses = [];
  for (let c = Math.min(...chaves); c <= Math.max(chaveHoje(), ...chaves); c++) {
    const m = mapa.get(c) || { chave: c, entradas: 0, saidas: 0, transacoes: [] };
    meses.push({ ...m, saldo: m.entradas - m.saidas, nome: rotuloMes(m.chave), metaRenda: metaDoMes(c) });
  }
  return meses;
}

function recortar(meses) {
  if (!rel.periodo) return { atual: meses, anterior: [] };
  return { atual: meses.slice(-rel.periodo), anterior: meses.slice(-2 * rel.periodo, -rel.periodo) };
}

function agregar(meses) {
  const entradas = meses.reduce((a, m) => a + m.entradas, 0);
  const saidas   = meses.reduce((a, m) => a + m.saidas, 0);
  const comMovimento = meses.filter(m => m.entradas || m.saidas).length;
  return {
    entradas, saidas, saldo: entradas - saidas, qtdMeses: comMovimento,
    positivos:     meses.filter(m => m.saldo > 0).length,
    negativos:     meses.filter(m => m.saldo < 0).length,
    mediaEntradas: comMovimento ? entradas / comMovimento : 0,
    mediaSaidas:   comMovimento ? saidas / comMovimento : 0,
    taxaPoupanca:  pct(entradas - saidas, entradas),
    comprometido:  pct(saidas, entradas),
  };
}

const rotuloCurto = (c, i, lista) => {
  const virada = i === 0 || anoDe(c) !== anoDe(lista[i - 1].chave);
  return virada ? `${mesCurto(c)}/${String(anoDe(c)).slice(2)}` : mesCurto(c);
};

/* ------------------------------------------------------------------ *
 *  Página
 * ------------------------------------------------------------------ */

const montagens = [];

export function renderizarRelatorios(el) {
  const todos = todosOsMeses();
  const { atual, anterior } = recortar(todos);
  montagens.length = 0;

  const periodos = `
    <div class="periodos" role="group" aria-label="Período">
      ${[[6, '6 meses'], [12, '12 meses'], [0, 'Tudo']].map(([v, r]) => `
        <button class="filtro${rel.periodo === v ? ' filtro--ativo' : ''}" data-acao="periodo-relatorio" data-valor="${v}" aria-pressed="${rel.periodo === v}">${r}</button>`).join('')}
      <button class="btn btn--secundario btn--sm" data-acao="exportar-csv">${icone('download')}Exportar CSV</button>
    </div>`;

  const topo = `
    ${cabecalhoPagina({
      eyebrow: 'Relatórios',
      titulo:  'Sua história financeira.',
      sub:     'Compare meses, veja tendências e exporte seus dados.',
      acao:    false,
    })}
    ${barraContexto({ direita: periodos })}`;

  if (!todos.length) {
    el.innerHTML = `${topo}<section class="card">${estadoVazio({
      titulo: 'Ainda não há o que comparar',
      texto:  'Os relatórios usam receitas e despesas pagas. Lance algumas e volte aqui.',
      botao:  'Nova transação',
    })}</section>`;
    return;
  }

  const a = agregar(atual);
  const ant = anterior.some(m => m.entradas || m.saidas) ? agregar(anterior) : null;

  el.innerHTML = `
    ${topo}
    ${blocoResumo(a, ant)}
    ${blocoRegra(atual)}
    <div class="grade grade--metade">
      ${cardEntradasSaidas(atual)}
      ${cardResultado(atual)}
    </div>
    ${cardSaldoAcumulado(atual)}
    <div class="grade grade--metade">
      ${cardCategorias(atual)}
      ${cardMaioresDespesas(atual)}
    </div>
    <p class="pagina__rodape">by Laura — tentando não falir desde 2024 💅</p>`;

  montagens.forEach(([id, desenhar, dicas]) => {
    montar(el.querySelector(`#g-${id}`), (w) => {
      const r = desenhar(w);
      return { svg: r.svg, ligar: c => { r.ligar?.(c); if (dicas) ligarDicas(c, dicas); } };
    });
  });
}

/** Casca de card com gráfico e tabela equivalente (o valor nunca fica só na dica). */
function cardGrafico({ id, titulo, sub, legendaHtml = '', desenhar, dicas, tabela, vazio }) {
  const aberta = !!rel.tabelas[id];
  if (!vazio) montagens.push([id, desenhar, dicas]);
  return `
    <section class="card" id="card-${id}">
      <header class="card__topo">
        <div><h2 class="card__titulo">${titulo}</h2><p class="card__sub">${sub}</p></div>
        ${vazio ? '' : `<button class="btn btn--fantasma btn--sm" data-acao="alternar-tabela" data-id="${id}" aria-expanded="${aberta}">${icone('tabela')}${aberta ? 'Ocultar tabela' : 'Ver tabela'}</button>`}
      </header>
      ${vazio ? `<p class="grafico__vazio">${vazio}</p>` : `
        ${legendaHtml}
        <div class="grafico" id="g-${id}"></div>
        <div class="tabela-wrap" ${aberta ? '' : 'hidden'}>${tabela}</div>`}
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Resumo do período + comparação com o período anterior
 * ------------------------------------------------------------------ */

/** Chip de variação. `menorMelhor` inverte a leitura (saídas subindo é ruim). */
function chipVariacao(atual, anterior, { menorMelhor = false, pontos = false } = {}) {
  if (anterior == null || anterior === 0) return '';
  const delta = pontos ? atual - anterior : ((atual - anterior) / Math.abs(anterior)) * 100;
  if (!isFinite(delta)) return '';
  const estavel = Math.abs(delta) < 0.05;
  const tom = estavel ? 'neutro' : (menorMelhor ? delta < 0 : delta > 0) ? 'bom' : 'ruim';
  const texto = estavel ? 'estável' : `${delta > 0 ? '↑' : '↓'} ${Math.abs(delta).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${pontos ? ' p.p.' : '%'}`;
  return `<span class="delta delta--${tom}">${texto} <small>vs. período anterior</small></span>`;
}

function blocoResumo(a, ant) {
  return `
    <section class="kpis" aria-label="Resumo do período">
      <article class="kpi kpi--destaque${a.saldo < 0 ? ' kpi--negativo' : ''}">
        <div class="kpi__topo"><span class="kpi__rotulo">Saldo no período</span><span class="kpi__icone">${icone('carteira')}</span></div>
        <strong class="kpi__valor">${fmt(a.saldo)}</strong>
        <span class="kpi__nota"><i class="ponto"></i>${a.positivos} ${a.positivos === 1 ? 'mês positivo' : 'meses positivos'} · ${a.negativos} ${a.negativos === 1 ? 'negativo' : 'negativos'}</span>
        ${ant ? chipVariacao(a.saldo, ant.saldo) : ''}
        <svg class="kpi__arco" viewBox="0 0 120 120" aria-hidden="true"><circle cx="120" cy="120" r="80"/></svg>
      </article>
      <article class="kpi">
        <div class="kpi__topo"><span class="kpi__rotulo">Entradas</span><span class="kpi__icone kpi__icone--verde">${icone('seta-entrada')}</span></div>
        <strong class="kpi__valor">${fmt(a.entradas)}</strong>
        <span class="kpi__nota"><i class="ponto" style="--cor:var(--verde-600)"></i>média de ${fmt(a.mediaEntradas)} por mês</span>
        ${ant ? chipVariacao(a.entradas, ant.entradas) : ''}
      </article>
      <article class="kpi">
        <div class="kpi__topo"><span class="kpi__rotulo">Saídas</span><span class="kpi__icone kpi__icone--laranja">${icone('seta-saida')}</span></div>
        <strong class="kpi__valor">${fmt(a.saidas)}</strong>
        <span class="kpi__nota"><i class="ponto" style="--cor:var(--laranja-600)"></i>média de ${fmt(a.mediaSaidas)} por mês</span>
        ${ant ? chipVariacao(a.saidas, ant.saidas, { menorMelhor: true }) : ''}
      </article>
      <article class="kpi">
        <div class="kpi__topo"><span class="kpi__rotulo">Taxa de poupança</span><span class="kpi__icone kpi__icone--amarelo">${icone('brilho')}</span></div>
        <strong class="kpi__valor">${fmtPct(a.taxaPoupanca)}</strong>
        <span class="kpi__nota"><i class="ponto" style="--cor:var(--amarelo-600)"></i>${fmtPct(a.comprometido)} da renda comprometida</span>
        ${ant ? chipVariacao(a.taxaPoupanca, ant.taxaPoupanca, { pontos: true }) : ''}
      </article>
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Regra 50-30-20 no período
 * ------------------------------------------------------------------ */

function blocoRegra(meses) {
  const id = 'regra';
  const comBase = meses.filter(m => (m.metaRenda || m.entradas) > 0);
  if (!comBase.length) return '';
  const base   = comBase.reduce((a, m) => a + (m.metaRenda || m.entradas), 0);
  const gastos = comBase.reduce((a, m) => a + m.saidas, 0);
  const semMeta = comBase.filter(m => !m.metaRenda).length;
  const batida = comBase.filter(m => (m.metaRenda || m.entradas) - m.saidas >= (m.metaRenda || m.entradas) * 0.2).length;
  const e = avaliarEquilibrio(base, gastos);
  const aberta = !!rel.tabelas[id];

  return `
    <section class="card" id="card-${id}">
      <header class="card__topo">
        <div>
          <h2 class="card__titulo">Regra 50-30-20 no período</h2>
          <p class="card__sub">Base somada: ${fmt(base)}${semMeta ? ` · ${plural(semMeta, 'mês usa', 'meses usam')} as receitas como base` : ''}</p>
        </div>
        <button class="btn btn--fantasma btn--sm" data-acao="alternar-tabela" data-id="${id}" aria-expanded="${aberta}">${icone('tabela')}${aberta ? 'Ocultar tabela' : 'Ver tabela'}</button>
      </header>
      <div class="regra">
        <div class="regra__barras">
          ${barraMeta({ rotulo: 'Gastos', valor: fmt(gastos), percentual: e.pGastos, meta: 50, status: e.statusGastos })}
          ${barraMeta({ rotulo: 'Sobra', valor: fmt(Math.max(0, e.sobra)), percentual: e.pSobra, meta: 20, status: e.statusSobra })}
        </div>
        <div class="regra__resumo">
          <span class="selo-saude selo-saude--${e.status}">${icone(e.status === 'bom' ? 'check' : 'alerta')}${e.texto}</span>
          <p>Meta de guardar 20% batida em <b>${batida} de ${plural(comBase.length, 'mês', 'meses')}</b>.</p>
        </div>
      </div>
      <div class="tabela-wrap" ${aberta ? '' : 'hidden'}>
        <table class="tabela">
          <thead><tr><th>Mês</th><th>Base</th><th>Gastos</th><th>% da base</th><th>Sobra</th><th>Guardou 20%?</th></tr></thead>
          <tbody>${comBase.map(m => {
            const b = m.metaRenda || m.entradas, sobra = b - m.saidas;
            return `<tr>
              <td>${m.nome}${m.metaRenda ? '' : ' <small>(receitas)</small>'}</td>
              <td>${fmt(b)}</td><td>${fmt(m.saidas)}</td>
              <td class="${pct(m.saidas, b) > 50 ? 'neg' : ''}">${fmtPct(pct(m.saidas, b))}</td>
              <td class="${sobra < 0 ? 'neg' : ''}">${fmt(sobra)}</td>
              <td>${sobra >= b * 0.2 ? 'Sim' : 'Não'}</td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </div>
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Gráficos de colunas
 * ------------------------------------------------------------------ */

const MARGENS = { mE: 54, mD: 16, mT: 14, mB: 32 };
const f = v => v.toFixed(1);

function grade(ticks, y, W, mE, mD) {
  return ticks.map(t => `
    <line class="g-grade${t === 0 ? ' g-grade--zero' : ''}" x1="${mE}" x2="${W - mD}" y1="${f(y(t))}" y2="${f(y(t))}"/>
    <text class="g-tick" x="${mE - 10}" y="${f(y(t) + 4)}" text-anchor="end">${fmtCompacto(t)}</text>`).join('');
}

/** Rótulos do eixo x: pula meses quando a banda é estreita, sempre mostra o último. */
function rotulosX(meses, banda, x, H) {
  const passo = banda >= 40 ? 1 : banda >= 22 ? 2 : 3;
  return meses.map((m, i) => (i % passo && i !== meses.length - 1) ? '' :
    `<text class="g-tick" x="${f(x(i))}" y="${H - 8}" text-anchor="middle">${rotuloCurto(m.chave, i, meses)}</text>`).join('');
}

function alvos(meses, banda, mE, mT, alt, rotulo) {
  return meses.map((m, i) => `
    <rect class="g-alvo" x="${f(mE + banda * i)}" y="${mT}" width="${f(banda)}" height="${alt}" data-i="${i}" tabindex="0" aria-label="${esc(rotulo(m))}"/>`).join('');
}

function cardEntradasSaidas(meses) {
  const { mE, mD, mT, mB } = MARGENS;
  const desenhar = (W) => {
    const H = 260, larg = W - mE - mD, alt = H - mT - mB;
    const ticks = ticksBonitos(Math.max(1, ...meses.map(m => Math.max(m.entradas, m.saidas))));
    const topo = ticks[ticks.length - 1];
    const y = v => mT + alt * (1 - v / topo);
    const banda = larg / meses.length;
    const bw = Math.max(3, Math.min(24, (banda - 8) / 2 - 1));
    const cx = i => mE + banda * i + banda / 2;
    const colunas = meses.map((m, i) => `
      <path d="${colunaCima(cx(i) - bw - 1, y(m.entradas), bw, mT + alt - y(m.entradas))}" fill="${COR_RECEITA}"/>
      <path d="${colunaCima(cx(i) + 1, y(m.saidas), bw, mT + alt - y(m.saidas))}" fill="${COR_DESPESA}"/>`).join('');
    return { svg: `<svg class="g-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Entradas e saídas por mês">
      ${grade(ticks, y, W, mE, mD)}<line class="g-eixo" x1="${mE}" x2="${W - mD}" y1="${mT + alt}" y2="${mT + alt}"/>
      ${colunas}${rotulosX(meses, banda, cx, H)}${alvos(meses, banda, mE, mT, alt, m => `${m.nome}: entradas ${fmt(m.entradas)}, saídas ${fmt(m.saidas)}`)}</svg>` };
  };
  return cardGrafico({
    id: 'entradas-saidas', titulo: 'Entradas e saídas por mês', sub: 'Valores pagos e recebidos',
    legendaHtml: legenda([{ cor: COR_RECEITA, rotulo: 'Entradas' }, { cor: COR_DESPESA, rotulo: 'Saídas' }]),
    desenhar,
    dicas: meses.map(m => `<strong>${m.nome}</strong>
      <span><i style="--cor:${COR_RECEITA}"></i>Entradas <b>${fmt(m.entradas)}</b></span>
      <span><i style="--cor:${COR_DESPESA}"></i>Saídas <b>${fmt(m.saidas)}</b></span>
      <span class="tip__total">Saldo <b>${fmt(m.saldo)}</b></span>`),
    tabela: tabelaMeses(meses, ['Entradas', 'Saídas', 'Saldo'], m => [fmt(m.entradas), fmt(m.saidas), [fmt(m.saldo), m.saldo < 0]]),
  });
}

function cardResultado(meses) {
  const { mE, mD, mT, mB } = MARGENS;
  const desenhar = (W) => {
    const H = 260, larg = W - mE - mD, alt = H - mT - mB;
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
    const colunas = meses.map((m, i) => {
      const h = Math.abs(m.saldo) * escala, x = cx(i) - bw / 2;
      return m.saldo >= 0
        ? `<path d="${colunaCima(x, yZero - h, bw, h)}" fill="${COR_RECEITA}"/>`
        : `<path d="${colunaBaixo(x, yZero, bw, h)}" fill="${COR_DESPESA}"/>`;
    }).join('');
    return { svg: `<svg class="g-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Quanto sobrou ou faltou em cada mês">
      ${grade(marcas, y, W, mE, mD)}${colunas}<line class="g-eixo" x1="${mE}" x2="${W - mD}" y1="${f(yZero)}" y2="${f(yZero)}"/>
      ${rotulosX(meses, banda, cx, H)}${alvos(meses, banda, mE, mT, alt, m => `${m.nome}: ${m.saldo >= 0 ? 'sobrou' : 'faltou'} ${fmt(Math.abs(m.saldo))}`)}</svg>` };
  };
  return cardGrafico({
    id: 'resultado', titulo: 'Resultado de cada mês', sub: 'Quanto sobrou (acima do zero) ou faltou (abaixo)',
    legendaHtml: legenda([{ cor: COR_RECEITA, rotulo: 'Sobrou' }, { cor: COR_DESPESA, rotulo: 'Faltou' }]),
    desenhar,
    dicas: meses.map(m => `<strong>${m.nome}</strong>
      <span><i style="--cor:${m.saldo >= 0 ? COR_RECEITA : COR_DESPESA}"></i>${m.saldo >= 0 ? 'Sobrou' : 'Faltou'} <b>${fmt(Math.abs(m.saldo))}</b></span>
      <span class="tip__nota">Entradas ${fmt(m.entradas)} · saídas ${fmt(m.saidas)}</span>`),
    tabela: tabelaMeses(meses, ['Saldo', 'Situação'], m => [[fmt(m.saldo), m.saldo < 0], m.saldo > 0 ? 'Sobrou' : m.saldo < 0 ? 'Faltou' : 'Zerado']),
  });
}

function cardSaldoAcumulado(meses) {
  let soma = 0;
  const pontos = meses.map(m => ({ ...m, acumulado: +(soma += m.saldo).toFixed(2) }));
  const cor = soma < 0 ? COR_DESPESA : COR_RECEITA;
  const rotulos = pontos.map((p, i) => rotuloCurto(p.chave, i, pontos));
  const passo = Math.ceil(pontos.length / 12);
  return cardGrafico({
    id: 'acumulado', titulo: 'Saldo acumulado', sub: 'Soma do que sobrou (ou faltou) mês a mês no período',
    vazio: pontos.length < 2 ? 'É preciso pelo menos dois meses no período.' : '',
    desenhar: graficoLinhas({
      series: [{ nome: 'Saldo acumulado', cor, valores: pontos.map(p => p.acumulado), area: true }],
      rotulosX: rotulos,
      marcasX: pontos.map((_, i) => i).filter(i => i % passo === 0 || i === pontos.length - 1),
      rotuloAria: 'Saldo acumulado ao longo dos meses',
      dica: i => `<strong>${pontos[i].nome}</strong>
        <span><i style="--cor:${cor}"></i>Acumulado <b>${fmt(pontos[i].acumulado)}</b></span>
        <span class="tip__nota">No mês: ${fmt(pontos[i].saldo)}</span>`,
    }),
    tabela: tabelaMeses(pontos, ['Saldo do mês', 'Acumulado'], p => [[fmt(p.saldo), p.saldo < 0], [fmt(p.acumulado), p.acumulado < 0]]),
  });
}

function tabelaMeses(meses, colunas, celulas) {
  return `
    <table class="tabela">
      <thead><tr><th>Mês</th>${colunas.map(c => `<th>${c}</th>`).join('')}</tr></thead>
      <tbody>${meses.map(m => `<tr><td>${m.nome}</td>${celulas(m).map(c =>
        Array.isArray(c) ? `<td class="${c[1] ? 'neg' : ''}">${c[0]}</td>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>`;
}

/* ------------------------------------------------------------------ *
 *  Barras horizontais: categorias e maiores despesas
 * ------------------------------------------------------------------ */

function barrasHorizontais(itens) {
  return (W) => {
    const mE = Math.round(Math.min(190, Math.max(110, W * 0.32))), mD = 70, mT = 4;
    const linhaH = 34, barraH = 14;
    const H = mT + itens.length * linhaH + 4;
    const larg = W - mE - mD;
    const max = Math.max(...itens.map(i => i.valor));
    const caracteres = Math.floor((mE - 16) / 7);
    const linhas = itens.map((item, i) => {
      const y = mT + i * linhaH, yb = y + (linhaH - barraH) / 2;
      const w = (item.valor / max) * larg;
      const clicavel = item.drill ? `data-acao="drill-descricao" data-chave="${esc(item.drill)}" role="button"` : '';
      return `
        <text class="g-rotulo" x="${mE - 12}" y="${f(yb + barraH / 2 + 4)}" text-anchor="end">${esc(truncar(item.rotulo, caracteres))}</text>
        <rect class="g-trilho" x="${mE}" y="${yb}" width="${f(larg)}" height="${barraH}" rx="${barraH / 2}"/>
        <path d="${barraDireita(mE, yb, w, barraH, barraH / 2)}" fill="${item.cor}"/>
        <text class="g-valor" x="${f(mE + larg + 10)}" y="${f(yb + barraH / 2 + 4)}">${fmtCompacto(item.valor)}</text>
        <rect class="g-alvo${item.drill ? ' g-alvo--clicavel' : ''}" x="0" y="${y}" width="${W}" height="${linhaH}" data-i="${i}" tabindex="0" ${clicavel}
              aria-label="${esc(item.rotulo)}: ${fmt(item.valor)}${item.drill ? '. Abre os lançamentos' : ''}"/>`;
    }).join('');
    return { svg: `<svg class="g-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Barras horizontais">${linhas}</svg>` };
  };
}

function cardCategorias(meses) {
  const mapa = new Map();
  meses.forEach(m => m.transacoes.filter(t => t.tipo === 'saida').forEach(t => {
    mapa.set(t.categoria || '', (mapa.get(t.categoria || '') || 0) + valorEfetivo(t));
  }));
  const total = [...mapa.values()].reduce((a, v) => a + v, 0);
  const itens = [...mapa].sort((a, b) => b[1] - a[1]).map(([id, valor]) => {
    const info = infoCategoria(id, estado.contexto, 'saida');
    return { rotulo: info.rotulo, cor: info.cor, valor };
  });
  return cardGrafico({
    id: 'categorias', titulo: 'Despesas por categoria', sub: 'Soma do período, da maior para a menor',
    vazio: itens.length ? '' : 'Nenhuma despesa paga no período.',
    desenhar: barrasHorizontais(itens),
    dicas: itens.map(i => `<strong>${esc(i.rotulo)}</strong><span><i style="--cor:${i.cor}"></i>${fmt(i.valor)} <b>${fmtPct(pct(i.valor, total))}</b></span>`),
    tabela: `<table class="tabela"><thead><tr><th>Categoria</th><th>Total</th><th>% das despesas</th></tr></thead>
      <tbody>${itens.map(i => `<tr><td>${esc(i.rotulo)}</td><td>${fmt(i.valor)}</td><td>${fmtPct(pct(i.valor, total))}</td></tr>`).join('')}</tbody></table>`,
  });
}

const chaveDescricao = d => semAcento(String(d || 'Sem descrição').trim().toLowerCase());

function cardMaioresDespesas(meses) {
  const mapa = new Map();
  meses.forEach(m => m.transacoes.filter(t => t.tipo === 'saida').forEach(t => {
    const chave = chaveDescricao(t.descricao);
    const atual = mapa.get(chave) || { chave, rotulo: t.descricao.trim(), valor: 0, vezes: 0 };
    atual.valor += valorEfetivo(t);
    atual.vezes += 1;
    mapa.set(chave, atual);
  }));
  const todas = [...mapa.values()].sort((a, b) => b.valor - a.valor);
  const total = todas.reduce((a, d) => a + d.valor, 0);
  const topo = todas.slice(0, 8).map(d => ({ ...d, cor: COR_DESPESA, drill: d.chave }));
  const resto = todas.slice(8);
  if (resto.length) topo.push({ rotulo: `Outras (${resto.length})`, cor: COR_NEUTRA, valor: resto.reduce((a, d) => a + d.valor, 0), vezes: resto.reduce((a, d) => a + d.vezes, 0) });

  return cardGrafico({
    id: 'maiores', titulo: 'Maiores despesas', sub: 'Agrupadas pela descrição · clique para ver os lançamentos',
    vazio: topo.length ? '' : 'Nenhuma despesa paga no período.',
    desenhar: barrasHorizontais(topo),
    dicas: topo.map(d => `<strong>${esc(d.rotulo)}</strong>
      <span><i style="--cor:${d.cor}"></i>${fmt(d.valor)} <b>${fmtPct(pct(d.valor, total))}</b></span>
      <span class="tip__nota">${plural(d.vezes, 'lançamento', 'lançamentos')}</span>`),
    tabela: `<table class="tabela"><thead><tr><th>Descrição</th><th>Lançamentos</th><th>Total</th><th>% das despesas</th></tr></thead>
      <tbody>${topo.map(d => `<tr><td>${esc(d.rotulo)}</td><td>${d.vezes}</td><td>${fmt(d.valor)}</td><td>${fmtPct(pct(d.valor, total))}</td></tr>`).join('')}</tbody></table>`,
  });
}

/* ------------------------------------------------------------------ *
 *  Lançamentos de uma descrição (clique nas maiores despesas)
 * ------------------------------------------------------------------ */

function abrirLancamentos(chave) {
  const { atual } = recortar(todosOsMeses());
  const lista = atual.flatMap(m => m.transacoes).filter(t => t.tipo === 'saida' && chaveDescricao(t.descricao) === chave)
    .sort((a, b) => b.dataEf.localeCompare(a.dataEf));
  const total = lista.reduce((a, t) => a + valorEfetivo(t), 0);
  document.getElementById('ml-titulo').textContent = lista[0]?.descricao || 'Lançamentos';
  document.getElementById('ml-lista').innerHTML = lista.length
    ? `<p class="ml-resumo">${plural(lista.length, 'lançamento', 'lançamentos')} no período · ${fmt(total)}</p>
       <ul class="lista-trans">${lista.map(t => linhaTransacao(t, { acoes: false })).join('')}</ul>`
    : '<p class="carregando">Nenhum lançamento encontrado.</p>';
  abrirModal('modal-lancamentos');
}

/* ------------------------------------------------------------------ *
 *  CSV — separador ";" e vírgula decimal: o Excel em português abre direto
 * ------------------------------------------------------------------ */

function exportarCsv() {
  const { atual } = recortar(todosOsMeses());
  if (!atual.length) { toast('Não há lançamentos no período para exportar.', 'erro'); return; }
  const de = atual[0].chave, ate = atual[atual.length - 1].chave;
  const lancamentos = doContexto().filter(t => t.chave >= de && t.chave <= ate)
    .sort((a, b) => a.dataEf.localeCompare(b.dataEf));
  if (!lancamentos.length) { toast('Não há lançamentos no período para exportar.', 'erro'); return; }

  const campo = v => { const t = String(v ?? ''); return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const numero = v => Number(v || 0).toFixed(2).replace('.', ',');
  const linhas = [['Data', 'Mês', 'Espaço', 'Descrição', 'Categoria', 'Tipo', 'Situação', 'Valor original', 'Valor efetivo']];
  lancamentos.forEach(t => linhas.push([
    t.dataEf.split('-').reverse().join('/'),
    rotuloMes(chaveDoIso(t.dataEf)),
    t.contexto === 'empresa' ? 'Empresa' : 'Pessoal',
    t.descricao,
    infoCategoria(t.categoria, t.contexto, t.tipo).rotulo,
    t.tipo === 'entrada' ? 'Receita' : 'Despesa',
    t.status === 'pendente' ? 'Pendente' : 'Pago',
    numero(t.valor),
    numero(valorEfetivo(t)),
  ]));

  const csv  = '﻿' + linhas.map(l => l.map(campo).join(';')).join('\r\n');
  const url  = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: `controle-financeiro-${estado.contexto}-${rel.periodo ? `ultimos-${rel.periodo}-meses` : 'tudo'}.csv`,
  });
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast(`${plural(lancamentos.length, 'lançamento exportado', 'lançamentos exportados')}.`);
}

/* ------------------------------------------------------------------ *
 *  Ações
 * ------------------------------------------------------------------ */

registrarAcoes({
  'periodo-relatorio': ({ valor }) => {
    rel.periodo = Number(valor);
    avisarMudanca();
  },
  'alternar-tabela': ({ id }, botao) => {
    rel.tabelas[id] = !rel.tabelas[id];
    const tabela = document.querySelector(`#card-${id} .tabela-wrap`);
    if (tabela) tabela.hidden = !rel.tabelas[id];
    botao.innerHTML = `${icone('tabela')}${rel.tabelas[id] ? 'Ocultar tabela' : 'Ver tabela'}`;
    botao.setAttribute('aria-expanded', String(rel.tabelas[id]));
  },
  'drill-descricao': ({ chave }) => abrirLancamentos(chave),
  'exportar-csv': exportarCsv,
});

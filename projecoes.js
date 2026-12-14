import {
  estado, doMes, resumir, pendentes, valorEfetivo, metaDoMes, fmt, fmtCompacto, plural,
  rotuloMes, nomeMes, mesCurto, anoDe, chaveHoje, diasNoMes, diaDoIso, hojeIso,
  COR_RECEITA, COR_DESPESA,
} from './core.js';
import { icone, cabecalhoPagina, barraContexto } from './ui.js';
import { montar, graficoLinhas, ticksBonitos, colunaCima, legenda, ligarDicas } from './graficos.js';
import { linhaTransacao } from './transacoes.js';

/** Média de receitas e despesas pagas dos últimos n meses com movimento antes de `chave`. */
function mediaRecente(chave, n = 3) {
  const meses = [];
  for (let k = chave - 1; k >= chave - 12 && meses.length < n; k--) {
    const r = resumir(doMes(k));
    if (r.receitas || r.despesas) meses.push({ chave: k, ...r });
  }
  if (!meses.length) return null;
  const media = campo => meses.reduce((a, m) => a + m[campo], 0) / meses.length;
  return { meses, receitas: media('receitas'), despesas: media('despesas') };
}

export function renderizarProjecoes(el) {
  const c = estado.mesSel;
  const r = resumir(doMes(c));
  const media = mediaRecente(c);
  const pend = pendentes();
  const aPagar = pend.filter(t => t.tipo === 'saida');
  const totalPagar = aPagar.reduce((a, t) => a + valorEfetivo(t), 0);
  const vencidas = aPagar.filter(t => t.dataEf < hojeIso()).length;
  const baseMedia = media ? media.meses.map(m => mesCurto(m.chave)).reverse().join(', ') : '';

  el.innerHTML = `
    ${cabecalhoPagina({
      eyebrow: 'Projeções',
      titulo:  'Um olhar para o futuro.',
      sub:     'Antecipe o fim do mês e os próximos meses com base no que você já lançou.',
    })}
    ${barraContexto()}
    <section class="kpis kpis--3">
      <article class="kpi kpi--destaque${r.saldoPrevisto < 0 ? ' kpi--negativo' : ''}">
        <div class="kpi__topo"><span class="kpi__rotulo">Saldo previsto em ${nomeMes(c).toLowerCase()}</span><span class="kpi__icone">${icone('projecoes')}</span></div>
        <strong class="kpi__valor">${fmt(r.saldoPrevisto)}</strong>
        <span class="kpi__nota"><i class="ponto"></i>Pago e pendente do mês, somados</span>
        <svg class="kpi__arco" viewBox="0 0 120 120" aria-hidden="true"><circle cx="120" cy="120" r="80"/></svg>
      </article>
      <article class="kpi">
        <div class="kpi__topo"><span class="kpi__rotulo">Gasto médio mensal</span><span class="kpi__icone kpi__icone--laranja">${icone('seta-saida')}</span></div>
        <strong class="kpi__valor">${media ? fmt(media.despesas) : '—'}</strong>
        <span class="kpi__nota"><i class="ponto" style="--cor:var(--laranja-600)"></i>${media ? `Média de ${baseMedia}` : 'Sem meses anteriores com movimento'}</span>
      </article>
      <a class="kpi kpi--link" href="#/projecoes" data-acao="rolar-para" data-alvo="pendentes">
        <div class="kpi__topo"><span class="kpi__rotulo">Contas pendentes</span><span class="kpi__icone kpi__icone--amarelo">${icone('calendario')}</span></div>
        <strong class="kpi__valor">${fmt(totalPagar)}</strong>
        <span class="kpi__nota"><i class="ponto" style="--cor:var(--amarelo-600)"></i>${aPagar.length ? `${plural(aPagar.length, 'conta', 'contas')}${vencidas ? ` · ${plural(vencidas, 'vencida', 'vencidas')}` : ''}` : 'Nada a pagar'}</span>
      </a>
    </section>
    ${cardRitmo(c, r)}
    ${cardProximos(c, media)}
    ${cardPendentes(pend)}`;

  const ritmo = el.querySelector('#grafico-ritmo');
  if (ritmo && dadosRitmo) montar(ritmo, graficoLinhas(dadosRitmo));
  const proximos = el.querySelector('#grafico-proximos');
  if (proximos) montar(proximos, desenharProximos);
}

/* ------------------------------------------------------------------ *
 *  Ritmo de gastos do mês
 *  A linha tracejada é o ritmo que fecharia o mês exatamente na renda.
 * ------------------------------------------------------------------ */

let dadosRitmo = null;

function cardRitmo(c, r) {
  dadosRitmo = null;
  const hoje = chaveHoje();
  const mes = nomeMes(c).toLowerCase();
  const topo = (sub) => `
    <header class="card__topo"><div>
      <h2 class="card__titulo">Ritmo de gastos · ${nomeMes(c)}</h2>
      <p class="card__sub">${sub}</p>
    </div></header>`;

  if (c > hoje) {
    return `<section class="card">${topo('Mês que ainda não começou')}
      <div class="numeros">
        <div><span>Receitas lançadas</span><strong>${fmt(r.receitasTotal)}</strong></div>
        <div><span>Despesas lançadas</span><strong>${fmt(r.despesasTotal)}</strong></div>
        <div><span>Saldo previsto</span><strong>${fmt(r.saldoPrevisto)}</strong></div>
      </div></section>`;
  }

  const dias = diasNoMes(c);
  const ultimoDia = c === hoje ? new Date().getDate() : dias;
  const porDia = new Array(dias).fill(0);
  doMes(c).filter(t => t.tipo === 'saida' && t.status === 'pago')
    .forEach(t => { porDia[diaDoIso(t.dataEf) - 1] += valorEfetivo(t); });
  let soma = 0;
  const acumulado = porDia.map((v, i) => (i < ultimoDia ? +(soma += v).toFixed(2) : null));

  if (!soma) {
    return `<section class="card">${topo('Despesas pagas, acumuladas dia a dia')}
      <p class="grafico__vazio">Nenhuma despesa paga em ${mes} ainda.</p></section>`;
  }

  const base = metaDoMes(c) || r.receitasTotal;
  const ideal = base > 0 ? porDia.map((_, i) => +((base / dias) * (i + 1)).toFixed(2)) : null;
  const noRitmo = ideal ? ideal[ultimoDia - 1] : 0;
  const acima = ideal && soma > noRitmo;
  const ritmoDia = soma / ultimoDia;
  const rotulos = Array.from({ length: dias }, (_, i) => `${String(i + 1).padStart(2, '0')} ${mesCurto(c)}`);

  dadosRitmo = {
    series: [
      { nome: 'Gasto acumulado', cor: COR_DESPESA, valores: acumulado, area: true },
      ...(ideal ? [{ nome: 'Ritmo ideal', cor: '#8a958f', valores: ideal, referencia: true }] : []),
    ],
    rotulosX: rotulos,
    marcasX:  [...new Set([0, 6, 12, 18, 24, dias - 1])],
    rotuloAria: `Despesas acumuladas em ${rotuloMes(c)}${ideal ? ', comparadas ao ritmo que fecha o mês na renda' : ''}`,
    dica: i => `
      <strong>${rotulos[i]}</strong>
      ${acumulado[i] == null ? '<span>Esse dia ainda não chegou.</span>' : `
        <span><i style="--cor:${COR_DESPESA}"></i>Acumulado <b>${fmt(acumulado[i])}</b></span>
        <span>No dia <b>${fmt(porDia[i])}</b></span>`}
      ${ideal ? `<span class="tip__total">Ritmo ideal <b>${fmt(ideal[i])}</b></span>` : ''}`,
  };

  const sub = c === hoje
    ? (ideal ? `Até hoje você está ${acima ? '<b>acima</b>' : 'dentro'} do ritmo que fecha o mês na renda` : 'Despesas pagas, acumuladas dia a dia')
    : `Como foram os gastos de ${mes}`;

  return `
    <section class="card">
      ${topo(sub)}
      ${legenda([
        { cor: COR_DESPESA, rotulo: 'Gasto acumulado' },
        ...(ideal ? [{ cor: '#8a958f', rotulo: `Ritmo ideal (renda de ${fmt(base)})`, tracejado: true }] : []),
      ])}
      <div class="grafico" id="grafico-ritmo"></div>
      <div class="numeros">
        <div><span>${c === hoje ? 'Gasto até hoje' : 'Gasto no mês'}</span><strong>${fmt(soma)}</strong></div>
        <div><span>Média por dia</span><strong>${fmt(ritmoDia)}</strong></div>
        ${c === hoje ? `<div><span>No ritmo atual, fecha em</span><strong>${fmt(ritmoDia * dias)}</strong></div>` : ''}
        ${base ? `<div><span>${c === hoje ? 'Ainda cabe no mês' : 'Sobrou da renda'}</span><strong>${fmt(base - (c === hoje ? r.despesasTotal : soma))}</strong></div>` : ''}
      </div>
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Próximos 6 meses
 *  Usa o que já está lançado (pago ou pendente). Sem lançamentos,
 *  usa a média recente; despesas nunca ficam abaixo da média.
 * ------------------------------------------------------------------ */

let linhasProximos = [];

function cardProximos(c, media) {
  let acumulado = 0;
  linhasProximos = Array.from({ length: 6 }, (_, i) => {
    const k = c + 1 + i;
    const r = resumir(doMes(k));
    const receitas = r.receitasTotal > 0 ? r.receitasTotal : (media?.receitas || 0);
    const despesas = Math.max(r.despesasTotal, media?.despesas || 0);
    const saldo = receitas - despesas;
    acumulado += saldo;
    return {
      chave: k, receitas, despesas, saldo, acumulado,
      recLancada: r.receitasTotal, desLancada: r.despesasTotal,
      recEstimada: r.receitasTotal === 0 && receitas > 0,
      desEstimada: despesas > r.despesasTotal,
    };
  });

  const vazio = linhasProximos.every(l => !l.receitas && !l.despesas);
  const marca = (estimado) => (estimado ? ' <small class="estimado">estimado</small>' : '');

  return `
    <section class="card">
      <header class="card__topo"><div>
        <h2 class="card__titulo">Próximos 6 meses</h2>
        <p class="card__sub">O que já está lançado${media ? '; sem lançamentos, a média dos últimos meses' : ''}</p>
      </div></header>
      ${vazio ? '<p class="grafico__vazio">Ainda não há lançamentos futuros nem histórico para estimar.</p>' : `
        ${legenda([
          { cor: COR_RECEITA, rotulo: 'Receitas' },
          { cor: COR_DESPESA, rotulo: 'Despesas' },
          { cor: '#8a958f', rotulo: 'Parte clara: estimada pela média', clara: true },
        ])}
        <div class="grafico" id="grafico-proximos"></div>
        <div class="tabela-wrap">
          <table class="tabela">
            <thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Sobra</th><th>Sobra acumulada</th></tr></thead>
            <tbody>${linhasProximos.map(l => `
              <tr>
                <td>${rotuloMes(l.chave)}</td>
                <td>${fmt(l.receitas)}${marca(l.recEstimada)}</td>
                <td>${fmt(l.despesas)}${marca(l.desEstimada)}</td>
                <td class="${l.saldo < 0 ? 'neg' : ''}">${fmt(l.saldo)}</td>
                <td class="${l.acumulado < 0 ? 'neg' : ''}">${fmt(l.acumulado)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
    </section>`;
}

function desenharProximos(W) {
  const linhas = linhasProximos;
  const H = 240, mE = 54, mD = 16, mT = 14, mB = 32;
  const larg = W - mE - mD, alt = H - mT - mB;
  const ticks = ticksBonitos(Math.max(1, ...linhas.flatMap(l => [l.receitas, l.despesas])), 4);
  const topo = ticks[ticks.length - 1];
  const y = v => mT + alt * (1 - v / topo);
  const base = mT + alt;
  const banda = larg / linhas.length;
  const bw = Math.max(6, Math.min(24, (banda - 18) / 2));
  const f = v => v.toFixed(1);

  const grade = ticks.map(t => `
    <line class="g-grade" x1="${mE}" x2="${W - mD}" y1="${f(y(t))}" y2="${f(y(t))}"/>
    <text class="g-tick" x="${mE - 10}" y="${f(y(t) + 4)}" text-anchor="end">${fmtCompacto(t)}</text>`).join('');

  /** Coluna com a parte lançada embaixo e a estimada (clara) em cima, separadas por 2px. */
  const coluna = (x, total, lancado, cor) => {
    if (total <= 0) return '';
    const parteLancada = Math.min(lancado, total);
    if (parteLancada >= total) return `<path d="${colunaCima(x, y(total), bw, base - y(total))}" fill="${cor}"/>`;
    const yL = y(parteLancada);
    const solida = parteLancada > 0 ? `<rect x="${x}" y="${f(yL)}" width="${bw}" height="${f(base - yL)}" fill="${cor}"/>` : '';
    const topoEst = y(total), fimEst = parteLancada > 0 ? yL - 2 : base;
    return `${solida}${fimEst - topoEst > 0.5 ? `<path d="${colunaCima(x, topoEst, bw, fimEst - topoEst)}" fill="${cor}" opacity="0.35"/>` : ''}`;
  };

  const colunas = linhas.map((l, i) => {
    const cx = mE + banda * i + banda / 2;
    return coluna(cx - bw - 1, l.receitas, l.recEstimada ? 0 : l.receitas, COR_RECEITA)
         + coluna(cx + 1, l.despesas, l.desLancada, COR_DESPESA);
  }).join('');

  const rotulos = linhas.map((l, i) => {
    const virada = i > 0 && anoDe(l.chave) !== anoDe(linhas[i - 1].chave);
    return `<text class="g-tick" x="${f(mE + banda * i + banda / 2)}" y="${H - 8}" text-anchor="middle">${mesCurto(l.chave)}${virada ? `/${String(anoDe(l.chave)).slice(2)}` : ''}</text>`;
  }).join('');

  const alvos = linhas.map((l, i) => `
    <rect class="g-alvo" x="${f(mE + banda * i)}" y="${mT}" width="${f(banda)}" height="${alt}" data-i="${i}" tabindex="0"
          aria-label="${rotuloMes(l.chave)}: receitas ${fmt(l.receitas)}, despesas ${fmt(l.despesas)}"/>`).join('');

  const dicas = linhas.map(l => `
    <strong>${rotuloMes(l.chave)}</strong>
    <span><i style="--cor:${COR_RECEITA}"></i>Receitas <b>${fmt(l.receitas)}</b></span>
    ${l.recEstimada ? '<span class="tip__nota">estimadas pela média</span>' : ''}
    <span><i style="--cor:${COR_DESPESA}"></i>Despesas <b>${fmt(l.despesas)}</b></span>
    ${l.desEstimada ? `<span class="tip__nota">${fmt(l.desLancada)} lançadas + ${fmt(l.despesas - l.desLancada)} pela média</span>` : ''}
    <span class="tip__total">Sobra <b>${fmt(l.saldo)}</b></span>`);

  return {
    svg: `<svg class="g-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Receitas e despesas previstas para os próximos 6 meses">
      ${grade}<line class="g-eixo" x1="${mE}" x2="${W - mD}" y1="${base}" y2="${base}"/>${colunas}${rotulos}${alvos}</svg>`,
    ligar: container => ligarDicas(container, dicas),
  };
}

/* ------------------------------------------------------------------ *
 *  Contas pendentes (todos os meses do espaço)
 * ------------------------------------------------------------------ */

function cardPendentes(pend) {
  const pagar = pend.filter(t => t.tipo === 'saida');
  const receber = pend.filter(t => t.tipo === 'entrada');
  const total = lista => lista.reduce((a, t) => a + valorEfetivo(t), 0);
  return `
    <section class="card" id="pendentes">
      <header class="card__topo"><div>
        <h2 class="card__titulo">Contas pendentes</h2>
        <p class="card__sub">${pend.length
          ? `${fmt(total(pagar))} a pagar${receber.length ? ` · ${fmt(total(receber))} a receber` : ''}, em todos os meses`
          : 'Tudo em dia'}</p>
      </div></header>
      ${pend.length
        ? `<ul class="lista-trans">${pend.map(t => linhaTransacao(t)).join('')}</ul>`
        : '<p class="grafico__vazio">Nenhuma conta a pagar nem valor a receber pendente.</p>'}
    </section>`;
}


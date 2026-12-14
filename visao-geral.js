import {
  estado, doMes, resumir, ordenarPorData, valorEfetivo, metaDoMes, infoCategoria,
  fmt, fmtPct, pct, plural, rotuloMes, nomeMes, mesCurto, chaveHoje, diasNoMes, diaDoIso,
  COR_RECEITA, COR_DESPESA, COR_NEUTRA, avisarMudanca,
} from './core.js';
import { icone, cabecalhoPagina, barraContexto, linhaAviso, registrarMudancas } from './ui.js';
import { montar, graficoLinhas, rosca, legenda, ligarDicas } from './graficos.js';
import { linhaTransacao } from './transacoes.js';

let modoFluxo = 'mes';   // 'mes' (dia a dia, acumulado) | '6m' (totais por mês)

export function renderizarVisaoGeral(el) {
  const empresa = estado.contexto === 'empresa';
  const lista = doMes();
  const r = resumir(lista);

  el.innerHTML = `
    ${cabecalhoPagina({
      eyebrow: 'Mais clareza. Mais controle.',
      titulo:  empresa ? 'Sua empresa, em perspectiva.' : 'Seu dinheiro, em perspectiva.',
      sub:     empresa ? 'Tudo o que você precisa para cuidar das finanças da sua empresa.'
                       : 'Tudo o que você precisa para cuidar da sua vida financeira.',
    })}
    ${barraContexto()}
    ${aviso(lista, r)}
    <section class="kpis" aria-label="Resumo de ${rotuloMes(estado.mesSel)}">${cardsResumo(r)}</section>
    <div class="grade grade--fluxo">
      ${cardFluxo()}
      ${cardCategorias(lista)}
    </div>
    <div class="grade grade--metade">
      ${cardFuturo(r)}
      ${cardEquilibrio(r)}
    </div>
    ${cardRecentes(lista)}`;

  montarFluxo(el.querySelector('#grafico-fluxo'));
  const roscaEl = el.querySelector('.rosca');
  if (roscaEl) ligarDicas(roscaEl, dicasRosca);
}

/* ------------------------------------------------------------------ *
 *  Linha de aviso
 * ------------------------------------------------------------------ */

function aviso(lista, r) {
  const mes = nomeMes(estado.mesSel).toLowerCase();
  if (estado.demo) {
    return linhaAviso({ texto: 'Você está explorando com dados de exemplo.', tom: 'laranja', link: 'Comece com seus dados', acao: 'sair-demo' });
  }
  if (!lista.length) {
    return linhaAviso({ texto: `Nenhum lançamento em ${mes} ainda.`, link: 'Adicionar o primeiro', acao: 'nova-transacao' });
  }
  if (r.vencidas) {
    return linhaAviso({ texto: `${plural(r.vencidas, 'conta vencida', 'contas vencidas')} em ${mes}.`, tom: 'alerta', link: 'Ver pendentes', acao: 'ver-pendentes' });
  }
  if (r.qtdAPagar) {
    return linhaAviso({ texto: `${plural(r.qtdAPagar, 'conta', 'contas')} a pagar em ${mes}, somando ${fmt(r.aPagar)}.`, tom: 'laranja', link: 'Ver pendentes', acao: 'ver-pendentes' });
  }
  return linhaAviso({ texto: `${plural(lista.length, 'lançamento', 'lançamentos')} em ${mes}. Tudo em dia.`, tom: 'verde', link: 'Ver transações', href: '#/transacoes' });
}

/* ------------------------------------------------------------------ *
 *  Cards do topo
 * ------------------------------------------------------------------ */

function cardsResumo(r) {
  const notaReceber = r.qtdAReceber ? ` · ${fmt(r.aReceber)} a receber` : '';
  const notaPagar = r.qtdAPagar
    ? `${plural(r.qtdAPagar, 'lançamento pendente', 'lançamentos pendentes')}${r.vencidas ? ` · ${plural(r.vencidas, 'vencida', 'vencidas')}` : ''}`
    : 'Nada pendente neste mês';

  return `
    <article class="kpi kpi--destaque${r.saldo < 0 ? ' kpi--negativo' : ''}">
      <div class="kpi__topo"><span class="kpi__rotulo">Saldo disponível</span><span class="kpi__icone">${icone('carteira')}</span></div>
      <strong class="kpi__valor">${fmt(r.saldo)}</strong>
      <span class="kpi__nota"><i class="ponto"></i>Receitas menos despesas pagas</span>
      <svg class="kpi__arco" viewBox="0 0 120 120" aria-hidden="true"><circle cx="120" cy="120" r="80"/></svg>
    </article>
    <article class="kpi">
      <div class="kpi__topo"><span class="kpi__rotulo">Receitas do mês</span><span class="kpi__icone kpi__icone--verde">${icone('seta-entrada')}</span></div>
      <strong class="kpi__valor">${fmt(r.receitas)}</strong>
      <span class="kpi__nota"><i class="ponto" style="--cor:var(--verde-600)"></i>${plural(r.qtdReceitas, 'entrada confirmada', 'entradas confirmadas')}${notaReceber}</span>
    </article>
    <article class="kpi">
      <div class="kpi__topo"><span class="kpi__rotulo">Despesas do mês</span><span class="kpi__icone kpi__icone--laranja">${icone('seta-saida')}</span></div>
      <strong class="kpi__valor">${fmt(r.despesas)}</strong>
      <span class="kpi__nota"><i class="ponto" style="--cor:var(--laranja-600)"></i>${plural(r.qtdDespesas, 'saída confirmada', 'saídas confirmadas')}</span>
    </article>
    <a class="kpi kpi--link" href="#/transacoes" data-acao="ver-pendentes" aria-label="A pagar: ${fmt(r.aPagar)}. Ver pendentes">
      <div class="kpi__topo"><span class="kpi__rotulo">A pagar</span><span class="kpi__icone kpi__icone--amarelo">${icone('calendario')}</span></div>
      <strong class="kpi__valor">${fmt(r.aPagar)}</strong>
      <span class="kpi__nota"><i class="ponto" style="--cor:var(--amarelo-600)"></i>${notaPagar}</span>
    </a>`;
}

/* ------------------------------------------------------------------ *
 *  Fluxo de caixa
 * ------------------------------------------------------------------ */

function cardFluxo() {
  const atual = estado.mesSel === chaveHoje();
  return `
    <section class="card">
      <header class="card__topo">
        <div>
          <h2 class="card__titulo">Fluxo de caixa</h2>
          <p class="card__sub">Acompanhe suas entradas e saídas</p>
        </div>
        <label class="seletor seletor--sm">
          <span class="sr">Período do gráfico</span>
          <select data-mudanca="fluxo-modo">
            <option value="mes" ${modoFluxo === 'mes' ? 'selected' : ''}>${atual ? 'Este mês' : nomeMes(estado.mesSel)}</option>
            <option value="6m" ${modoFluxo === '6m' ? 'selected' : ''}>Últimos 6 meses</option>
          </select>${icone('chev-baixo')}
        </label>
      </header>
      <div class="card__meio">
        ${legenda([{ cor: COR_RECEITA, rotulo: 'Receitas' }, { cor: COR_DESPESA, rotulo: 'Despesas' }])}
        <span class="card__nota">${modoFluxo === 'mes' ? 'Valores acumulados' : 'Totais por mês'}</span>
      </div>
      <div class="grafico" id="grafico-fluxo"></div>
    </section>`;
}

const dicaLinha = (titulo, receitas, despesas) => `
  <strong>${titulo}</strong>
  <span><i style="--cor:${COR_RECEITA}"></i>Receitas <b>${fmt(receitas)}</b></span>
  <span><i style="--cor:${COR_DESPESA}"></i>Despesas <b>${fmt(despesas)}</b></span>
  <span class="tip__total">Saldo <b>${fmt(receitas - despesas)}</b></span>`;

function dadosFluxoMes() {
  const c = estado.mesSel, dias = diasNoMes(c);
  const rec = new Array(dias).fill(0), des = new Array(dias).fill(0);
  doMes().filter(t => t.status === 'pago').forEach(t => {
    (t.tipo === 'entrada' ? rec : des)[diaDoIso(t.dataEf) - 1] += valorEfetivo(t);
  });
  if (!rec.some(Boolean) && !des.some(Boolean)) return null;

  // No mês corrente a linha para em hoje: o resto do mês ainda não aconteceu.
  const ultimoDia = c === chaveHoje() ? new Date().getDate() : dias;
  const acumular = arr => { let s = 0; return arr.map((v, i) => (i < ultimoDia ? +(s += v).toFixed(2) : null)); };
  const recAc = acumular(rec), desAc = acumular(des);
  const rotulos = Array.from({ length: dias }, (_, i) => `${String(i + 1).padStart(2, '0')} ${mesCurto(c)}`);
  const marcas = [...new Set([0, 6, 12, 18, 24, dias - 1])].filter(i => i < dias);

  return {
    series:  [{ nome: 'Receitas', cor: COR_RECEITA, valores: recAc, area: true },
              { nome: 'Despesas', cor: COR_DESPESA, valores: desAc }],
    rotulosX: rotulos,
    marcasX:  marcas,
    rotuloAria: `Receitas e despesas pagas, acumuladas dia a dia em ${rotuloMes(c)}`,
    dica: i => (recAc[i] == null
      ? `<strong>${rotulos[i]}</strong><span>Esse dia ainda não chegou.</span>`
      : dicaLinha(rotulos[i], recAc[i], desAc[i])),
  };
}

function dadosFluxo6m() {
  const chaves = Array.from({ length: 6 }, (_, i) => estado.mesSel - 5 + i);
  const meses = chaves.map(c => resumir(doMes(c)));
  if (!meses.some(m => m.receitas || m.despesas)) return null;
  const rotulos = chaves.map(c => mesCurto(c));
  return {
    series:  [{ nome: 'Receitas', cor: COR_RECEITA, valores: meses.map(m => m.receitas), area: true },
              { nome: 'Despesas', cor: COR_DESPESA, valores: meses.map(m => m.despesas) }],
    rotulosX: rotulos,
    marcasX:  chaves.map((_, i) => i),
    rotuloAria: 'Receitas e despesas pagas nos últimos 6 meses',
    dica: i => dicaLinha(rotuloMes(chaves[i]), meses[i].receitas, meses[i].despesas),
  };
}

function montarFluxo(alvo) {
  if (!alvo) return;
  const dados = modoFluxo === 'mes' ? dadosFluxoMes() : dadosFluxo6m();
  if (!dados) {
    alvo.innerHTML = `<p class="grafico__vazio">${modoFluxo === 'mes'
      ? `Nenhuma receita ou despesa paga em ${nomeMes(estado.mesSel).toLowerCase()} ainda.`
      : 'Nada pago nos últimos 6 meses.'}</p>`;
    return;
  }
  montar(alvo, graficoLinhas(dados));
}

registrarMudancas({ 'fluxo-modo': valor => { modoFluxo = valor; avisarMudanca(); } });

/* ------------------------------------------------------------------ *
 *  Para onde vai seu dinheiro (rosca por categoria)
 *
 *  As 5 maiores categorias, da maior para a menor; o resto vira "Outros".
 *  A cor é da categoria (não da posição), então não muda de um mês para outro.
 * ------------------------------------------------------------------ */

let dicasRosca = [];

function cardCategorias(lista) {
  const despesas = lista.filter(t => t.tipo === 'saida' && t.status === 'pago');
  const total = despesas.reduce((a, t) => a + valorEfetivo(t), 0);

  const topo = `
    <header class="card__topo">
      <div>
        <h2 class="card__titulo">Para onde vai seu dinheiro?</h2>
        <p class="card__sub">Despesas por categoria</p>
      </div>
      <a class="icone-btn" href="#/relatorios" title="Ver relatórios" aria-label="Ver relatórios">${icone('relatorios')}</a>
    </header>`;

  if (!total) {
    return `<section class="card card--categorias">${topo}
      <p class="grafico__vazio">Sem despesas pagas em ${nomeMes(estado.mesSel).toLowerCase()}.</p></section>`;
  }

  const porCategoria = new Map();
  despesas.forEach(t => porCategoria.set(t.categoria || '', (porCategoria.get(t.categoria || '') || 0) + valorEfetivo(t)));

  const nomeadas = [...porCategoria].filter(([id]) => id && id !== 'outros').sort((a, b) => b[1] - a[1]);
  const principais = nomeadas.slice(0, 5);
  const dobradas = nomeadas.slice(5);
  const outros = (porCategoria.get('outros') || 0) + dobradas.reduce((a, [, v]) => a + v, 0);
  const semCategoria = porCategoria.get('') || 0;

  const fatias = principais.map(([id, valor]) => {
    const info = infoCategoria(id, estado.contexto, 'saida');
    return { id, rotulo: info.rotulo, cor: info.cor, valor };
  });
  if (outros) fatias.push({
    id: dobradas.length ? '' : 'outros', rotulo: 'Outros', cor: COR_NEUTRA, valor: outros,
    inclui: dobradas.map(([id]) => infoCategoria(id, estado.contexto, 'saida').rotulo),
  });
  if (semCategoria) fatias.push({ id: '__sem', rotulo: 'Sem categoria', cor: infoCategoria('').cor, valor: semCategoria });

  dicasRosca = fatias.map(f => `
    <strong>${f.rotulo}</strong>
    <span><i style="--cor:${f.cor}"></i>${fmt(f.valor)} <b>${fmtPct(pct(f.valor, total))}</b></span>
    ${f.inclui?.length ? `<span class="tip__nota">Inclui ${f.inclui.join(', ')}</span>` : ''}`);

  return `
    <section class="card card--categorias">
      ${topo}
      ${rosca({
        fatias,
        centro: { rotulo: 'Total de despesas', valor: fmt(total) },
        rotuloAria: `Despesas por categoria em ${rotuloMes(estado.mesSel)}: ${fatias.map(f => `${f.rotulo} ${fmtPct(pct(f.valor, total))}`).join(', ')}`,
      })}
      <ul class="legenda-categorias">
        ${fatias.map(f => `
          <li><button data-acao="ver-categoria" data-categoria="${f.id}" title="Ver lançamentos de ${f.rotulo}">
            <i class="ponto" style="--cor:${f.cor}"></i><span>${f.rotulo}</span><b>${fmtPct(Math.round(pct(f.valor, total)))}</b>
          </button></li>`).join('')}
      </ul>
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Um olhar para o futuro
 * ------------------------------------------------------------------ */

function cardFuturo(r) {
  const c = estado.mesSel, hoje = chaveHoje();
  const mes = nomeMes(c).toLowerCase();
  let frase, extra = '';

  if (c < hoje) {
    frase = `Você fechou ${mes} com <strong>${fmt(r.saldo)}</strong> de saldo.`;
    if (r.qtdAPagar || r.qtdAReceber) extra = `Ainda há ${plural(r.qtdAPagar + r.qtdAReceber, 'lançamento pendente', 'lançamentos pendentes')} nesse mês.`;
  } else {
    frase = `Se tudo o que está lançado se confirmar, você termina ${mes} com <strong>${fmt(r.saldoPrevisto)}</strong>.`;
    if (c === hoje && r.despesas > 0) {
      const dia = new Date().getDate();
      const ritmo = r.despesas / dia;
      extra = `No ritmo atual (${fmt(ritmo)} por dia), os gastos do mês chegam a ${fmt(ritmo * diasNoMes(c))}.`;
    }
  }

  return `
    <section class="card card--futuro">
      <header class="card__topo">
        <p class="eyebrow eyebrow--icone"><span class="selo-icone">${icone('projecoes')}</span>Um olhar para o futuro</p>
        <a class="btn btn--claro btn--sm" href="#/projecoes">Projeções</a>
      </header>
      <p class="futuro__frase">${frase}</p>
      ${extra ? `<p class="futuro__extra">${extra}</p>` : ''}
      <div class="futuro__chips">
        <span><i class="ponto" style="--cor:var(--amarelo-600)"></i>Falta pagar <b>${fmt(r.aPagar)}</b></span>
        <span><i class="ponto" style="--cor:var(--verde-600)"></i>A receber <b>${fmt(r.aReceber)}</b></span>
      </div>
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Seu equilíbrio financeiro (regra 50-30-20)
 * ------------------------------------------------------------------ */

export function avaliarEquilibrio(base, gastos) {
  const pGastos = pct(gastos, base);
  const sobra   = base - gastos;
  const pSobra  = pct(Math.max(0, sobra), base);
  let status, texto;
  if (sobra < 0)                         { status = 'critico'; texto = 'Gastos acima da renda'; }
  else if (pSobra >= 20 && pGastos <= 50) { status = 'bom';     texto = 'Equilibrado'; }
  else if (pSobra >= 20)                  { status = 'atencao'; texto = 'Gastos acima de 50%'; }
  else                                    { status = 'atencao'; texto = 'Guardando menos de 20%'; }
  // Cor de cada barra: vermelho só quando os gastos passam da renda.
  const statusGastos = pGastos > 100 ? 'critico' : pGastos > 50 ? 'atencao' : 'bom';
  const statusSobra  = pSobra >= 20 ? 'bom' : sobra > 0 ? 'atencao' : 'critico';
  return { pGastos, pSobra, sobra, status, texto, statusGastos, statusSobra };
}

export function barraMeta({ rotulo, valor, percentual, meta, status }) {
  return `
    <div class="medidor">
      <div class="medidor__linha"><span>${rotulo}</span><span><b>${valor}</b> · ${fmtPct(percentual)}</span></div>
      <div class="medidor__trilho" role="img" aria-label="${rotulo}: ${fmtPct(percentual)} (meta ${meta}%)">
        <div class="medidor__barra medidor__barra--${status}" style="width:${Math.min(100, percentual)}%"></div>
        <div class="medidor__meta" style="left:${meta}%"><span>${meta}%</span></div>
      </div>
    </div>`;
}

function cardEquilibrio(r) {
  const meta = metaDoMes(estado.mesSel);
  const base = meta || r.receitasTotal;
  const gastos = r.despesasTotal;
  const topo = `
    <header class="card__topo">
      <div>
        <h2 class="card__titulo">Seu equilíbrio financeiro</h2>
        <p class="card__sub">Regra 50-30-20: até 50% em gastos, ao menos 20% guardado</p>
      </div>
      <span class="selo-icone selo-icone--suave">${icone('brilho')}</span>
    </header>`;

  if (!base) {
    return `<section class="card card--equilibrio">${topo}
      <p class="grafico__vazio">Lance suas receitas ou defina uma renda de referência para ver o equilíbrio do mês.</p>
      <button class="btn btn--secundario btn--sm" data-acao="abrir-meta">${icone('ajustes')}Definir renda</button>
    </section>`;
  }

  const e = avaliarEquilibrio(base, gastos);

  return `
    <section class="card card--equilibrio">
      ${topo}
      <span class="selo-saude selo-saude--${e.status}">${icone(e.status === 'bom' ? 'check' : 'alerta')}${e.texto}</span>
      ${barraMeta({ rotulo: 'Gastos', valor: fmt(gastos), percentual: e.pGastos, meta: 50, status: e.statusGastos })}
      ${barraMeta({ rotulo: 'Sobra', valor: fmt(Math.max(0, e.sobra)), percentual: e.pSobra, meta: 20, status: e.statusSobra })}
      <footer class="equilibrio__rodape">
        <span>Base: <b>${fmt(base)}</b> · ${meta ? 'renda definida por você' : 'receitas do mês'}</span>
        <button class="btn btn--fantasma btn--sm" data-acao="abrir-meta">${icone('ajustes')}Ajustar</button>
      </footer>
    </section>`;
}

/* ------------------------------------------------------------------ *
 *  Últimos lançamentos
 * ------------------------------------------------------------------ */

function cardRecentes(lista) {
  const recentes = ordenarPorData(lista).slice(0, 5);
  return `
    <section class="card">
      <header class="card__topo">
        <div>
          <h2 class="card__titulo">Últimos lançamentos</h2>
          <p class="card__sub">${plural(lista.length, 'lançamento', 'lançamentos')} em ${nomeMes(estado.mesSel).toLowerCase()}</p>
        </div>
        <a class="link-seta" href="#/transacoes">Ver todas${icone('seta-dir')}</a>
      </header>
      ${recentes.length
        ? `<ul class="lista-trans">${recentes.map(t => linhaTransacao(t, { acoes: false })).join('')}</ul>`
        : `<p class="grafico__vazio">Nenhum lançamento neste mês. <button class="link-seta" data-acao="nova-transacao">Adicionar o primeiro${icone('seta-dir')}</button></p>`}
    </section>`;
}

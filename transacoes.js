import {
  estado, db, recarregar, avisarMudanca, doMes, resumir, ordenarPorData, valorEfetivo,
  fmt, esc, semAcento, lerValor, traduzirErro, infoCategoria, categoriasDe,
  sugerirCategoria, metaDoMes, rotuloMes, dataCurta, dataLonga, hojeIso, isoLocal,
  chaveDe, chaveDoIso, anoDe, mesDe, diasNoMes,
} from './core.js';
import {
  icone, cabecalhoPagina, barraContexto, estadoVazio, registrarAcoes, registrarMudancas,
  abrirModal, fecharModal, confirmar, comCarregando, toast, navegar,
} from './ui.js';

const achar = id => estado.transacoes.find(t => t.id === id);
const nomeEspaco = ctx => (ctx === 'empresa' ? 'Minha empresa' : 'Minha vida financeira');

/* ------------------------------------------------------------------ *
 *  Linha de lançamento (usada aqui e na visão geral)
 * ------------------------------------------------------------------ */

export function linhaTransacao(t, { acoes = true } = {}) {
  const info     = infoCategoria(t.categoria, t.contexto, t.tipo);
  const entrada  = t.tipo === 'entrada';
  const valor    = valorEfetivo(t);
  const abatido  = valor < Number(t.valor);
  const pendente = t.status === 'pendente';
  const vencida  = pendente && t.dataEf < hojeIso();

  const selo = pendente ? `
    <span class="selo-status${vencida ? ' selo-status--vencida' : ''}">
      ${icone(vencida ? 'alerta' : 'relogio')}${vencida ? (entrada ? 'Atrasado' : 'Vencida') : entrada ? 'A receber' : 'A pagar'}
    </span>` : '';

  const rotuloStatus = pendente ? (entrada ? 'Marcar como recebido' : 'Marcar como pago') : 'Voltar para pendente';
  const botoes = acoes ? `
    <div class="trans__acoes">
      <button class="icone-btn icone-btn--sm${pendente ? ' icone-btn--confirmar' : ''}" data-acao="alternar-status" data-id="${t.id}" title="${rotuloStatus}" aria-label="${rotuloStatus}: ${esc(t.descricao)}">${icone(pendente ? 'check' : 'relogio')}</button>
      <button class="icone-btn icone-btn--sm" data-acao="editar-transacao" data-id="${t.id}" title="Editar" aria-label="Editar ${esc(t.descricao)}">${icone('editar')}</button>
      ${!entrada && valor > 0 ? `<button class="icone-btn icone-btn--sm" data-acao="abater-transacao" data-id="${t.id}" title="Registrar abatimento" aria-label="Registrar abatimento em ${esc(t.descricao)}">${icone('abater')}</button>` : ''}
      <button class="icone-btn icone-btn--sm icone-btn--perigo" data-acao="remover-transacao" data-id="${t.id}" title="Remover" aria-label="Remover ${esc(t.descricao)}">${icone('lixeira')}</button>
    </div>` : '';

  return `
    <li class="trans${pendente ? ' trans--pendente' : ''}">
      <span class="trans__icone" style="--cor:${info.cor}">${icone(entrada ? 'seta-entrada' : 'seta-saida')}</span>
      <div class="trans__info">
        <span class="trans__desc">${esc(t.descricao)}</span>
        <span class="trans__meta">${esc(info.rotulo)} · ${dataCurta(t.dataEf)}${abatido ? ` · abatido de ${fmt(t.valor)}` : ''}</span>
      </div>
      ${botoes}
      ${selo}
      <span class="trans__valor${entrada ? ' trans__valor--entrada' : ''}">${entrada ? '+' : '−'} ${fmt(valor)}</span>
    </li>`;
}

/* ------------------------------------------------------------------ *
 *  Página
 * ------------------------------------------------------------------ */

const FILTROS_TIPO = [
  { valor: 'todas',     rotulo: 'Todas',     conta: () => true },
  { valor: 'entrada',   rotulo: 'Receitas',  conta: t => t.tipo === 'entrada' },
  { valor: 'saida',     rotulo: 'Despesas',  conta: t => t.tipo === 'saida' },
  { valor: 'pendentes', rotulo: 'Pendentes', conta: t => t.status === 'pendente' },
];

function filtrar(lista) {
  const f = estado.filtros;
  const filtroTipo = FILTROS_TIPO.find(x => x.valor === f.tipo) || FILTROS_TIPO[0];
  const busca = semAcento(f.busca.trim().toLowerCase());
  return lista.filter(t => {
    if (!filtroTipo.conta(t)) return false;
    if (f.categoria === '__sem') { if (t.categoria) return false; }
    else if (f.categoria && t.categoria !== f.categoria) return false;
    return !busca || semAcento(t.descricao.toLowerCase()).includes(busca);
  });
}

function htmlFiltrosTipo(lista) {
  return FILTROS_TIPO.map(x => {
    const ativo = estado.filtros.tipo === x.valor;
    return `<button class="filtro${ativo ? ' filtro--ativo' : ''}" data-acao="filtro-tipo" data-valor="${x.valor}" aria-pressed="${ativo}">
      ${x.rotulo}<span class="filtro__conta">${lista.filter(x.conta).length}</span></button>`;
  }).join('');
}

function htmlSeletorCategoria() {
  const vistas = new Set();
  const opcoes = [...categoriasDe(estado.contexto, 'saida'), ...categoriasDe(estado.contexto, 'entrada')]
    .filter(c => !vistas.has(c.id) && vistas.add(c.id));
  const atual = estado.filtros.categoria;
  return `
    <label class="seletor">
      <span class="sr">Filtrar por categoria</span>
      <select data-mudanca="filtro-categoria">
        <option value="">Todas as categorias</option>
        ${opcoes.map(c => `<option value="${c.id}" ${atual === c.id ? 'selected' : ''}>${esc(c.rotulo)}</option>`).join('')}
        <option value="__sem" ${atual === '__sem' ? 'selected' : ''}>Sem categoria</option>
      </select>${icone('chev-baixo')}
    </label>`;
}

function htmlLista(lista) {
  if (!lista.length) {
    return estadoVazio({
      titulo: `Nada lançado em ${rotuloMes(estado.mesSel).toLowerCase()}`,
      texto:  'Registre receitas, despesas e contas a pagar para acompanhar o mês.',
      botao:  'Nova transação',
    });
  }
  const filtradas = filtrar(lista);
  if (!filtradas.length) {
    return estadoVazio({
      titulo: 'Nenhum lançamento com esses filtros',
      texto:  'Tente outra busca ou mostre todos os lançamentos do mês.',
      botao:  'Limpar filtros', acao: 'limpar-filtros',
    });
  }

  const porDia = new Map();
  ordenarPorData(filtradas).forEach(t => {
    if (!porDia.has(t.dataEf)) porDia.set(t.dataEf, []);
    porDia.get(t.dataEf).push(t);
  });
  const hoje = hojeIso();

  return [...porDia].map(([dia, itens]) => {
    const total = itens.reduce((a, t) => a + (t.tipo === 'entrada' ? 1 : -1) * valorEfetivo(t), 0);
    return `
      <section class="dia" aria-label="${dataLonga(dia)}">
        <header class="dia__topo">
          <span>${dataLonga(dia)}${dia === hoje ? ' <em>· hoje</em>' : ''}</span>
          <span class="dia__total">${total >= 0 ? '+' : '−'} ${fmt(Math.abs(total))}</span>
        </header>
        <ul class="lista-trans">${itens.map(t => linhaTransacao(t)).join('')}</ul>
      </section>`;
  }).join('');
}

function chipResumo(rotulo, valor, cor) {
  return `<div class="chip-resumo"><i class="ponto" style="--cor:${cor}"></i><span>${rotulo}</span><strong>${valor}</strong></div>`;
}

export function renderizarTransacoes(el) {
  const empresa = estado.contexto === 'empresa';
  const lista = doMes();
  const r = resumir(lista);
  const focoNaBusca = document.activeElement?.id === 'busca-transacoes';

  el.innerHTML = `
    ${cabecalhoPagina({
      eyebrow: 'Transações',
      titulo:  'Cada real no seu lugar.',
      sub:     empresa ? 'Registre, categorize e acompanhe o caixa da sua empresa.'
                       : 'Registre, categorize e acompanhe o que entra e o que sai.',
    })}
    ${barraContexto()}
    <section class="resumo-linha" aria-label="Totais do mês">
      ${chipResumo('Receitas', fmt(r.receitas), 'var(--verde-600)')}
      ${chipResumo('Despesas', fmt(r.despesas), 'var(--laranja-600)')}
      ${chipResumo('Saldo', fmt(r.saldo), 'var(--verde-800)')}
      ${chipResumo('A pagar', fmt(r.aPagar), 'var(--amarelo-600)')}
      ${r.aReceber ? chipResumo('A receber', fmt(r.aReceber), 'var(--azul-600)') : ''}
    </section>
    <section class="card card--lista">
      <div class="ferramentas">
        <div class="filtros" role="group" aria-label="Mostrar" id="filtros-tipo">${htmlFiltrosTipo(lista)}</div>
        <div class="ferramentas__direita">
          <label class="busca">${icone('busca')}<span class="sr">Buscar pela descrição</span>
            <input type="search" id="busca-transacoes" placeholder="Buscar descrição" autocomplete="off"
                   value="${esc(estado.filtros.busca)}" data-mudanca="busca:input">
          </label>
          ${htmlSeletorCategoria()}
          <button class="btn btn--fantasma" data-acao="abrir-atividades">${icone('historico')}Atividades</button>
        </div>
      </div>
      <div id="lista-transacoes">${htmlLista(lista)}</div>
    </section>`;

  if (focoNaBusca) {
    const busca = el.querySelector('#busca-transacoes');
    busca.focus();
    busca.setSelectionRange(busca.value.length, busca.value.length);
  }
}

function atualizarLista() {
  const lista = doMes();
  const alvo = document.getElementById('lista-transacoes');
  if (alvo) alvo.innerHTML = htmlLista(lista);
  const filtros = document.getElementById('filtros-tipo');
  if (filtros) filtros.innerHTML = htmlFiltrosTipo(lista);
}

/* ------------------------------------------------------------------ *
 *  Modal: nova / editar transação
 * ------------------------------------------------------------------ */

const $ = id => document.getElementById(id);
const form = $('form-transacao');
let editando = null;
let categoriaManual = false;   // a pessoa escolheu: não sobrescrever com sugestão
let statusManual = false;

const tipoAtual    = () => form.querySelector('input[name="ft-tipo"]:checked')?.value || 'saida';
const contextoForm = () => editando?.contexto || estado.contexto;

function preencherCategorias(tipo, selecionada) {
  const lista = categoriasDe(contextoForm(), tipo);
  const extra = selecionada && !lista.some(c => c.id === selecionada)
    ? `<option value="${esc(selecionada)}">${esc(infoCategoria(selecionada, contextoForm(), tipo).rotulo)}</option>` : '';
  $('ft-categoria').innerHTML = `<option value="">Sem categoria</option>`
    + lista.map(c => `<option value="${c.id}">${esc(c.rotulo)}</option>`).join('') + extra;
  $('ft-categoria').value = selecionada || '';
}

function rotularStatus(tipo) {
  $('ft-rotulo-pago').textContent     = tipo === 'entrada' ? 'Recebido' : 'Pago';
  $('ft-rotulo-pendente').textContent = tipo === 'entrada' ? 'A receber' : 'A pagar';
}

function marcarStatus(valor) {
  form.querySelector(`input[name="ft-status"][value="${valor}"]`).checked = true;
}

/** Dia de hoje no mês aberto (ou o último dia, se o mês for mais curto). */
function dataPadrao() {
  const hoje = new Date();
  const c = estado.mesSel;
  if (c === chaveDe(hoje)) return isoLocal(hoje);
  return isoLocal(new Date(anoDe(c), mesDe(c), Math.min(hoje.getDate(), diasNoMes(c))));
}

export function abrirFormTransacao(t = null) {
  editando        = t;
  categoriaManual = !!t?.categoria;
  statusManual    = !!t;
  form.reset();

  const tipo = t?.tipo || 'saida';
  form.querySelector(`input[name="ft-tipo"][value="${tipo}"]`).checked = true;
  $('mt-titulo').textContent = t ? 'Editar transação' : 'Nova transação';
  $('ft-descricao').value = t?.descricao || '';
  $('ft-valor').value     = t ? Number(t.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '';
  $('ft-data').value      = t?.dataEf || dataPadrao();
  preencherCategorias(tipo, t?.categoria || '');
  rotularStatus(tipo);
  marcarStatus(t?.status || ($('ft-data').value > hojeIso() ? 'pendente' : 'pago'));

  $('ft-repetir-bloco').hidden    = !!t;
  $('ft-repetir-qtd-wrap').hidden = true;
  $('ft-contexto').innerHTML = `${icone(contextoForm() === 'empresa' ? 'predio' : 'usuario')}Lançando em <strong>${nomeEspaco(contextoForm())}</strong>`;
  $('ft-erro').textContent  = '';
  $('ft-salvar').textContent = t ? 'Salvar alterações' : 'Adicionar transação';
  abrirModal('modal-transacao');
}

form.addEventListener('change', (e) => {
  const alvo = e.target;
  if (alvo.name === 'ft-tipo') {
    const sugestao = categoriaManual ? $('ft-categoria').value : sugerirCategoria($('ft-descricao').value, contextoForm(), tipoAtual());
    preencherCategorias(tipoAtual(), sugestao || '');
    rotularStatus(tipoAtual());
  }
  if (alvo.id === 'ft-categoria') categoriaManual = true;
  if (alvo.name === 'ft-status')  statusManual = true;
  if (alvo.id === 'ft-repetir')   $('ft-repetir-qtd-wrap').hidden = !alvo.checked;
  // Data futura sugere "pendente"; a escolha manual sempre vence.
  if (alvo.id === 'ft-data' && !statusManual && alvo.value) marcarStatus(alvo.value > hojeIso() ? 'pendente' : 'pago');
});

$('ft-descricao').addEventListener('input', () => {
  if (categoriaManual) return;
  $('ft-categoria').value = sugerirCategoria($('ft-descricao').value, contextoForm(), tipoAtual()) || '';
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const erro = $('ft-erro');
  erro.textContent = '';

  const dados = {
    tipo:      tipoAtual(),
    descricao: $('ft-descricao').value.trim(),
    valor:     lerValor($('ft-valor').value),
    data:      $('ft-data').value,
    categoria: $('ft-categoria').value || null,
    status:    form.querySelector('input[name="ft-status"]:checked')?.value || 'pago',
  };
  const repetir = !editando && $('ft-repetir').checked ? Math.round(Number($('ft-repetir-qtd').value)) : 1;

  if (!dados.descricao)                         { erro.textContent = 'Informe a descrição.'; $('ft-descricao').focus(); return; }
  if (!(dados.valor > 0))                       { erro.textContent = 'Informe um valor maior que zero.'; $('ft-valor').focus(); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data))  { erro.textContent = 'Informe a data.'; $('ft-data').focus(); return; }
  if (!(repetir >= 1 && repetir <= 24))         { erro.textContent = 'Repita entre 2 e 24 meses.'; $('ft-repetir-qtd').focus(); return; }

  const eraEdicao = !!editando;
  const chave = chaveDoIso(dados.data);
  try {
    await comCarregando($('ft-salvar'), 'Salvando…', async () => {
      if (editando) await db.atualizarTransacao(editando, dados);
      else          await db.criarTransacoes(dados, repetir);
      await recarregar();
    });
  } catch (falha) {
    erro.textContent = traduzirErro(falha);
    return;
  }
  fecharModal('modal-transacao');
  toast(eraEdicao        ? 'Transação atualizada.'
      : repetir > 1      ? `Transação lançada em ${repetir} meses.`
      : chave !== estado.mesSel ? `Transação salva em ${rotuloMes(chave).toLowerCase()}.`
      : 'Transação adicionada.');
});

/* ------------------------------------------------------------------ *
 *  Modal: abatimento (pagamento parcial de uma despesa)
 * ------------------------------------------------------------------ */

let abatendo = null;

async function abrirAbatimento(t) {
  abatendo = t;
  $('ma-info').innerHTML = `<strong>${esc(t.descricao)}</strong>
    <span>Original ${fmt(t.valor)} · Restante <b>${fmt(valorEfetivo(t))}</b></span>`;
  $('ma-valor').value = '';
  $('ma-obs').value   = '';
  $('ma-erro').textContent = '';
  $('ma-historico').innerHTML = '';
  abrirModal('modal-abatimento');

  try {
    const lista = await db.listarAbatimentos(t.id);
    if (abatendo !== t || !lista.length) return;
    $('ma-historico').innerHTML = `
      <p class="rotulo-secao">Abatimentos anteriores</p>
      ${lista.map(a => `
        <div class="historico-item">
          <span>${esc(a.descricao || 'Abatimento')} · ${new Date(a.criado_em).toLocaleDateString('pt-BR')}</span>
          <strong>− ${fmt(a.valor)}</strong>
        </div>`).join('')}`;
  } catch (falha) {
    console.warn('Falha ao listar abatimentos:', falha);
  }
}

async function confirmarAbatimento(_dados, botao) {
  const t = abatendo;
  const valor = lerValor($('ma-valor').value);
  const restante = valorEfetivo(t);
  const erro = $('ma-erro');
  erro.textContent = '';
  if (!(valor > 0))     { erro.textContent = 'Informe um valor válido.'; return; }
  if (valor > restante) { erro.textContent = `O máximo é ${fmt(restante)}.`; return; }

  try {
    await comCarregando(botao, 'Salvando…', async () => {
      await db.abater(t, valor, $('ma-obs').value.trim() || 'Abatimento');
      await recarregar();
    });
  } catch (falha) {
    erro.textContent = traduzirErro(falha);
    return;
  }
  fecharModal('modal-abatimento');
  toast(`Abatimento de ${fmt(valor)} registrado.`);
}

/* ------------------------------------------------------------------ *
 *  Modal: atividades do mês
 * ------------------------------------------------------------------ */

const ICONE_ACAO = { adicionou: 'mais', removeu: 'lixeira', editou: 'editar', abateu: 'abater' };

async function abrirAtividades() {
  $('mat-titulo').textContent = `Atividades · ${rotuloMes(estado.mesSel)}`;
  const lista = $('mat-lista');
  lista.innerHTML = '<p class="carregando">Carregando…</p>';
  abrirModal('modal-atividades');

  let logs;
  try {
    logs = await db.listarLogs(estado.mesSel, estado.contexto);
  } catch (falha) {
    lista.innerHTML = `<p class="carregando">${esc(traduzirErro(falha))}</p>`;
    return;
  }
  if (!logs.length) { lista.innerHTML = '<p class="carregando">Nenhuma atividade registrada neste mês.</p>'; return; }

  lista.innerHTML = logs.map(log => {
    const quando = new Date(log.criado_em);
    const data = quando.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
    const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `
      <div class="log log--${log.acao}">
        <span class="log__icone">${icone(ICONE_ACAO[log.acao] || 'historico')}</span>
        <div class="log__info">
          <span>${esc(log.acao.charAt(0).toUpperCase() + log.acao.slice(1))} <strong>${esc(log.descricao)}</strong>${log.valor ? ` · ${fmt(log.valor)}` : ''}</span>
          ${log.extra ? `<small>${esc(log.extra)}</small>` : ''}
          <time datetime="${log.criado_em}">${data} às ${hora}</time>
        </div>
      </div>`;
  }).join('');
}

/* ------------------------------------------------------------------ *
 *  Modal: renda de referência (base da regra 50-30-20)
 * ------------------------------------------------------------------ */

function abrirMeta() {
  const meta = metaDoMes(estado.mesSel);
  $('mm-info').textContent = `Base usada em ${rotuloMes(estado.mesSel).toLowerCase()} para medir quanto da renda foi gasto e quanto sobrou. Sem uma renda definida, usamos as receitas do mês.`;
  $('mm-valor').value = meta ? meta.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '';
  $('mm-erro').textContent = '';
  $('mm-limpar').hidden = !meta;
  abrirModal('modal-meta');
}

async function salvarMeta(valor, botao) {
  try {
    await comCarregando(botao, 'Salvando…', async () => {
      await db.definirMeta(estado.mesSel, estado.contexto, valor);
      await recarregar();
    });
  } catch (falha) {
    $('mm-erro').textContent = traduzirErro(falha);
    return;
  }
  fecharModal('modal-meta');
  toast(valor ? `Renda de referência: ${fmt(valor)}.` : 'Voltamos a usar as receitas do mês.');
}

/* ------------------------------------------------------------------ *
 *  Ações
 * ------------------------------------------------------------------ */

async function alternarStatus(t, botao) {
  const novo = t.status === 'pendente' ? 'pago' : 'pendente';
  botao.disabled = true;
  try {
    await db.definirStatus(t, novo);
    await recarregar();
    toast(novo === 'pendente' ? 'Voltou para pendente.' : t.tipo === 'entrada' ? 'Marcado como recebido.' : 'Marcado como pago.');
  } catch (falha) {
    botao.disabled = false;
    toast(traduzirErro(falha), 'erro');
  }
}

async function remover(t) {
  const ok = await confirmar({
    titulo:   'Remover transação?',
    mensagem: `"${t.descricao}" (${fmt(valorEfetivo(t))}) será apagada, junto com os abatimentos dela. Não dá para desfazer.`,
  });
  if (!ok) return;
  try {
    await db.removerTransacao(t);
    await recarregar();
    toast('Transação removida.');
  } catch (falha) {
    toast(traduzirErro(falha), 'erro');
  }
}

registrarAcoes({
  'nova-transacao':       () => abrirFormTransacao(),
  'editar-transacao':     ({ id }) => { const t = achar(id); if (t) abrirFormTransacao(t); },
  'alternar-status':      ({ id }, botao) => { const t = achar(id); if (t) alternarStatus(t, botao); },
  'abater-transacao':     ({ id }) => { const t = achar(id); if (t) abrirAbatimento(t); },
  'remover-transacao':    ({ id }) => { const t = achar(id); if (t) remover(t); },
  'confirmar-abatimento': confirmarAbatimento,
  'abrir-atividades':     abrirAtividades,
  'abrir-meta':           abrirMeta,
  'salvar-meta': (_d, botao) => {
    const valor = lerValor($('mm-valor').value);
    if (!(valor > 0)) { $('mm-erro').textContent = 'Informe um valor maior que zero.'; return; }
    salvarMeta(valor, botao);
  },
  'limpar-meta': (_d, botao) => salvarMeta(null, botao),

  'filtro-tipo':    ({ valor }) => { estado.filtros.tipo = valor; atualizarLista(); },
  'limpar-filtros': () => { estado.filtros = { tipo: 'todas', busca: '', categoria: '' }; avisarMudanca(); },
  'ver-pendentes':  () => { estado.filtros = { tipo: 'pendentes', busca: '', categoria: '' }; navegar('transacoes'); },
  'ver-categoria':  ({ categoria = '' }) => { estado.filtros = { tipo: 'saida', busca: '', categoria }; navegar('transacoes'); },
});

registrarMudancas({
  busca:              valor => { estado.filtros.busca = valor; atualizarLista(); },
  'filtro-categoria': valor => { estado.filtros.categoria = valor; atualizarLista(); },
});

// Enter nos campos de valor dos modais confirma a ação.
$('ma-valor').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('ma-confirmar').click(); } });
$('mm-valor').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('mm-salvar').click(); } });


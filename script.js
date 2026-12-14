import {
  supabase, estado, carregarDados, recarregar, aoMudar, avisarMudanca, salvarPreferencia,
  iniciarDemo, encerrarDemo, limparEstado, traduzirErro, pendentes, valorEfetivo,
  fmt, esc, prazo, hojeIso, diasEntre, chaveHoje, plural,
} from './core.js';
import { icone, preencherIcones, registrarAcoes, abrirModal, navegar } from './ui.js';
import { limparGraficos } from './graficos.js';
import { renderizarVisaoGeral } from './visao-geral.js';
import { renderizarTransacoes } from './transacoes.js';
import { renderizarProjecoes } from './projecoes.js';
import { renderizarRelatorios } from './relatorios.js';

/* ------------------------------------------------------------------ *
 *  Páginas
 *
 *  Para criar uma nova: um módulo com renderizarX(el), uma entrada aqui
 *  e um link no menu lateral de index.html (href="#/id", data-view="id").
 * ------------------------------------------------------------------ */

const PAGINAS = {
  'visao-geral': { rotulo: 'Visão geral', render: renderizarVisaoGeral },
  transacoes:    { rotulo: 'Transações',  render: renderizarTransacoes },
  projecoes:     { rotulo: 'Projeções',   render: renderizarProjecoes },
  relatorios:    { rotulo: 'Relatórios',  render: renderizarRelatorios },
};

const $ = id => document.getElementById(id);
let erroDeCarga = null;

preencherIcones();

function paginaDaUrl() {
  const id = location.hash.replace(/^#\/?/, '');
  return PAGINAS[id] ? id : 'visao-geral';
}

function mostrarApp(logado) {
  $('tela-inicial').hidden = true;
  $('tela-auth').hidden = logado;
  $('app').hidden = !logado;
}

function renderizar() {
  if ($('app').hidden) return;
  const pagina = paginaDaUrl();
  const trocouDePagina = pagina !== estado.view;
  estado.view = pagina;
  atualizarMoldura();

  limparGraficos();
  const conteudo = $('conteudo');
  if (erroDeCarga) {
    conteudo.innerHTML = `
      <div class="vazio vazio--pagina">
        <span class="vazio__icone">${icone('alerta')}</span>
        <strong>Não foi possível carregar seus dados</strong>
        <p>${esc(traduzirErro(erroDeCarga))}</p>
        <button class="btn btn--primario" data-acao="tentar-de-novo">Tentar de novo</button>
      </div>`;
    return;
  }
  if (!estado.carregado) { conteudo.innerHTML = esqueleto(); return; }

  PAGINAS[pagina].render(conteudo);
  if (trocouDePagina) window.scrollTo(0, 0);
}

function esqueleto() {
  return `
    <div class="esqueleto" aria-busy="true" aria-label="Carregando">
      <div class="esqueleto__bloco esqueleto__bloco--titulo"></div>
      <div class="esqueleto__linha"></div>
      <div class="kpis">${'<div class="esqueleto__bloco esqueleto__bloco--kpi"></div>'.repeat(4)}</div>
      <div class="grade grade--fluxo"><div class="esqueleto__bloco esqueleto__bloco--grafico"></div><div class="esqueleto__bloco esqueleto__bloco--grafico"></div></div>
    </div>`;
}

/* ------------------------------------------------------------------ *
 *  Moldura: menu lateral, topo, sino e perfil
 * ------------------------------------------------------------------ */

/** Contas a pagar vencidas ou que vencem nos próximos `dias`. */
function contasProximas(dias = 7) {
  const hoje = hojeIso();
  return pendentes().filter(t => t.tipo === 'saida' && diasEntre(hoje, t.dataEf) <= dias);
}

function atualizarMoldura() {
  const empresa = estado.contexto === 'empresa';
  const pagina = PAGINAS[estado.view];

  document.querySelectorAll('.menu__item[data-view]').forEach(item => {
    const ativo = item.dataset.view === estado.view;
    item.classList.toggle('menu__item--ativo', ativo);
    if (ativo) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
  });
  document.querySelectorAll('.segmento__op').forEach(op => {
    const ativo = op.dataset.valor === estado.contexto;
    op.classList.toggle('segmento__op--ativo', ativo);
    op.setAttribute('aria-pressed', String(ativo));
  });

  $('migalha-ctx').textContent  = empresa ? 'Finanças da empresa' : 'Finanças pessoais';
  $('migalha-view').textContent = pagina.rotulo;
  document.title = `${pagina.rotulo} · Controle Financeiro`;

  const nome = estado.usuario?.nome || estado.usuario?.email || 'Visitante';
  const inicial = (nome.trim()[0] || '?').toUpperCase();
  $('perfil-avatar').textContent = inicial;
  $('topo-avatar').textContent   = inicial;
  $('perfil-nome').textContent   = estado.demo ? 'Meu espaço' : nome;
  $('perfil-sub').textContent    = estado.demo ? 'Modo demonstração' : (empresa ? 'Espaço da empresa' : 'Espaço pessoal');

  $('faixa-migracao').hidden = !estado.precisaMigrar;

  const urgentes = estado.carregado ? contasProximas(3).length : 0;
  $('sino-ponto').hidden = !urgentes;
  $('btn-sino').setAttribute('aria-label', urgentes ? `Avisos: ${plural(urgentes, 'conta vencendo', 'contas vencendo')}` : 'Avisos');

  if (!$('pop-avisos').hidden) preencherAvisos();
  if (!$('pop-usuario').hidden) preencherUsuario();
}

function preencherAvisos() {
  const contas = contasProximas(7);
  const hoje = hojeIso();
  $('pop-avisos').innerHTML = `
    <header class="popover__topo"><strong>Contas a pagar</strong><span>vencidas e próximos 7 dias</span></header>
    ${contas.length ? `<ul class="avisos">${contas.map(t => `
      <li class="avisos__item${t.dataEf < hoje ? ' avisos__item--vencida' : ''}">
        <div>
          <span class="avisos__desc">${esc(t.descricao)}</span>
          <span class="avisos__prazo">${prazo(t.dataEf)} · ${fmt(valorEfetivo(t))}</span>
        </div>
        <button class="icone-btn icone-btn--sm icone-btn--confirmar" data-acao="alternar-status" data-id="${t.id}" title="Marcar como pago" aria-label="Marcar ${esc(t.descricao)} como pago">${icone('check')}</button>
      </li>`).join('')}</ul>`
    : `<p class="popover__vazio">${icone('check')}Nenhuma conta vencendo nos próximos 7 dias.</p>`}
    <button class="popover__rodape" data-acao="ver-todas-pendentes">Ver todas as pendentes${icone('seta-dir')}</button>`;
}

function preencherUsuario() {
  const u = estado.usuario;
  $('pop-usuario').innerHTML = `
    <header class="popover__topo">
      <strong>${esc(estado.demo ? 'Modo demonstração' : (u?.nome || ''))}</strong>
      <span>${esc(estado.demo ? 'Nada aqui é salvo' : (u?.email || ''))}</span>
    </header>
    <button class="popover__item" data-acao="abrir-ajuda">${icone('ajuda')}Ajuda e orientações</button>
    <button class="popover__item popover__item--sair" data-acao="${estado.demo ? 'sair-demo' : 'sair'}">${icone('sair')}${estado.demo ? 'Entrar com minha conta' : 'Sair da conta'}</button>`;
}

function alternarPopover(id, gatilho) {
  const pop = $(id);
  const abrir = pop.hidden;
  fecharPopovers();
  if (!abrir) return;
  if (id === 'pop-avisos') preencherAvisos(); else preencherUsuario();
  pop.hidden = false;
  gatilho?.setAttribute('aria-expanded', 'true');
  pop.querySelector('button')?.focus();
}

function fecharPopovers() {
  ['pop-avisos', 'pop-usuario'].forEach(id => { $(id).hidden = true; });
  document.querySelectorAll('[aria-haspopup][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.popover, [data-acao="abrir-avisos"], [data-acao="menu-usuario"]')) fecharPopovers();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharPopovers(); });

/* ------------------------------------------------------------------ *
 *  Carga e tempo real
 * ------------------------------------------------------------------ */

async function carregarTudo() {
  erroDeCarga = null;
  estado.carregado = false;
  renderizar();
  try {
    await carregarDados();
  } catch (erro) {
    console.error('Falha ao carregar os dados:', erro);
    erroDeCarga = erro;
  }
  avisarMudanca();
}

let canal = null;
let agendada = null;

// Uma rajada de escritas (ex.: lançar em 12 meses) vira uma recarga só.
function agendarRecarga() {
  clearTimeout(agendada);
  agendada = setTimeout(() => recarregar().catch(e => console.warn('Falha ao recarregar:', e)), 400);
}

function ligarTempoReal() {
  desligarTempoReal();
  canal = supabase.channel('controle-financeiro')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'meses' }, agendarRecarga)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'transacoes' }, agendarRecarga)
    .subscribe();
}

function desligarTempoReal() {
  if (canal) supabase.removeChannel(canal);
  canal = null;
}

/* ------------------------------------------------------------------ *
 *  Login, sessão e demonstração
 *
 *  Não há cadastro no app: as contas são criadas no painel do Supabase
 *  (Authentication → Users → Add user).
 * ------------------------------------------------------------------ */

$('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const botao = $('btn-login');
  $('erro-login').textContent = '';
  botao.disabled = true;
  botao.textContent = 'Entrando…';
  const { error } = await supabase.auth.signInWithPassword({
    email:    $('login-email').value.trim(),
    password: $('login-senha').value,
  });
  botao.disabled = false;
  botao.textContent = 'Entrar';
  if (error) $('erro-login').textContent = traduzirErro(error);
});

// Dispara INITIAL_SESSION ao abrir e depois a cada login/logout. O trabalho
// assíncrono sai do callback (setTimeout): await ali dentro pode travar o cliente.
supabase.auth.onAuthStateChange((_evento, sessao) => {
  const usuario = sessao?.user;
  if (usuario) {
    if (estado.demo) encerrarDemo();
    if (estado.usuario?.id === usuario.id && (estado.carregado || erroDeCarga)) return; // só renovou o token
    limparEstado();
    estado.usuario = { id: usuario.id, email: usuario.email, nome: usuario.user_metadata?.nome || usuario.email };
    mostrarApp(true);
    setTimeout(() => { carregarTudo(); ligarTempoReal(); }, 0);
  } else if (!estado.demo) {
    desligarTempoReal();
    limparEstado();
    erroDeCarga = null;
    mostrarApp(false);
  }
});

function entrarDemo() {
  iniciarDemo();
  limparEstado();
  estado.usuario = { id: 'demo', email: '', nome: 'Visitante' };
  mostrarApp(true);
  if (location.hash !== '#/visao-geral') history.replaceState(null, '', '#/visao-geral');
  carregarTudo();
}

function sairDemo() {
  fecharPopovers();
  encerrarDemo();
  limparEstado();
  mostrarApp(false);
  history.replaceState(null, '', location.pathname);
  $('login-email').focus();
}

/* ------------------------------------------------------------------ *
 *  Ações da moldura
 * ------------------------------------------------------------------ */

registrarAcoes({
  contexto: ({ valor }) => {
    if (valor === estado.contexto) return;
    estado.contexto = valor;
    estado.filtros  = { tipo: 'todas', busca: '', categoria: '' };
    salvarPreferencia('contexto', valor);
    document.body.classList.remove('menu-aberto');
    avisarMudanca();
  },
  'mes-anterior': () => { estado.mesSel -= 1; avisarMudanca(); },
  'mes-proximo':  () => { estado.mesSel += 1; avisarMudanca(); },
  'mes-hoje':     () => { estado.mesSel = chaveHoje(); avisarMudanca(); },

  'abrir-avisos': (_d, botao) => alternarPopover('pop-avisos', botao),
  'menu-usuario': (_d, botao) => alternarPopover('pop-usuario', botao),
  'ver-todas-pendentes': () => {
    fecharPopovers();
    navegar('projecoes');
    requestAnimationFrame(() => $('pendentes')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  },
  'rolar-para': ({ alvo }) => $(alvo)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),

  'abrir-menu':  () => document.body.classList.add('menu-aberto'),
  'fechar-menu': () => document.body.classList.remove('menu-aberto'),
  'abrir-ajuda': () => { fecharPopovers(); abrirModal('modal-ajuda'); },

  'entrar-demo':    entrarDemo,
  'sair-demo':      sairDemo,
  sair:             async () => { fecharPopovers(); await supabase.auth.signOut(); },
  'tentar-de-novo': carregarTudo,
});

aoMudar(renderizar);

window.addEventListener('hashchange', () => {
  document.body.classList.remove('menu-aberto');
  fecharPopovers();
  renderizar();
});

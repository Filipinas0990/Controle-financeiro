import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

/* ------------------------------------------------------------------ *
 *  Conexão com o Supabase
 *
 *  A publishable key pode ficar no código: quem protege os dados é o
 *  RLS definido em supabase/schema.sql.
 * ------------------------------------------------------------------ */

const SUPABASE_URL = 'https://nnhkwboesvjvmezageqw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_aEQ5CDsX45NAV_lplHYA1w_oVvHNnkZ';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const MESES_POR_PAGINA = 12;

const estado = {
  usuarioAtual:      null,   // { id, email, nome }
  mesAtualId:        null,
  mesAtualNome:      null,
  transacoes:        [],
  mesesCarregados:   [],
  mesesDisponiveis:  [],
  paginaMeses:       1,
  canalRealtime:     null,
  transacaoAbatendo: null,
  transacaoEditando: null,
  filtroAtivo:       'todos',
  metaMes:           null,
};

const el = {
  formLogin:       document.getElementById('form-login'),
  loginEmail:      document.getElementById('login-email'),
  loginSenha:      document.getElementById('login-senha'),
  erroLogin:       document.getElementById('erro-login'),
  usuarioNome:     document.getElementById('usuario-nome'),
  usuarioNome2:    document.getElementById('usuario-nome-2'),
  formNovoMes:     document.getElementById('form-novo-mes'),
  nomeMes:         document.getElementById('nome-mes'),
  gridMeses:       document.getElementById('grid-meses'),
  btnVerMais:      document.getElementById('btn-ver-mais'),
  tituloMesAtual:  document.getElementById('titulo-mes-atual'),
  formTransacao:   document.getElementById('formulario-transacao'),
  descricao:       document.getElementById('descricao'),
  valor:           document.getElementById('valor'),
  lista:           document.getElementById('lista-transacoes'),
  saldoTotal:      document.getElementById('saldo-total'),
  totalEntradas:   document.getElementById('total-entradas'),
  totalSaidas:     document.getElementById('total-saidas'),
  cardSaldo:       document.getElementById('card-saldo'),
  modalAbatimento: document.getElementById('modal-abatimento'),
  modalInfo:       document.getElementById('modal-info-transacao'),
  valorAbatimento: document.getElementById('valor-abatimento'),
  descAbatimento:  document.getElementById('descricao-abatimento'),
  erroAbatimento:  document.getElementById('erro-abatimento'),
  modalHistorico:  document.getElementById('modal-historico'),
  modalMultiMes:   document.getElementById('modal-multi-mes'),
  listaMultiMes:   document.getElementById('lista-multi-mes'),
  erroMultiMes:    document.getElementById('erro-multi-mes'),
  descMultiMes:    document.getElementById('desc-multi-mes'),
  valorMultiMes:   document.getElementById('valor-multi-mes'),
  modalEdicao:     document.getElementById('modal-edicao'),
  editDescricao:   document.getElementById('edit-descricao'),
  editValor:       document.getElementById('edit-valor'),
  erroEdicao:      document.getElementById('erro-edicao'),
  modalHistoricoAtiv: document.getElementById('modal-historico-atividades'),
  listaLogs:          document.getElementById('lista-logs'),
};

/* ------------------------------------------------------------------ *
 *  Utilitários
 * ------------------------------------------------------------------ */

function fmt(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Valor que conta nos cálculos: o restante depois dos abatimentos.
function valorEfetivo(t) {
  return Number(t.valor_restante ?? t.valor);
}

function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// O Supabase devolve mensagens em inglês; aqui viram texto de gente.
function traduzirErro(erro) {
  const msg = String(erro?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials'))    return 'E-mail ou senha incorretos.';
  if (msg.includes('email not confirmed'))          return 'Confirme seu e-mail antes de entrar.';
  if (msg.includes('user already registered') ||
      msg.includes('already been registered'))      return 'Este e-mail já está cadastrado.';
  if (msg.includes('password should be at least'))  return 'Senha deve ter pelo menos 6 caracteres.';
  if (msg.includes('unable to validate email') ||
      msg.includes('invalid email'))                return 'E-mail inválido.';
  // O SMTP padrão do Supabase é só para testes: poucos envios por hora.
  if (msg.includes('email rate limit'))             return 'Limite de e-mails do Supabase atingido. Desative "Confirm email" no painel ou aguarde 1 hora.';
  if (msg.includes('rate limit') ||
      msg.includes('too many requests'))            return 'Muitas tentativas. Aguarde um pouco.';
  if (msg.includes('is invalid') && msg.includes('email'))
                                                    return 'E-mail recusado pelo servidor. Use um endereço real ou desative "Confirm email" no painel do Supabase.';
  if (msg.includes('signups not allowed'))          return 'Cadastro desativado neste projeto.';
  if (msg.includes('failed to fetch'))              return 'Sem conexão com o servidor.';
  return erro?.message || 'Erro inesperado. Tente novamente.';
}

function setCarregando(btnId, carregando, textoOriginal) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.disabled = carregando;
  btn.classList.toggle('botao-primario--carregando', carregando);
  btn.textContent = carregando ? 'Aguarde...' : textoOriginal;
}

function mostrarTela(id) {
  ['tela-auth', 'tela-meses', 'tela-lancamentos', 'tela-dashboard'].forEach(t => {
    document.getElementById(t).classList.toggle('tela--escondida', t !== id);
  });
  atualizarRail(id);
}

// Usada pelo dashboard.js, que é um módulo separado.
window.mostrarTelaDashboard = () => mostrarTela('tela-dashboard');

/* ------------------------------------------------------------------ *
 *  Barra lateral de navegação (rail)
 *
 *  Para criar uma seção nova: adicione a tela em index.html, o id dela
 *  na lista de `mostrarTela`, um item em NAV_ITENS e a ação em ACOES_NAV.
 * ------------------------------------------------------------------ */

const SVG_BASE = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

const ICONES_NAV = {
  meses:     `<svg ${SVG_BASE}><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>`,
  dashboard: `<svg ${SVG_BASE}><path d="M3 21h18M6 21v-8M12 21V5M18 21v-5"/></svg>`,
  sair:      `<svg ${SVG_BASE}><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="m16 17 5-5-5-5M21 12H10"/></svg>`,
};

const NAV_ITENS = [
  { id: 'meses',     rotulo: 'Meses',     icone: ICONES_NAV.meses,     telas: ['tela-meses', 'tela-lancamentos'] },
  { id: 'dashboard', rotulo: 'Dashboard', icone: ICONES_NAV.dashboard, telas: ['tela-dashboard'] },
];

const ACOES_NAV = {
  // voltarParaMeses limpa o mês aberto — por isso não é só mostrarTela.
  meses:     () => window.voltarParaMeses?.(),
  dashboard: () => window.abrirDashboard?.(),   // vem do dashboard.js, módulo separado
  sair:      () => window.sair?.(),
};

function renderizarRail() {
  const rail = document.getElementById('rail');
  if (!rail) return;
  const nome = estado.usuarioAtual?.nome || estado.usuarioAtual?.email || '';

  rail.innerHTML = `
    <span class="rail__marca" aria-hidden="true">◈</span>
    <nav class="rail__nav">
      ${NAV_ITENS.map(item => `
        <button class="rail__item" data-nav="${item.id}" data-rotulo="${esc(item.rotulo)}" aria-label="${esc(item.rotulo)}">
          ${item.icone}
        </button>`).join('')}
    </nav>
    <div class="rail__rodape">
      <span class="rail__avatar" data-rotulo="${esc(nome)}">${esc((nome[0] || '?').toUpperCase())}</span>
      <button class="rail__item rail__item--sair" data-nav="sair" data-rotulo="Sair" aria-label="Sair da conta">
        ${ICONES_NAV.sair}
      </button>
    </div>`;
}

function atualizarRail(telaId) {
  const rail = document.getElementById('rail');
  if (!rail) return;

  const logado = telaId !== 'tela-auth';
  rail.classList.toggle('rail--escondido', !logado);
  document.body.classList.toggle('com-rail', logado);

  rail.querySelectorAll('.rail__item[data-nav]').forEach(btn => {
    const item  = NAV_ITENS.find(i => i.id === btn.dataset.nav);
    const ativo = !!item && item.telas.includes(telaId);
    btn.classList.toggle('rail__item--ativo', ativo);
    if (item) btn.setAttribute('aria-current', ativo ? 'page' : 'false');
  });
}

// Delegação no contêiner: sobrevive à re-renderização do conteúdo do rail.
document.getElementById('rail')?.addEventListener('click', (evento) => {
  const botao = evento.target.closest('.rail__item[data-nav]');
  if (botao) ACOES_NAV[botao.dataset.nav]?.();
});

/* ------------------------------------------------------------------ *
 *  Autenticação
 * ------------------------------------------------------------------ */

// Não há cadastro no app: as contas são criadas pelo painel do Supabase
// (Authentication → Users → Add user), então só existe a tela de login.
el.formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.erroLogin.textContent = '';
  setCarregando('btn-login', true, 'Entrar');
  const { error } = await supabase.auth.signInWithPassword({
    email:    el.loginEmail.value.trim(),
    password: el.loginSenha.value,
  });
  if (error) el.erroLogin.textContent = traduzirErro(error);
  setCarregando('btn-login', false, 'Entrar');
});

window.sair = async function() {
  limparSessao();
  window.limparCacheDashboard?.();
  await supabase.auth.signOut();
};

function limparSessao() {
  if (estado.canalRealtime) {
    supabase.removeChannel(estado.canalRealtime);
    estado.canalRealtime = null;
  }
  estado.mesAtualId      = null;
  estado.transacoes      = [];
  estado.mesesCarregados = [];
  estado.mesesDisponiveis = [];
  estado.paginaMeses     = 1;
}

/* ------------------------------------------------------------------ *
 *  Realtime — substitui os onSnapshot do Firestore
 * ------------------------------------------------------------------ */

let recarregarPendente = null;

// Uma rajada de escritas (ex.: lançar em vários meses) vira um único recarregamento.
function agendarRecarga() {
  clearTimeout(recarregarPendente);
  recarregarPendente = setTimeout(async () => {
    await carregarMeses();
    if (estado.mesAtualId) await carregarTransacoes();
    window.recarregarDashboardSeVisivel?.();
  }, 150);
}

function ligarRealtime() {
  if (estado.canalRealtime) supabase.removeChannel(estado.canalRealtime);
  estado.canalRealtime = supabase
    .channel('controle-financeiro')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'meses' },      agendarRecarga)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'transacoes' }, agendarRecarga)
    .subscribe();
}

/* ------------------------------------------------------------------ *
 *  Meses
 * ------------------------------------------------------------------ */

// Lê da view meses_resumo: entradas, saídas e saldo já vêm somados pelo banco.
async function carregarMeses() {
  const { data, error } = await supabase
    .from('meses_resumo')
    .select('*')
    .order('ultima_edicao', { ascending: false })
    .range(0, estado.paginaMeses * MESES_POR_PAGINA - 1);

  if (error) { console.error('Falha ao carregar meses:', error); return; }

  estado.mesesCarregados  = data || [];
  estado.mesesDisponiveis = [...estado.mesesCarregados];
  renderizarGridMeses();
  atualizarBotaoVerMais();
}

window.carregarMaisMeses = async function() {
  setCarregando('btn-ver-mais', true, 'Ver mais meses ↓');
  estado.paginaMeses += 1;
  await carregarMeses();
  setCarregando('btn-ver-mais', false, 'Ver mais meses ↓');
};

function atualizarBotaoVerMais() {
  // Página cheia sugere que ainda há mais para buscar.
  const cheia = estado.mesesCarregados.length === estado.paginaMeses * MESES_POR_PAGINA;
  el.btnVerMais.style.display = cheia ? 'block' : 'none';
}

function statusMes(saldo, entradas) {
  if (entradas === 0 && saldo === 0) return 'neutro';
  if (saldo > 0)  return 'positivo';
  if (saldo === 0) return 'atencao';
  return 'critico';
}

function htmlCardMes(mes) {
  const entradas = Number(mes.entradas), saidas = Number(mes.saidas), saldo = Number(mes.saldo);
  const status = statusMes(saldo, entradas);
  const badges = {
    positivo: '<span class="card-mes__badge badge--positivo">● Positivo</span>',
    atencao:  '<span class="card-mes__badge badge--atencao">● Atenção</span>',
    critico:  '<span class="card-mes__badge badge--critico">● Crítico</span>',
    neutro:   '<span class="card-mes__badge badge--neutro">— Sem dados</span>',
  };
  return `
    <div class="card-mes card-mes--${status}" data-mes-id="${mes.id}" data-mes-nome="${esc(mes.nome)}">
      <div class="card-mes__header">
        <span class="card-mes__nome">${esc(mes.nome)}</span>
        ${badges[status]}
      </div>
      <div class="card-mes__linha">
        <span>Entradas</span>
        <span style="color:var(--cor-entrada)">${fmt(entradas)}</span>
      </div>
      <div class="card-mes__linha">
        <span>Saídas</span>
        <span style="color:var(--cor-saida)">${fmt(saidas)}</span>
      </div>
      <div class="card-mes__saldo">${fmt(saldo)}</div>
      <button class="card-mes__remover" data-remover-mes title="Remover mês">✕</button>
    </div>`;
}

function filtrarMeses(meses) {
  const f = estado.filtroAtivo;
  if (f === 'todos') return meses;
  return meses.filter(m => {
    if (f === 'positivo')   return Number(m.saldo) > 0;
    if (f === 'critico')    return Number(m.saldo) < 0;
    if (f === 'comEntrada') return Number(m.entradas) > 0;
    if (f === 'maisSaida')  return Number(m.saidas) > Number(m.entradas);
    return true;
  });
}

function renderizarGridMeses() {
  if (estado.mesesCarregados.length === 0) {
    el.gridMeses.innerHTML = '<p class="lista-transacoes__vazia">Nenhum mês criado ainda. Crie um acima. ✦</p>';
    return;
  }
  const filtrados = filtrarMeses(estado.mesesCarregados);
  if (filtrados.length === 0) {
    el.gridMeses.innerHTML = '<p class="lista-transacoes__vazia">Nenhum mês encontrado com esse filtro. ✦</p>';
    return;
  }
  el.gridMeses.innerHTML = filtrados.map(htmlCardMes).join('');
}

// Delegação: nomes de mês com aspas não quebram mais nada.
el.gridMeses.addEventListener('click', (evento) => {
  const card = evento.target.closest('.card-mes');
  if (!card) return;
  if (evento.target.closest('[data-remover-mes]')) {
    removerMes(card.dataset.mesId);
    return;
  }
  abrirMes(card.dataset.mesId, card.dataset.mesNome);
});

window.aplicarFiltro = function(filtro) {
  estado.filtroAtivo = filtro;
  document.querySelectorAll('.filtro-btn').forEach(btn => {
    btn.classList.toggle('filtro-btn--ativo', btn.dataset.filtro === filtro);
  });
  renderizarGridMeses();
};

el.formNovoMes.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = el.nomeMes.value.trim();
  if (!nome) return;
  const { error } = await supabase.from('meses').insert({ nome });
  if (error) { alert('Não foi possível criar o mês: ' + traduzirErro(error)); return; }
  el.nomeMes.value = '';
  await carregarMeses();
});

async function removerMes(mesId) {
  if (!confirm('Remover este mês e todas as transações?')) return;
  // ON DELETE CASCADE apaga transações, abatimentos e logs junto.
  const { error } = await supabase.from('meses').delete().eq('id', mesId);
  if (error) { alert('Não foi possível remover: ' + traduzirErro(error)); return; }
  await carregarMeses();
}

function abrirMes(mesId, mesNome) {
  estado.mesAtualId   = mesId;
  estado.mesAtualNome = mesNome;
  estado.metaMes      = estado.mesesCarregados.find(m => m.id === mesId)?.meta_renda ?? null;
  el.tituloMesAtual.textContent = mesNome;
  mostrarTela('tela-lancamentos');
  carregarTransacoes();
}

window.voltarParaMeses = function() {
  estado.mesAtualId = null;
  estado.transacoes = [];
  mostrarTela('tela-meses');
};

/* ------------------------------------------------------------------ *
 *  Transações
 * ------------------------------------------------------------------ */

async function carregarTransacoes() {
  const { data, error } = await supabase
    .from('transacoes')
    .select('*')
    .eq('mes_id', estado.mesAtualId)
    .order('criado_em', { ascending: false });

  if (error) { console.error('Falha ao carregar transações:', error); return; }
  estado.transacoes = data || [];
  renderizarLancamentos();
}

async function registrarLog(mesId, acao, dados) {
  await supabase.from('logs').insert({
    mes_id:    mesId,
    acao,
    descricao: dados.descricao || '',
    valor:     dados.valor ?? null,
    extra:     dados.extra || null,
  });
}

async function salvarTransacaoNoMes(mesId, dados) {
  const { error } = await supabase.from('transacoes').insert({ ...dados, mes_id: mesId });
  if (error) throw error;
  await registrarLog(mesId, 'adicionou', { descricao: dados.descricao, valor: dados.valor });
}

el.formTransacao.addEventListener('submit', async (e) => {
  e.preventDefault();
  const descricao = el.descricao.value.trim();
  const valor     = parseFloat(el.valor.value);
  const tipo      = document.querySelector('input[name="tipo"]:checked')?.value;
  if (!descricao || !valor || valor <= 0 || !tipo) { alert('Preencha todos os campos corretamente.'); return; }

  const btn = document.getElementById('btn-adicionar');
  btn.disabled = true; btn.textContent = 'Salvando...';
  try {
    await salvarTransacaoNoMes(estado.mesAtualId, { descricao, valor, valor_restante: valor, tipo });
    el.formTransacao.reset();
    await carregarTransacoes();
  } catch (erro) {
    alert('Não foi possível salvar: ' + traduzirErro(erro));
  } finally {
    btn.disabled = false; btn.textContent = 'Adicionar Transação';
  }
});

window.removerTransacao = async function(id) {
  if (!confirm('Remover esta transação?')) return;
  const transacao = estado.transacoes.find(t => t.id === id);
  const { error } = await supabase.from('transacoes').delete().eq('id', id);
  if (error) { alert('Não foi possível remover: ' + traduzirErro(error)); return; }
  if (transacao) await registrarLog(estado.mesAtualId, 'removeu', { descricao: transacao.descricao, valor: transacao.valor });
  await carregarTransacoes();
};

window.abrirModalEdicao = function(transacaoId) {
  const transacao = estado.transacoes.find(t => t.id === transacaoId);
  if (!transacao) return;
  estado.transacaoEditando  = transacao;
  el.erroEdicao.textContent = '';
  el.editDescricao.value    = transacao.descricao;
  el.editValor.value        = transacao.valor;
  document.querySelectorAll('input[name="tipo-edit"]').forEach(r => { r.checked = r.value === transacao.tipo; });
  el.modalEdicao.classList.remove('modal-overlay--escondida');
  setTimeout(() => el.editDescricao.focus(), 50);
};

window.fecharModalEdicao = function() {
  el.modalEdicao.classList.add('modal-overlay--escondida');
  estado.transacaoEditando = null;
};

window.confirmarEdicao = async function() {
  const transacao = estado.transacaoEditando;
  const novaDesc  = el.editDescricao.value.trim();
  const novoValor = parseFloat(el.editValor.value);
  const novoTipo  = document.querySelector('input[name="tipo-edit"]:checked')?.value;
  el.erroEdicao.textContent = '';
  if (!novaDesc)                    { el.erroEdicao.textContent = 'Informe a descrição.'; return; }
  if (!novoValor || novoValor <= 0) { el.erroEdicao.textContent = 'Informe um valor válido.'; return; }
  if (!novoTipo)                    { el.erroEdicao.textContent = 'Selecione o tipo.'; return; }

  const btn = document.getElementById('btn-confirmar-edicao');
  btn.disabled = true; btn.textContent = 'Salvando...';

  // Preserva o quanto já foi abatido ao mudar o valor original.
  const jaAbatido    = Number(transacao.valor) - valorEfetivo(transacao);
  const novoRestante = Math.max(0, +(novoValor - jaAbatido).toFixed(2));

  const { error } = await supabase.from('transacoes')
    .update({ descricao: novaDesc, valor: novoValor, valor_restante: novoRestante, tipo: novoTipo })
    .eq('id', transacao.id);

  btn.disabled = false; btn.textContent = 'Salvar alterações';
  if (error) { el.erroEdicao.textContent = traduzirErro(error); return; }

  await registrarLog(estado.mesAtualId, 'editou', {
    descricao: novaDesc, valor: novoValor,
    extra: `era: ${transacao.descricao} / R$${transacao.valor}`,
  });
  fecharModalEdicao();
  await carregarTransacoes();
};

/* ------------------------------------------------------------------ *
 *  Lançamento em vários meses
 * ------------------------------------------------------------------ */

window.abrirModalMultiMes = function() {
  el.erroMultiMes.textContent = '';
  el.descMultiMes.value       = '';
  el.valorMultiMes.value      = '';
  document.querySelectorAll('input[name="tipo-multi"]').forEach(r => r.checked = false);
  el.listaMultiMes.innerHTML = estado.mesesDisponiveis.length === 0
    ? '<p style="color:var(--cor-texto-suave);font-size:.85rem">Nenhum mês disponível.</p>'
    : estado.mesesDisponiveis.map(m => `
        <label class="checkbox-mes">
          <input type="checkbox" name="mes-check" value="${m.id}" />
          <span>${esc(m.nome)}</span>
        </label>`).join('');
  el.modalMultiMes.classList.remove('modal-overlay--escondida');
};

window.fecharModalMultiMes = function() {
  el.modalMultiMes.classList.add('modal-overlay--escondida');
};

window.confirmarMultiMes = async function() {
  el.erroMultiMes.textContent = '';
  const descricao  = el.descMultiMes.value.trim();
  const valor      = parseFloat(el.valorMultiMes.value);
  const tipo       = document.querySelector('input[name="tipo-multi"]:checked')?.value;
  const checkboxes = [...document.querySelectorAll('input[name="mes-check"]:checked')];
  if (!descricao)              { el.erroMultiMes.textContent = 'Informe a descrição.'; return; }
  if (!valor || valor <= 0)    { el.erroMultiMes.textContent = 'Informe um valor válido.'; return; }
  if (!tipo)                   { el.erroMultiMes.textContent = 'Selecione o tipo.'; return; }
  if (checkboxes.length === 0) { el.erroMultiMes.textContent = 'Selecione ao menos um mês.'; return; }

  const btn = document.getElementById('btn-confirmar-multi');
  btn.disabled = true; btn.textContent = 'Salvando...';
  try {
    await Promise.all(checkboxes.map(cb =>
      salvarTransacaoNoMes(cb.value, { descricao, valor, valor_restante: valor, tipo })
    ));
    fecharModalMultiMes();
    await carregarMeses();
  } catch (erro) {
    el.erroMultiMes.textContent = traduzirErro(erro);
  } finally {
    btn.disabled = false; btn.textContent = 'Lançar em todos';
  }
};

/* ------------------------------------------------------------------ *
 *  Abatimentos
 * ------------------------------------------------------------------ */

window.abrirModalAbatimento = async function(transacaoId) {
  const transacao = estado.transacoes.find(t => t.id === transacaoId);
  if (!transacao) return;
  estado.transacaoAbatendo      = transacao;
  el.erroAbatimento.textContent = '';
  el.valorAbatimento.value      = '';
  el.descAbatimento.value       = '';
  el.modalInfo.innerHTML = `<strong>${esc(transacao.descricao)}</strong><br>`
    + `Original: ${fmt(transacao.valor)} &nbsp;|&nbsp; Restante: <strong>${fmt(valorEfetivo(transacao))}</strong>`;
  await carregarHistoricoAbatimentos(transacaoId);
  el.modalAbatimento.classList.remove('modal-overlay--escondida');
};

async function carregarHistoricoAbatimentos(transacaoId) {
  const { data, error } = await supabase
    .from('abatimentos')
    .select('*')
    .eq('transacao_id', transacaoId)
    .order('criado_em', { ascending: false });

  if (error || !data || data.length === 0) { el.modalHistorico.innerHTML = ''; return; }
  el.modalHistorico.innerHTML = `
    <p class="historico-titulo">Histórico de abatimentos</p>
    ${data.map(ab => {
      const data_ = new Date(ab.criado_em).toLocaleDateString('pt-BR');
      return `<div class="historico-item"><span>${esc(ab.descricao || 'Abatimento')} · ${data_}</span><span>- ${fmt(ab.valor)}</span></div>`;
    }).join('')}`;
}

window.fecharModalAbatimento = function() {
  el.modalAbatimento.classList.add('modal-overlay--escondida');
  estado.transacaoAbatendo = null;
};

window.confirmarAbatimento = async function() {
  const transacao   = estado.transacaoAbatendo;
  const valorAbater = parseFloat(el.valorAbatimento.value);
  const descricaoAb = el.descAbatimento.value.trim() || 'Abatimento';
  const restante    = valorEfetivo(transacao);
  el.erroAbatimento.textContent = '';
  if (!valorAbater || valorAbater <= 0) { el.erroAbatimento.textContent = 'Informe um valor válido.'; return; }
  if (valorAbater > restante)           { el.erroAbatimento.textContent = `Máximo: ${fmt(restante)}`; return; }

  const novoRestante = +(restante - valorAbater).toFixed(2);
  const { error: erroAb } = await supabase.from('abatimentos')
    .insert({ transacao_id: transacao.id, valor: valorAbater, descricao: descricaoAb });
  if (erroAb) { el.erroAbatimento.textContent = traduzirErro(erroAb); return; }

  const { error } = await supabase.from('transacoes')
    .update({ valor_restante: novoRestante })
    .eq('id', transacao.id);
  if (error) { el.erroAbatimento.textContent = traduzirErro(error); return; }

  await registrarLog(estado.mesAtualId, 'abateu', { descricao: transacao.descricao, valor: valorAbater });
  fecharModalAbatimento();
  await carregarTransacoes();
};

/* ------------------------------------------------------------------ *
 *  Render da tela de lançamentos
 * ------------------------------------------------------------------ */

function renderizarLancamentos() {
  renderizarLista();
  atualizarResumo();
  renderizarIndicador();
}

function renderizarLista() {
  if (estado.transacoes.length === 0) {
    el.lista.innerHTML = '<li class="lista-transacoes__vazia">Nenhuma transação ainda. Adicione uma acima. ✦</li>';
    return;
  }
  el.lista.innerHTML = estado.transacoes.map(t => {
    const vr      = valorEfetivo(t);
    const abatido = vr < Number(t.valor);
    const sinal   = t.tipo === 'entrada' ? '+' : '-';
    const cls     = t.tipo === 'entrada' ? 'transacao--entrada' : 'transacao--saida';
    return `
      <li class="transacao ${cls}">
        <div class="transacao__info">
          <span class="transacao__descricao">${esc(t.descricao)}</span>
          ${abatido ? `<span class="transacao__abatido">Restante: ${fmt(vr)} de ${fmt(t.valor)}</span>` : ''}
        </div>
        <span class="transacao__valor">${sinal} ${fmt(vr)}</span>
        <div class="transacao__acoes">
          <button class="transacao__btn transacao__btn--editar" onclick="abrirModalEdicao('${t.id}')" title="Editar">✎</button>
          ${t.tipo === 'saida' ? `<button class="transacao__btn transacao__btn--abater" onclick="abrirModalAbatimento('${t.id}')" title="Abater">⊖</button>` : ''}
          <button class="transacao__btn transacao__btn--remover" onclick="removerTransacao('${t.id}')" title="Remover">✕</button>
        </div>
      </li>`;
  }).join('');
}

function somarPorTipo(tipo) {
  return estado.transacoes.filter(t => t.tipo === tipo).reduce((a, t) => a + valorEfetivo(t), 0);
}

function atualizarResumo() {
  const entradas = somarPorTipo('entrada');
  const saidas   = somarPorTipo('saida');
  el.totalEntradas.textContent = fmt(entradas);
  el.totalSaidas.textContent   = fmt(saidas);
  el.saldoTotal.textContent    = fmt(entradas - saidas);
  el.cardSaldo.classList.toggle('saldo-negativo', entradas - saidas < 0);
}

/* ------------------------------------------------------------------ *
 *  Histórico de atividades
 * ------------------------------------------------------------------ */

window.abrirHistoricoAtividades = async function() {
  el.modalHistoricoAtiv.classList.remove('modal-overlay--escondida');
  el.listaLogs.innerHTML = '<p style="color:var(--cor-texto-suave);font-size:.85rem;text-align:center;padding:1rem">Carregando...</p>';

  const { data, error } = await supabase
    .from('logs')
    .select('*')
    .eq('mes_id', estado.mesAtualId)
    .order('criado_em', { ascending: false });

  if (error || !data || data.length === 0) {
    el.listaLogs.innerHTML = '<p style="color:var(--cor-texto-suave);font-size:.85rem;text-align:center;padding:1rem">Nenhuma atividade registrada ainda.</p>';
    return;
  }

  const icones = { adicionou: '＋', removeu: '✕', editou: '✎', abateu: '⊖' };
  const cores  = { adicionou: 'var(--cor-entrada)', removeu: 'var(--cor-saida)', editou: 'var(--cor-acento)', abateu: 'var(--cor-alerta)' };

  el.listaLogs.innerHTML = data.map(log => {
    const quando  = new Date(log.criado_em);
    const dataFmt = quando.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
    const horaFmt = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `
      <div class="log-item">
        <span class="log-item__icone" style="color:${cores[log.acao] || 'var(--cor-texto-suave)'}">${icones[log.acao] || '●'}</span>
        <div class="log-item__info">
          <span class="log-item__acao">${log.acao.charAt(0).toUpperCase() + log.acao.slice(1)} <strong>${esc(log.descricao)}</strong>${log.valor ? ` — ${fmt(log.valor)}` : ''}</span>
          ${log.extra ? `<span class="log-item__extra">${esc(log.extra)}</span>` : ''}
          <span class="log-item__data">${dataFmt} às ${horaFmt}</span>
        </div>
      </div>`;
  }).join('');
};

window.fecharHistoricoAtividades = function() {
  el.modalHistoricoAtiv.classList.add('modal-overlay--escondida');
};

/* ------------------------------------------------------------------ *
 *  Indicador 50-30-20
 * ------------------------------------------------------------------ */

function renderizarIndicador() {
  const painel = document.getElementById('painel-5030-20');
  if (!painel) return;

  const entradas = somarPorTipo('entrada');
  const saidas   = somarPorTipo('saida');
  const base     = Number(estado.metaMes) || entradas || 0;

  if (base === 0) {
    painel.innerHTML = `
      <div class="indicador-vazio">
        <span>Configure sua renda de referência para ver o indicador 50-30-20</span>
        <button class="botao-configurar-meta" onclick="abrirModalMeta()">Configurar</button>
      </div>`;
    return;
  }

  const pNecessidades = Math.min(100, +((saidas / base) * 100).toFixed(1));
  const pSaldo        = Math.max(0,  +(((base - saidas) / base) * 100).toFixed(1));
  const meta20        = base * 0.2;
  const poupanca      = Math.max(0, base - saidas);

  const statusSaidas   = saidas   > base * 0.5 ? 'critico'  : saidas > base * 0.4 ? 'atencao' : 'positivo';
  const statusPoupanca = poupanca >= meta20    ? 'positivo' : poupanca > 0        ? 'atencao' : 'critico';
  const cores = { positivo: 'var(--cor-entrada)', atencao: 'var(--cor-alerta)', critico: 'var(--cor-saida)' };

  painel.innerHTML = `
    <div class="indicador-header">
      <span class="indicador-titulo">Regra 50-30-20</span>
      <button class="botao-configurar-meta" onclick="abrirModalMeta()" title="Configurar renda de referência">⚙ ${estado.metaMes ? fmt(estado.metaMes) : 'Configurar'}</button>
    </div>
    <div class="indicador-barra-wrap">
      <div class="indicador-barra-label">
        <span>Gastos</span>
        <span style="color:${cores[statusSaidas]}">${fmt(saidas)} <small>(${pNecessidades}% / meta 50%)</small></span>
      </div>
      <div class="indicador-barra">
        <div class="indicador-barra__fill indicador-barra__fill--${statusSaidas}" style="width:${Math.min(pNecessidades, 100)}%"></div>
        <div class="indicador-barra__meta" style="left:50%"></div>
      </div>
    </div>
    <div class="indicador-barra-wrap">
      <div class="indicador-barra-label">
        <span>Disponível / Poupança</span>
        <span style="color:${cores[statusPoupanca]}">${fmt(poupanca)} <small>(${pSaldo}% / meta 20%)</small></span>
      </div>
      <div class="indicador-barra">
        <div class="indicador-barra__fill indicador-barra__fill--${statusPoupanca}" style="width:${Math.min(pSaldo, 100)}%"></div>
        <div class="indicador-barra__meta" style="left:20%"></div>
      </div>
    </div>
    <div class="indicador-resumo">
      <span class="indicador-resumo__item indicador-resumo__item--${statusSaidas}">Gastos: ${pNecessidades}%</span>
      <span class="indicador-resumo__item indicador-resumo__item--${statusPoupanca}">Sobra: ${pSaldo}%</span>
      <span class="indicador-resumo__item indicador-resumo__item--${poupanca >= meta20 ? 'positivo' : 'critico'}">Meta 20% atingida: ${poupanca >= meta20 ? 'Sim ✓' : 'Não ✗'}</span>
    </div>`;
}

window.abrirModalMeta = function() {
  const modal = document.getElementById('modal-meta');
  const input = document.getElementById('input-meta-renda');
  input.value = estado.metaMes || '';
  document.getElementById('erro-meta').textContent = '';
  modal.classList.remove('modal-overlay--escondida');
  setTimeout(() => input.focus(), 50);
};

window.fecharModalMeta = function() {
  document.getElementById('modal-meta').classList.add('modal-overlay--escondida');
};

window.salvarConfigMeta = async function() {
  const input = document.getElementById('input-meta-renda');
  const valor = parseFloat(input.value);
  if (!valor || valor <= 0) {
    document.getElementById('erro-meta').textContent = 'Informe um valor válido.';
    return;
  }
  const btn = document.getElementById('btn-salvar-meta');
  btn.disabled = true; btn.textContent = 'Salvando...';

  // A antiga subcoleção "config" virou uma coluna da própria linha do mês.
  const { error } = await supabase.from('meses')
    .update({ meta_renda: valor })
    .eq('id', estado.mesAtualId);

  btn.disabled = false; btn.textContent = 'Salvar';
  if (error) { document.getElementById('erro-meta').textContent = traduzirErro(error); return; }

  estado.metaMes = valor;
  fecharModalMeta();
  renderizarIndicador();
  await carregarMeses();
};

window.voltarDoDashboard = function() {
  mostrarTela('tela-meses');
};

// Consumido por dashboard.js.
export { supabase, estado, fmt };

/* ------------------------------------------------------------------ *
 *  Sessão — dispara INITIAL_SESSION no carregamento e depois a cada
 *  login/logout. As chamadas async saem do callback (setTimeout) porque
 *  await dentro dele pode travar o cliente do Supabase.
 * ------------------------------------------------------------------ */

supabase.auth.onAuthStateChange((_evento, sessao) => {
  const usuario = sessao?.user;

  if (usuario) {
    estado.usuarioAtual = {
      id:    usuario.id,
      email: usuario.email,
      nome:  usuario.user_metadata?.nome || usuario.email,
    };
    el.usuarioNome.textContent  = estado.usuarioAtual.nome;
    el.usuarioNome2.textContent = estado.usuarioAtual.nome;
    renderizarRail();
    mostrarTela('tela-meses');
    setTimeout(() => { carregarMeses(); ligarRealtime(); }, 0);
  } else {
    estado.usuarioAtual = null;
    limparSessao();
    window.limparCacheDashboard?.();
    mostrarTela('tela-auth');
  }
});

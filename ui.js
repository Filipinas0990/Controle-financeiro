import { estado, esc, rotuloMes, avisarMudanca } from './core.js';

/** Troca de página pela URL (#/view). Na mesma página, só redesenha. */
export function navegar(view) {
  const alvo = `#/${view}`;
  if (location.hash === alvo) avisarMudanca();
  else location.hash = alvo;
}

/* ------------------------------------------------------------------ *
 *  Ícones (traço de 1.8px, 24×24)
 * ------------------------------------------------------------------ */

const ICONES = {
  'visao-geral': '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  transacoes:    '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  projecoes:     '<path d="m3 17 6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
  relatorios:    '<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  usuario:       '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  predio:        '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01"/><path d="M10 21v-3h4v3"/>',
  mais:          '<path d="M12 5v14M5 12h14"/>',
  calendario:    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  'chev-esq':    '<path d="m15 18-6-6 6-6"/>',
  'chev-dir':    '<path d="m9 18 6-6-6-6"/>',
  'chev-baixo':  '<path d="m6 9 6 6 6-6"/>',
  carteira:      '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  'seta-entrada':'<path d="M17 7 7 17"/><path d="M17 17H7V7"/>',
  'seta-saida':  '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
  'seta-dir':    '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  escudo:        '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  sino:          '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  brilho:        '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M17 5h4M5 17v4M3 19h4"/>',
  ajuda:         '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  editar:        '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  lixeira:       '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  check:         '<path d="M20 6 9 17l-5-5"/>',
  relogio:       '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  abater:        '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  historico:     '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  download:      '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  busca:         '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  fechar:        '<path d="M18 6 6 18M6 6l12 12"/>',
  menu:          '<path d="M4 6h16M4 12h16M4 18h16"/>',
  sair:          '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  ajustes:       '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  repetir:       '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  alerta:        '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  tabela:        '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
};

export function icone(nome, classe = '') {
  return `<svg class="ico ${classe}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[nome] || ''}</svg>`;
}

/** Troca cada <span data-icone="x"> do HTML estático pelo SVG. */
export function preencherIcones(raiz = document) {
  raiz.querySelectorAll('[data-icone]').forEach(el => {
    el.innerHTML = icone(el.dataset.icone);
    el.removeAttribute('data-icone');
  });
}

/* ------------------------------------------------------------------ *
 *  Ações por delegação: data-acao="nome" em qualquer elemento clicável.
 *  Cada módulo registra as suas; não há onclick espalhado no HTML.
 * ------------------------------------------------------------------ */

const acoes = {};
const mudancas = {};

export function registrarAcoes(mapa)   { Object.assign(acoes, mapa); }
export function registrarMudancas(mapa) { Object.assign(mudancas, mapa); }

document.addEventListener('click', (evento) => {
  const alvo = evento.target.closest('[data-acao]');
  if (!alvo || alvo.disabled) return;
  const acao = acoes[alvo.dataset.acao];
  if (!acao) return;
  evento.preventDefault();
  acao(alvo.dataset, alvo, evento);
});

// Teclado nos alvos de gráfico (elementos SVG não são botões de verdade).
document.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Enter' && evento.key !== ' ') return;
  const alvo = evento.target.closest?.('svg [data-acao]');
  if (!alvo) return;
  evento.preventDefault();
  acoes[alvo.dataset.acao]?.(alvo.dataset, alvo, evento);
});

['change', 'input'].forEach(tipo => document.addEventListener(tipo, (evento) => {
  const alvo = evento.target.closest('[data-mudanca]');
  if (!alvo) return;
  const [nome, quando = 'change'] = alvo.dataset.mudanca.split(':');
  if (quando === tipo) mudancas[nome]?.(alvo.value, alvo, evento);
}));

/* ------------------------------------------------------------------ *
 *  Toasts
 * ------------------------------------------------------------------ */

export function toast(mensagem, tipo = 'ok') {
  const area = document.getElementById('toasts');
  if (!area) return;
  const item = document.createElement('div');
  item.className = `toast toast--${tipo}`;
  item.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  item.innerHTML = `${icone(tipo === 'erro' ? 'alerta' : 'check')}<span>${esc(mensagem)}</span>`;
  area.appendChild(item);
  requestAnimationFrame(() => item.classList.add('toast--visivel'));
  setTimeout(() => {
    item.classList.remove('toast--visivel');
    setTimeout(() => item.remove(), 300);
  }, tipo === 'erro' ? 6000 : 3200);
}

/* ------------------------------------------------------------------ *
 *  Modais
 * ------------------------------------------------------------------ */

const pilha = [];

export function abrirModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  pilha.push({ id, foco: document.activeElement });
  modal.hidden = false;
  document.body.classList.add('com-modal');
  requestAnimationFrame(() => {
    modal.classList.add('modal--aberto');
    const primeiro = modal.querySelector('[autofocus], input:not([type="radio"]):not([type="checkbox"]):not([hidden]), select, textarea, button.btn--primario');
    primeiro?.focus();
  });
}

export function fecharModal(id) {
  const indice = id ? pilha.findIndex(p => p.id === id) : pilha.length - 1;
  if (indice < 0) return;
  const [{ id: alvo, foco }] = pilha.splice(indice, 1);
  const modal = document.getElementById(alvo);
  modal.classList.remove('modal--aberto');
  modal.hidden = true;
  if (!pilha.length) document.body.classList.remove('com-modal');
  modal.dispatchEvent(new CustomEvent('fechou'));
  foco?.focus?.();
}

export function modalAberto() { return pilha.length > 0; }

registrarAcoes({ 'fechar-modal': (_d, el) => fecharModal(el.closest('.modal')?.id) });

// Clique no fundo escuro fecha; Esc fecha o modal de cima.
document.addEventListener('mousedown', (evento) => {
  if (evento.target.classList?.contains('modal')) fecharModal(evento.target.id);
});
document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape' && pilha.length) { evento.preventDefault(); fecharModal(); }
});

/** Substitui o confirm() do navegador. Resolve true/false. */
export function confirmar({ titulo, mensagem, botao = 'Remover', perigo = true }) {
  const modal = document.getElementById('modal-confirmar');
  modal.querySelector('#mc-titulo').textContent   = titulo;
  modal.querySelector('#mc-mensagem').textContent = mensagem;
  const ok = modal.querySelector('#mc-ok');
  ok.textContent = botao;
  ok.className   = `btn ${perigo ? 'btn--perigo' : 'btn--primario'}`;

  return new Promise(resolver => {
    let resposta = false;
    const aoClicar = () => { resposta = true; fecharModal('modal-confirmar'); };
    ok.addEventListener('click', aoClicar, { once: true });
    modal.addEventListener('fechou', () => {
      ok.removeEventListener('click', aoClicar);
      resolver(resposta);
    }, { once: true });
    abrirModal('modal-confirmar');
  });
}

/** Desabilita o botão e troca o texto enquanto a promessa roda. */
export async function comCarregando(botao, texto, tarefa) {
  const original = botao.innerHTML;
  botao.disabled = true;
  botao.textContent = texto;
  try { return await tarefa(); }
  finally { botao.disabled = false; botao.innerHTML = original; }
}

/* ------------------------------------------------------------------ *
 *  Peças de página
 * ------------------------------------------------------------------ */

export function cabecalhoPagina({ eyebrow, titulo, sub, acao = true }) {
  return `
    <header class="pagina__topo">
      <div>
        <p class="eyebrow">${esc(eyebrow)}</p>
        <h1 class="pagina__titulo">${esc(titulo)}</h1>
        <p class="pagina__sub">${esc(sub)}</p>
      </div>
      ${acao ? `<button class="btn btn--primario btn--grande" data-acao="nova-transacao">${icone('mais')} Nova transação</button>` : ''}
    </header>`;
}

/** Abas Pessoal/Empresa + navegação de mês (ou outro conteúdo à direita). */
export function barraContexto({ direita } = {}) {
  const empresa = estado.contexto === 'empresa';
  return `
    <div class="barra-ctx">
      <div class="abas" role="tablist" aria-label="Espaço financeiro">
        <button class="aba ${empresa ? '' : 'aba--ativa'}" role="tab" aria-selected="${!empresa}" data-acao="contexto" data-valor="pessoal">${icone('usuario')}Minha vida financeira</button>
        <button class="aba ${empresa ? 'aba--ativa' : ''}" role="tab" aria-selected="${empresa}" data-acao="contexto" data-valor="empresa">${icone('predio')}Minha empresa</button>
      </div>
      ${direita ?? navegacaoMes()}
    </div>`;
}

export function navegacaoMes() {
  return `
    <div class="nav-mes">
      <button class="icone-btn icone-btn--sm" data-acao="mes-anterior" aria-label="Mês anterior">${icone('chev-esq')}</button>
      <button class="nav-mes__atual" data-acao="mes-hoje" title="Voltar para o mês atual">${icone('calendario')}<span>${rotuloMes(estado.mesSel)}</span></button>
      <button class="icone-btn icone-btn--sm" data-acao="mes-proximo" aria-label="Próximo mês">${icone('chev-dir')}</button>
    </div>`;
}

/** Linha fina de contexto abaixo das abas ("● texto ......... link →"). */
export function linhaAviso({ texto, tom = 'neutro', link, acao, href }) {
  const destino = link
    ? (href ? `<a class="aviso__link" href="${href}">${esc(link)}${icone('seta-dir')}</a>`
            : `<button class="aviso__link" data-acao="${acao}">${esc(link)}${icone('seta-dir')}</button>`)
    : '';
  return `<div class="aviso aviso--${tom}"><span class="aviso__texto"><i class="ponto"></i>${texto}</span>${destino}</div>`;
}

export function estadoVazio({ titulo, texto, botao, acao = 'nova-transacao' }) {
  return `
    <div class="vazio">
      <span class="vazio__icone">${icone('brilho')}</span>
      <strong>${esc(titulo)}</strong>
      <p>${esc(texto)}</p>
      ${botao ? `<button class="btn btn--secundario" data-acao="${acao}">${icone('mais')}${esc(botao)}</button>` : ''}
    </div>`;
}

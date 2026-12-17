import { api, quandoPerderSessao } from './api.js';
import { estado, limparEstado, avisarMudanca, salvarPreferencia } from './estado.js';
import { iniciarDemo, encerrarDemo } from './armazenamento.js';
import { carregarTudo } from './carga.js';
import { ligarTempoReal, desligarTempoReal } from './tempo-real.js';
import { traduzirErro } from './erros.js';
import { toast } from './toasts.js';

/* ------------------------------------------------------------------ *
 *  Login, sessão e demonstração
 *
 *  Não há cadastro no app: as contas são criadas no terminal com
 *  npm run criar-usuario (veja o README).
 * ------------------------------------------------------------------ */

function mostrar(tela) {
  estado.tela = tela;
  avisarMudanca();
}

function abrirApp(usuario) {
  limparEstado();
  estado.usuario = usuario;
  mostrar('app');
  carregarTudo();
  ligarTempoReal();
}

/** Espaço escolhido no login: abre nele e vira a escolha da próxima visita. */
function escolherEspaco(contexto) {
  estado.contexto = contexto === 'empresa' ? 'empresa' : 'pessoal';
  salvarPreferencia('contexto', estado.contexto);
}

function voltarAoLogin() {
  desligarTempoReal();
  limparEstado();
  history.replaceState(null, '', location.pathname);
  mostrar('login');
}

/**
 * Ao abrir o app, pergunta à API se já existe sessão (o cookie vai
 * sozinho). Devolve a função que para de acompanhar.
 */
export function acompanharSessao() {
  const controle = new AbortController();

  quandoPerderSessao(() => {
    if (estado.demo || estado.tela !== 'app') return;
    voltarAoLogin();
    toast('Sua sessão expirou. Entre de novo.', 'erro');
  });

  api('/auth/eu', { sinal: controle.signal })
    .then(({ usuario }) => { if (!estado.demo) abrirApp(usuario); })
    .catch(erro => {
      if (erro.name === 'AbortError' || estado.demo) return;
      if (erro.status !== 401) console.warn('Não deu para verificar a sessão:', erro);
      mostrar('login');
    });

  return () => {
    controle.abort();
    quandoPerderSessao(() => {});
    desligarTempoReal();
  };
}

/** Devolve a mensagem de erro, ou null quando deu certo. */
export async function entrar(email, senha, contexto) {
  try {
    const { usuario } = await api('/auth/entrar', { metodo: 'POST', corpo: { email: email.trim(), senha } });
    if (estado.demo) encerrarDemo();
    escolherEspaco(contexto);
    if (location.hash !== '#/visao-geral') history.replaceState(null, '', '#/visao-geral');
    abrirApp(usuario);
    return null;
  } catch (erro) {
    return traduzirErro(erro);
  }
}

export async function sair() {
  try {
    await api('/auth/sair', { metodo: 'POST' });
  } catch (erro) {
    console.warn('Falha ao encerrar a sessão no servidor:', erro);
  }
  voltarAoLogin();
}

export function entrarDemo(contexto) {
  desligarTempoReal();
  iniciarDemo();
  limparEstado();
  escolherEspaco(contexto);
  estado.usuario = { id: 'demo', email: '', nome: 'Visitante' };
  if (location.hash !== '#/visao-geral') history.replaceState(null, '', '#/visao-geral');
  mostrar('app');
  carregarTudo();
}

export function sairDemo() {
  encerrarDemo();
  voltarAoLogin();
  requestAnimationFrame(() => document.getElementById('login-email')?.focus());
}

import { api, quandoPerderSessao } from './api.js';
import { estado, limparEstado, avisarMudanca } from './estado.js';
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
 *
 *  Cada conta é pessoal ou de empresa, e o app abre direto o espaço
 *  do tipo dela: ninguém escolhe nem troca de espaço depois de entrar.
 * ------------------------------------------------------------------ */

function mostrar(tela) {
  estado.tela = tela;
  avisarMudanca();
}

/** Espaço que a conta usa: o tipo dela ('pessoal' ou 'empresa'). */
const espacoDa = usuario => (usuario?.tipo === 'empresa' ? 'empresa' : 'pessoal');

function abrirApp(usuario) {
  limparEstado();
  estado.usuario  = usuario;
  estado.contexto = espacoDa(usuario);
  mostrar('app');
  carregarTudo();
  ligarTempoReal();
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
export async function entrar(email, senha) {
  try {
    const { usuario } = await api('/auth/entrar', { metodo: 'POST', corpo: { email: email.trim(), senha } });
    if (estado.demo) encerrarDemo();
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

/** Demonstração com dados de exemplo, como se fosse uma conta do tipo escolhido. */
export function entrarDemo(tipo) {
  desligarTempoReal();
  iniciarDemo();
  limparEstado();
  estado.usuario  = { id: 'demo', email: '', nome: 'Visitante', tipo };
  estado.contexto = espacoDa(estado.usuario);
  if (location.hash !== '#/visao-geral') history.replaceState(null, '', '#/visao-geral');
  mostrar('app');
  carregarTudo();
}

export function sairDemo() {
  encerrarDemo();
  voltarAoLogin();
  requestAnimationFrame(() => document.getElementById('login-email')?.focus());
}

import { api, quandoPerderSessao } from './api.js';
import { estado, limparEstado, avisarMudanca } from './estado.js';
import { iniciarDemo, encerrarDemo } from './armazenamento.js';
import { carregarTudo } from './carga.js';
import { ligarTempoReal, desligarTempoReal } from './tempo-real.js';
import { traduzirErro } from './erros.js';
import { toast } from './toasts.js';
import { sincronizarPendentes } from './treinos.js';

/* ------------------------------------------------------------------ *
 *  Login, sessão e demonstração
 *
 *  Não há cadastro no app: as contas são criadas no terminal com
 *  npm run criar-usuario (veja o README).
 *
 *  Cada conta é pessoal ou de empresa, e o app abre direto o espaço
 *  do tipo dela: ninguém escolhe nem troca de espaço depois de entrar.
 *
 *  Sessão offline: guarda só os dados básicos do usuário no aparelho
 *  para que o app abra em Treinos mesmo sem internet (ex.: academia).
 *  Qualquer 401 ou sair() apaga esse registro local.
 * ------------------------------------------------------------------ */

const CHAVE_SESSAO_OFFLINE = 'kelmor:sessao-offline';

function salvarSessaoOffline(u) {
  if (typeof localStorage === 'undefined' || !u?.id) return;
  try {
    localStorage.setItem(CHAVE_SESSAO_OFFLINE, JSON.stringify({
      id: u.id, email: u.email, nome: u.nome, tipo: u.tipo, areas_ocultas: u.areas_ocultas ?? [],
    }));
  } catch { /* modo privado ou sem espaço */ }
}

function lerSessaoOffline() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_SESSAO_OFFLINE) ?? 'null');
    return salvo?.id ? salvo : null;
  } catch {
    return null;
  }
}

function limparSessaoOffline() {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.removeItem(CHAVE_SESSAO_OFFLINE); } catch { /* ignora */ }
}

function mostrar(tela) {
  estado.tela = tela;
  avisarMudanca();
}

/** Espaço que a conta usa: o tipo dela ('pessoal' ou 'empresa'). */
const espacoDa = usuario => (usuario?.tipo === 'empresa' ? 'empresa' : 'pessoal');

function abrirApp(usuario) {
  limparEstado();
  salvarSessaoOffline(usuario);
  estado.usuario  = usuario;
  estado.contexto = espacoDa(usuario);
  estado.offline  = false;
  mostrar('app');
  carregarTudo();
  ligarTempoReal();
}

function abrirAppOffline(usuario, erro) {
  limparEstado();
  estado.usuario  = usuario;
  estado.contexto = espacoDa(usuario);
  estado.offline  = true;
  estado.erro     = erro;
  mostrar('app');
}

function voltarAoLogin() {
  desligarTempoReal();
  limparEstado();
  limparSessaoOffline();
  history.replaceState(null, '', location.pathname);
  mostrar('login');
}

/**
 * Ao abrir o app, pergunta à API se já existe sessão (o cookie vai
 * sozinho). Se estiver sem internet mas já tiver entrado antes neste
 * aparelho, abre em modo offline (para registrar treinos na academia).
 * Devolve a função que para de acompanhar.
 */
export function acompanharSessao() {
  const controle = new AbortController();

  quandoPerderSessao(() => {
    if (estado.demo || estado.tela !== 'app') return;
    voltarAoLogin();
    toast('Sua sessão expirou. Entre de novo.', 'erro');
  });

  function aoFicarOffline() {
    estado.offline = true;
    avisarMudanca();
  }

  function aoVoltarOnline() {
    estado.offline = false;
    avisarMudanca();
    if (estado.demo || estado.tela !== 'app') return;
    api('/sessao')
      .then(async ({ usuario }) => {
        if (estado.demo) return;
        salvarSessaoOffline(usuario);
        estado.usuario = usuario;
        estado.offline = false;
        if (!estado.carregado || estado.erro) carregarTudo();
        ligarTempoReal();
        const { enviados } = await sincronizarPendentes().catch(() => ({ enviados: 0 }));
        if (enviados > 0) {
          toast(enviados === 1 ? '1 treino pendente foi sincronizado.' : `${enviados} itens pendentes foram sincronizados.`);
        }
      })
      .catch(() => {});
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('offline', aoFicarOffline);
    window.addEventListener('online', aoVoltarOnline);
  }

  api('/sessao', { sinal: controle.signal })
    .then(({ usuario }) => { if (!estado.demo) abrirApp(usuario); })
    .catch(erro => {
      if (erro.name === 'AbortError' || estado.demo) return;
      if (erro.codigo === 'sem_conexao') {
        const salvo = lerSessaoOffline();
        if (salvo) {
          abrirAppOffline(salvo, erro);
          return;
        }
      }
      if (erro.status !== 401) console.warn('Não deu para verificar a sessão:', erro);
      if (erro.status === 401) limparSessaoOffline();
      mostrar('login');
    });

  return () => {
    controle.abort();
    quandoPerderSessao(() => {});
    desligarTempoReal();
    if (typeof window !== 'undefined') {
      window.removeEventListener('offline', aoFicarOffline);
      window.removeEventListener('online', aoVoltarOnline);
    }
  };
}

/** Devolve a mensagem de erro, ou null quando deu certo. */
export async function entrar(email, senha) {
  try {
    const { usuario } = await api('/sessao', { metodo: 'POST', corpo: { email: email.trim(), senha } });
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
    await api('/sessao', { metodo: 'DELETE' });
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

import { recarregar } from './carga.js';
import { api, PREFIXO } from './api.js';

/* ------------------------------------------------------------------ *
 *  Tempo real: mudanças feitas em outra aba ou aparelho recarregam os dados
 *
 *  A API avisa por Server-Sent Events (/api/v1/eventos), alimentada pelo
 *  LISTEN/NOTIFY do Postgres. Se a conexão cair, o EventSource tenta
 *  de novo sozinho.
 * ------------------------------------------------------------------ */

let fonte = null;
let agendada = null;
let conferencia = null;

// Uma rajada de escritas (ex.: lançar em 12 meses) vira uma recarga só.
function agendarRecarga() {
  clearTimeout(agendada);
  agendada = setTimeout(() => recarregar().catch(e => console.warn('Falha ao recarregar:', e)), 400);
}

// Derrubaram a sessão desta aba. Se foi este navegador que trocou a senha ou
// saiu dos outros aparelhos, o cookie novo está chegando: espera e confere.
// Sem sessão, o 401 já leva para o login (lib/sessao.js).
function conferirSessao() {
  desligarTempoReal();
  clearTimeout(conferencia);
  conferencia = setTimeout(() => {
    api('/sessao').then(ligarTempoReal).catch(erro => { if (erro.status !== 401) conferirSessao(); });
  }, 1500);
}

export function ligarTempoReal() {
  desligarTempoReal();
  let jaConectou = false;
  fonte = new EventSource(`${PREFIXO}/eventos`);
  fonte.addEventListener('mudanca', agendarRecarga);
  fonte.addEventListener('sessao_encerrada', conferirSessao);
  // "pronto" chega a cada (re)conexão. Na volta de uma queda, o que mudou
  // nesse meio-tempo não foi avisado: recarrega por garantia.
  fonte.addEventListener('pronto', () => {
    if (jaConectou) agendarRecarga();
    jaConectou = true;
  });
}

export function desligarTempoReal() {
  clearTimeout(agendada);
  clearTimeout(conferencia);
  fonte?.close();
  fonte = null;
}

import { recarregar } from './carga.js';
import { PREFIXO } from './api.js';

/* ------------------------------------------------------------------ *
 *  Tempo real: mudanças feitas em outra aba ou aparelho recarregam os dados
 *
 *  A API avisa por Server-Sent Events (/api/v1/eventos), alimentada pelo
 *  LISTEN/NOTIFY do Postgres. Se a conexão cair, o EventSource tenta
 *  de novo sozinho.
 * ------------------------------------------------------------------ */

let fonte = null;
let agendada = null;

// Uma rajada de escritas (ex.: lançar em 12 meses) vira uma recarga só.
function agendarRecarga() {
  clearTimeout(agendada);
  agendada = setTimeout(() => recarregar().catch(e => console.warn('Falha ao recarregar:', e)), 400);
}

export function ligarTempoReal() {
  desligarTempoReal();
  let jaConectou = false;
  fonte = new EventSource(`${PREFIXO}/eventos`);
  fonte.addEventListener('mudanca', agendarRecarga);
  // "pronto" chega a cada (re)conexão. Na volta de uma queda, o que mudou
  // nesse meio-tempo não foi avisado: recarrega por garantia.
  fonte.addEventListener('pronto', () => {
    if (jaConectou) agendarRecarga();
    jaConectou = true;
  });
}

export function desligarTempoReal() {
  clearTimeout(agendada);
  fonte?.close();
  fonte = null;
}

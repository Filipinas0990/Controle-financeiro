import { criarLoja } from './loja.js';

/* ------------------------------------------------------------------ *
 *  Toasts: avisos rápidos no rodapé da tela
 * ------------------------------------------------------------------ */

export const listaToasts = criarLoja([]);   // [{ id, mensagem, tipo, saindo }]
let proximoId = 0;

/** tipo: 'ok' | 'aviso' (perto de um limite) | 'erro' */
export function toast(mensagem, tipo = 'ok') {
  const id = ++proximoId;
  listaToasts.definir(lista => [...lista, { id, mensagem, tipo, saindo: false }]);
  setTimeout(() => {
    listaToasts.definir(lista => lista.map(t => (t.id === id ? { ...t, saindo: true } : t)));
    setTimeout(() => listaToasts.definir(lista => lista.filter(t => t.id !== id)), 300);
  }, tipo === 'ok' ? 3200 : 6000);
}

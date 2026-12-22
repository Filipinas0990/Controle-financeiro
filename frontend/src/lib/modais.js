import { criarLoja } from './loja.js';

/* ------------------------------------------------------------------ *
 *  Janelas (modais)
 *
 *  Qualquer parte do app abre uma janela pelo tipo; <CamadaModais> desenha
 *  a pilha. Ao fechar, o foco volta para quem abriu.
 * ------------------------------------------------------------------ */

export const pilhaModais = criarLoja([]);   // [{ id, tipo, props, foco }]
let proximoId = 0;

export function abrirModal(tipo, props = {}) {
  const id = ++proximoId;
  const foco = document.activeElement;
  pilhaModais.definir(pilha => [...pilha, { id, tipo, props, foco }]);
  return id;
}

/** Sem id, fecha a janela de cima. */
export function fecharModal(id) {
  const pilha = pilhaModais.ler();
  const item = id == null ? pilha.at(-1) : pilha.find(m => m.id === id);
  if (!item) return;
  pilhaModais.definir(atual => atual.filter(m => m !== item));
  item.props.aoFechar?.();
  item.foco?.focus?.();
}

/** Substitui o confirm() do navegador. Resolve true/false. */
export function confirmar({ titulo, mensagem, botao = 'Remover', perigo = true }) {
  return new Promise(resolver => {
    abrirModal('confirmar', {
      titulo, mensagem, botao, perigo,
      aoConfirmar: () => resolver(true),
      aoFechar:    () => resolver(false),   // uma promessa só resolve uma vez
    });
  });
}

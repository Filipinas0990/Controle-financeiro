import { useSyncExternalStore } from 'react';

/** Valor atual de uma loja criada com criarLoja(); redesenha quando ele muda. */
export function useLoja(loja) {
  return useSyncExternalStore(loja.assinar, loja.ler);
}

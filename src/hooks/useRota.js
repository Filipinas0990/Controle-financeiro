import { useSyncExternalStore } from 'react';

function assinar(aoMudar) {
  window.addEventListener('hashchange', aoMudar);
  return () => window.removeEventListener('hashchange', aoMudar);
}

const lerHash = () => location.hash;

/** Página aberta, lida da URL: "#/transacoes" → "transacoes". */
export function useRota() {
  return useSyncExternalStore(assinar, lerHash).replace(/^#\/?/, '');
}

import { useSyncExternalStore } from 'react';
import { estado, aoMudar, versaoDoEstado } from '../lib/estado.js';

/** Lê o estado global; o componente é redesenhado a cada avisarMudanca(). */
export function useEstado() {
  useSyncExternalStore(aoMudar, versaoDoEstado);
  return estado;
}

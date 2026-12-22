import { useEffect, useState } from 'react';

/**
 * Fica true dois quadros depois de montar: tempo de o navegador pintar o
 * estado inicial, para a transição de CSS (modal, toast) acontecer.
 */
export function useEntrada() {
  const [entrou, setEntrou] = useState(false);
  useEffect(() => {
    let segundo;
    const primeiro = requestAnimationFrame(() => { segundo = requestAnimationFrame(() => setEntrou(true)); });
    return () => { cancelAnimationFrame(primeiro); cancelAnimationFrame(segundo); };
  }, []);
  return entrou;
}

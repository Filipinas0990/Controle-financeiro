import { useLayoutEffect, useState } from 'react';

/** Largura do elemento em px, atualizada quando ele muda de tamanho (variações < 2px são ignoradas). */
export function useLargura(ref) {
  const [largura, setLargura] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const medir = () => {
      const w = Math.round(el.clientWidth);
      setLargura(atual => (Math.abs(w - atual) < 2 ? atual : w));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [ref]);
  return largura;
}

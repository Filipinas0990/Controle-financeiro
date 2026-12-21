import { useEffect, useState } from 'react';

/** Relógio que anda sozinho (cronômetros do treino e do foco). */
export function useAgora(ligado = true, passo = 1000) {
  const [agora, setAgora] = useState(Date.now);
  useEffect(() => {
    if (!ligado) return undefined;
    setAgora(Date.now());
    const t = setInterval(() => setAgora(Date.now()), passo);
    return () => clearInterval(t);
  }, [ligado, passo]);
  return agora;
}

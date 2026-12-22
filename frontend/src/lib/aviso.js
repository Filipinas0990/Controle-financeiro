/* Aviso de fim de tempo (descanso do treino, foco e pausa dos estudos):
   bipe curto gerado na hora (sem arquivo de som) e vibração no celular. */

export function avisarFimDoTempo({ bipes = 1, tom = 880, som = true, vibrar = true } = {}) {
  if (vibrar) try { navigator.vibrate?.(bipes > 1 ? [180, 80, 180, 80, 180] : [180, 80, 180]); } catch { /* sem vibração */ }
  if (som) try {
    const ctx = new AudioContext();
    for (let i = 0; i < bipes; i++) {
      const inicio = ctx.currentTime + i * 0.55;
      const osc = ctx.createOscillator();
      const vol = ctx.createGain();
      osc.frequency.value = tom;
      vol.gain.setValueAtTime(0.15, inicio);
      vol.gain.exponentialRampToValueAtTime(0.001, inicio + 0.45);
      osc.connect(vol).connect(ctx.destination);
      osc.start(inicio);
      osc.stop(inicio + 0.45);
      if (i === bipes - 1) osc.onended = () => ctx.close();
    }
  } catch { /* navegador sem áudio */ }
}

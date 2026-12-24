import { useEffect, useRef } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { useLoja } from '../hooks/useLoja.js';
import { useRota } from '../hooks/useRota.js';
import { useAgora } from '../hooks/useAgora.js';
import { foco, retomarFoco, verificarFoco, restanteDoFoco, enviarPendentes } from '../lib/estudos.js';
import { avisarFimDoTempo } from '../lib/aviso.js';
import { toast } from '../lib/toasts.js';
import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/* ------------------------------------------------------------------ *
 *  Vigia do foco (fica no app todo, fora das páginas)
 *
 *  O timer de estudo continua quando a pessoa sai da página Estudos:
 *  aqui ele é conferido a cada segundo. No fim do foco: bipe, aviso e a
 *  sessão vai para o histórico. O título da aba mostra o tempo, e fora
 *  de Estudos aparece uma pílula para voltar.
 * ------------------------------------------------------------------ */

const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const MARCA_TITULO = /^(🎯|☕) \d+:\d{2} · /;

export function VigiaFoco() {
  const { demo } = useEstado();
  const f = useLoja(foco);
  const pagina = useRota().split('/')[0];
  const agora = useAgora(!!f?.fim, 1000);

  useEffect(() => {
    if (demo) return undefined;
    retomarFoco();
    enviarPendentes();
    // Voltou a internet: sobe o que ficou na fila do aparelho.
    window.addEventListener('online', enviarPendentes);
    return () => window.removeEventListener('online', enviarPendentes);
  }, [demo]);

  useEffect(() => {
    if (!f?.fim || agora < f.fim) return;
    verificarFoco(agora).then(r => {
      if (r?.evento === 'fim-do-foco') {
        avisarFimDoTempo({ bipes: 2 });
        toast(r.sessao ? `Foco concluído: ${r.sessao.minutos} min no histórico. Hora da pausa. ☕` : 'Foco concluído! Sem internet: ele sobe quando a conexão voltar.');
      } else if (r?.evento === 'fim-da-pausa') {
        avisarFimDoTempo({ tom: 660 });
        toast('Pausa acabou. Bora para o próximo foco? 🎯');
      }
    });
  }, [agora, f]);

  // Título da aba: "🎯 12:34 · …" enquanto conta; volta ao normal quando para.
  const base = useRef(null);
  useEffect(() => {
    const atual = document.title.replace(MARCA_TITULO, '');
    if (f?.fim && f.fase !== 'espera') {
      base.current = atual;
      document.title = `${f.fase === 'foco' ? '🎯' : '☕'} ${fmt(restanteDoFoco(f, agora))} · ${atual}`;
    } else if (base.current != null) {
      document.title = atual;
      base.current = null;
    }
  });

  if (demo || !f || pagina === 'estudos') return null;
  const restante = restanteDoFoco(f, agora);
  return (
    <a href="#/estudos/foco"
       className={cx(
         'fixed right-4 bottom-20 z-60 flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold no-underline shadow-alta lg:bottom-5 print:hidden',
         f.fase === 'foco' ? 'border-marca-600/30 bg-marca-700 text-sobre-marca' : 'border-verde-600/30 bg-verde-100 text-verde-700',
       )}
       aria-label="Abrir o timer de foco">
      <Icone nome="cronometro" className="size-4" />
      {f.fase === 'espera' ? 'Pausa acabou' : <span className="font-mono tabular-nums">{f.fase === 'foco' ? 'Foco' : 'Pausa'} {fmt(restante)}{!f.fim && ' ⏸'}</span>}
    </a>
  );
}

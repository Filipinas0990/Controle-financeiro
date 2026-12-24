import { useLoja } from '../hooks/useLoja.js';
import { useEntrada } from '../hooks/useEntrada.js';
import { useEstado } from '../hooks/useEstado.js';
import { listaToasts } from '../lib/toasts.js';
import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

export function Toasts() {
  const lista = useLoja(listaToasts);
  const { tela } = useEstado();
  return (
    <div
      className={cx(
        // inset-x-4: mensagem longa quebra a linha em vez de passar da tela do celular.
        'pointer-events-none fixed inset-x-4 z-200 flex flex-col items-center gap-2 print:hidden',
        // No app, abaixo de lg, fica acima da barra inferior (64px).
        tela === 'app'
          ? 'bottom-[calc(80px+env(safe-area-inset-bottom))] lg:bottom-6'
          : 'bottom-[calc(24px+env(safe-area-inset-bottom))]',
      )}
      aria-live="polite"
    >
      {lista.map(t => <Toast key={t.id} {...t} />)}
    </div>
  );
}

function Toast({ mensagem, tipo, saindo }) {
  const entrou = useEntrada();
  const visivel = entrou && !saindo;
  return (
    <div
      className={cx(
        'flex items-center gap-2.5 rounded-xl border border-white/10 bg-dica px-4 py-3 text-sm font-medium text-white shadow-alta transition-[opacity,transform] duration-250',
        visivel ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
        tipo === 'erro' ? '[&_svg]:text-vermelho-claro' : tipo === 'aviso' ? '[&_svg]:text-amarelo-600' : '[&_svg]:text-celeste',
      )}
      role={tipo === 'ok' ? 'status' : 'alert'}
    >
      <Icone nome={tipo === 'ok' ? 'check' : 'alerta'} /><span>{mensagem}</span>
    </div>
  );
}

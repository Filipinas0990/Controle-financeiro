import { useLoja } from '../hooks/useLoja.js';
import { useEntrada } from '../hooks/useEntrada.js';
import { listaToasts } from '../lib/toasts.js';
import { cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

export function Toasts() {
  const lista = useLoja(listaToasts);
  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-200 flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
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
        'flex items-center gap-2.5 rounded-xl bg-texto px-4 py-3 text-sm font-medium text-white shadow-alta transition-[opacity,transform] duration-250',
        visivel ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
        tipo === 'erro' ? '[&_svg]:text-vermelho-claro' : '[&_svg]:text-menta',
      )}
      role={tipo === 'erro' ? 'alert' : 'status'}
    >
      <Icone nome={tipo === 'erro' ? 'alerta' : 'check'} /><span>{mensagem}</span>
    </div>
  );
}

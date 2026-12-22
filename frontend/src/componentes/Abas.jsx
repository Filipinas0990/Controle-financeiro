import { cx } from '../estilos/classes.js';

/**
 * Abas de uma página, na URL (#/<base>/<aba>): dá para mandar o link
 * direto para uma aba e o "voltar" do navegador funciona.
 * abas: [[id, rotulo], …]
 */
export function Abas({ base, abas, ativa, rotulo }) {
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-borda px-1 [scrollbar-width:none]" role="tablist" aria-label={rotulo}>
      {abas.map(([id, texto]) => {
        const sel = ativa === id;
        return (
          <a key={id} href={`#/${base}/${id}`} role="tab" aria-selected={sel}
             className={cx(
               '-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-3 text-md no-underline transition-colors duration-150',
               sel ? 'border-marca-600 font-semibold text-marca-700' : 'border-transparent text-texto-2 hover:text-texto',
             )}>
            {texto}
          </a>
        );
      })}
    </nav>
  );
}

import { useEstado } from '../../hooks/useEstado.js';
import { cx, tituloPagina } from '../../estilos/classes.js';
import { rel, mudarRel, periodoAtual } from './periodo.js';
import { lancamentosDoPeriodo } from './dados.js';
import { SeletorPeriodo } from './SeletorPeriodo.jsx';
import { AbaCategorias } from './AbaCategorias.jsx';
import { AbaFluxo } from './AbaFluxo.jsx';
import { AbaLimites } from './AbaLimites.jsx';

/* ------------------------------------------------------------------ *
 *  Relatórios
 *
 *  Um cartão só: título, período no meio e as abas Categorias (rosca ou
 *  linhas), Entradas x Saídas (colunas + saldo) e Limites (barras e ritmo
 *  do mês; #/limites abre direto nela).
 * ------------------------------------------------------------------ */

const ABAS = [['categorias', 'Categorias'], ['fluxo', 'Entradas x Saídas'], ['limites', 'Limites']];

export function Relatorios() {
  const { contexto } = useEstado();
  const p = periodoAtual();
  const lista = lancamentosDoPeriodo(p, rel.naoPagas);

  return (
    <section className="flex flex-col rounded-3xl border border-borda/80 bg-superficie shadow-card [print-color-adjust:exact] print:border-0 print:shadow-none">
      <header className="grid grid-cols-1 items-center gap-3 border-b border-borda px-4 py-4 sm:grid-cols-[1fr_auto_1fr] sm:px-7 sm:py-5">
        <h1 className={cx(tituloPagina, 'max-sm:text-center')}>Relatórios</h1>
        <SeletorPeriodo />
      </header>

      <nav className="flex gap-7 overflow-x-auto [scrollbar-width:none] border-b border-borda px-4 sm:gap-10 sm:px-10 print:hidden" role="tablist" aria-label="Relatórios">
        {ABAS.map(([v, rotulo]) => {
          const ativa = rel.aba === v;
          return (
            <button
              key={v} role="tab" aria-selected={ativa} onClick={() => mudarRel({ aba: v })}
              className={cx(
                '-mb-px shrink-0 whitespace-nowrap border-b-2 bg-transparent py-3.5 text-md cursor-pointer',
                ativa ? 'border-marca-600 font-medium text-marca-600' : 'border-transparent text-texto-2 hover:text-texto',
              )}
            >
              {rotulo}
            </button>
          );
        })}
      </nav>

      <div className="px-4 pt-7 pb-6 sm:px-10 sm:pt-9" role="tabpanel">
        {rel.aba === 'fluxo' ? <AbaFluxo p={p} lista={lista} />
          : rel.aba === 'limites' ? <AbaLimites />
          : <AbaCategorias p={p} lista={lista} contexto={contexto} />}
      </div>
    </section>
  );
}

import { abrirModal } from '../../lib/modais.js';
import { btn, card, cx } from '../../estilos/classes.js';
import { NavegacaoMes } from '../../componentes/BarraContexto.jsx';

/* ------------------------------------------------------------------ *
 *  Mês sem nenhum limite: a página é só este card, enxuto.
 *  Título e mês em cima; no meio, o desenho da lista, o recado e o botão.
 * ------------------------------------------------------------------ */

export function SemLimites() {
  return (
    <section className={card('lista')}>
      {/* Desktop: título à esquerda e o mês no centro. Celular: um embaixo do outro. */}
      <header className="flex flex-col gap-1 border-b border-borda px-5 pt-4 pb-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-4 sm:px-7 sm:py-5">
        <h1 className="text-xl font-bold tracking-snug">Limite de gastos</h1>
        <NavegacaoMes />
      </header>

      <div className="flex flex-col items-center px-5 pt-10 pb-12 text-center sm:px-7 sm:pt-12 sm:pb-14">
        <DesenhoDaLista />
        <h2 className="mt-7 text-lg font-bold">Limites de gastos</h2>
        <p className="mt-2 max-w-[46ch] text-md leading-normal text-texto-2">
          Controle quanto gasta em cada categoria e seja avisado ao se aproximar do limite.
        </p>
        <button className={cx(btn('contorno', { tamanho: 'grande', bloco: true }), 'mt-7 max-w-145')} onClick={() => abrirModal('limite')}>
          Definir limite de gastos
        </button>
      </div>
    </section>
  );
}

/** Duas linhas de categoria em cinza claro, sumindo para baixo. Só enfeite. */
function DesenhoDaLista() {
  const traco = 'block rounded-full bg-esqueleto';
  const linha = (
    <div className="flex flex-col gap-3 py-3">
      <div className="flex items-center gap-3">
        <span className="size-6 shrink-0 rounded-full bg-esqueleto" />
        <span className={cx(traco, 'h-2 w-45')} />
      </div>
      <span className={cx(traco, 'h-2 w-27')} />
      <div className="flex items-center gap-2.5">
        <span className={cx(traco, 'h-2.5 w-22')} />
        <span className={cx(traco, 'h-2 w-12')} />
      </div>
      <span className={cx(traco, 'h-2 w-60 max-w-full')} />
    </div>
  );
  return (
    <div className="w-full max-w-145 text-left [mask-image:linear-gradient(to_bottom,#000_45%,transparent)]" aria-hidden="true">
      {linha}
      <div className="border-t border-borda" />
      {linha}
    </div>
  );
}

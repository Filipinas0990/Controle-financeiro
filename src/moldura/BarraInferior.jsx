import { abrirModal } from '../lib/modais.js';
import { cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';

/* ------------------------------------------------------------------ *
 *  Barra inferior (celular e tablet, onde o menu lateral vira gaveta)
 *
 *  As quatro páginas ao alcance do polegar e, no meio, o botão de nova
 *  transação, que assim nunca some ao rolar. No desktop quem faz isso é
 *  o menu lateral e o botão do cabeçalho da página.
 * ------------------------------------------------------------------ */

// A barra tem h-16 (64px) mais a margem da barra de início do iPhone. A folga
// embaixo do conteúdo (Moldura.jsx) e a altura dos avisos (Toasts.jsx) contam com isso.

const ANTES  = [{ id: 'visao-geral', rotulo: 'Visão geral' }, { id: 'transacoes', rotulo: 'Transações' }];
const DEPOIS = [{ id: 'projecoes', rotulo: 'Projeções' }, { id: 'relatorios', rotulo: 'Relatórios' }];

function Item({ id, rotulo, ativo }) {
  return (
    <a
      href={`#/${id}`}
      aria-current={ativo ? 'page' : undefined}
      className={cx(
        'flex h-full min-w-0 flex-col items-center justify-center gap-1 text-2xs no-underline transition-colors duration-150',
        ativo ? 'font-bold text-verde-800' : 'font-semibold text-texto-2',
      )}
    >
      <span className={cx(
        'grid h-7 w-12 place-items-center rounded-full transition-colors duration-150 [&_svg]:size-5',
        ativo && 'bg-verde-100 text-verde-700',
      )}>
        <Icone nome={id} />
      </span>
      <span className="max-w-full truncate">{rotulo}</span>
    </a>
  );
}

export function BarraInferior({ pagina }) {
  return (
    <nav
      className={cx(
        'fixed inset-x-0 bottom-0 z-70 border-t border-borda bg-white/95 backdrop-blur-[8px] lg:hidden print:hidden',
        'pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]',
      )}
      aria-label="Navegação rápida"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1">
        {ANTES.map(item => <Item key={item.id} {...item} ativo={item.id === pagina} />)}
        <button
          type="button"
          className="mx-auto grid size-12 place-items-center rounded-full bg-verde-700 text-white shadow-[0_6px_16px_rgb(31_107_76/0.35)] cursor-pointer transition-[background-color,transform] duration-150 active:scale-95 hover:bg-verde-800"
          onClick={() => abrirModal('transacao')}
          aria-label="Nova transação"
          title="Nova transação"
        >
          <Icone nome="mais" className="size-6 stroke-[2.2]" />
        </button>
        {DEPOIS.map(item => <Item key={item.id} {...item} ativo={item.id === pagina} />)}
      </div>
    </nav>
  );
}

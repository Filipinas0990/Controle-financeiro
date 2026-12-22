import { useEstado } from '../hooks/useEstado.js';
import { abrirModal } from '../lib/modais.js';
import { areasOcultas, areaVisivel, ITENS_MENU } from '../lib/areas.js';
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

// Visão geral e mais três: as preferidas abaixo que a conta deixou ligadas (Ajustes → Menu).
const PREFERIDAS = ['transacoes', 'projecoes', 'relatorios', 'tarefas', 'agenda', 'treinos', 'estudos', 'metas', 'limites', 'assistente'];
const item = id => ITENS_MENU.find(i => i.id === id);

function Item({ id, rotulo, icone, ativo }) {
  return (
    <a
      href={`#/${id}`}
      aria-current={ativo ? 'page' : undefined}
      className={cx(
        'flex h-full min-w-0 flex-col items-center justify-center gap-1 text-2xs no-underline transition-colors duration-150',
        ativo ? 'font-bold text-marca-800' : 'font-semibold text-texto-2',
      )}
    >
      <span className={cx(
        'grid h-7 w-12 place-items-center rounded-full transition-colors duration-150 [&_svg]:size-5',
        ativo && 'bg-marca-100 text-marca-700',
      )}>
        <Icone nome={icone || id} />
      </span>
      <span className="max-w-full truncate">{rotulo}</span>
    </a>
  );
}

export function BarraInferior({ pagina }) {
  const estado = useEstado();
  const ocultas = areasOcultas(estado);
  const [primeira, ...resto] = [item('visao-geral'), ...PREFERIDAS.filter(id => areaVisivel(id, ocultas)).slice(0, 3).map(item)];
  // O botão de nova transação fica no meio, se Transações estiver ligada.
  const comBotao = areaVisivel('transacoes', ocultas);
  const antes = [primeira, ...resto.slice(0, 1)];
  const depois = resto.slice(1);
  const colunas = antes.length + depois.length + (comBotao ? 1 : 0);
  return (
    <nav
      className={cx(
        'fixed inset-x-0 bottom-0 z-70 border-t border-borda bg-white/95 backdrop-blur-[8px] lg:hidden print:hidden',
        'pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]',
      )}
      aria-label="Navegação rápida"
    >
      <div className="mx-auto grid h-16 max-w-lg items-center px-1" style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}>
        {antes.map(i => <Item key={i.id} {...i} ativo={i.id === pagina} />)}
        {comBotao && <button
          type="button"
          className="mx-auto grid size-12 place-items-center rounded-full bg-marca-700 text-white shadow-[0_6px_16px_rgb(0_59_156/0.35)] cursor-pointer transition-[background-color,transform] duration-150 active:scale-95 hover:bg-marca-800"
          onClick={() => abrirModal('transacao')}
          aria-label="Nova transação"
          title="Nova transação"
        >
          <Icone nome="mais" className="size-6 stroke-[2.2]" />
        </button>}
        {depois.map(i => <Item key={i.id} {...i} ativo={i.id === pagina} />)}
      </div>
    </nav>
  );
}

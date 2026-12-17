import { useEstado } from '../hooks/useEstado.js';
import { abrirModal } from '../lib/modais.js';
import { cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Logo, logo } from '../componentes/Logo.jsx';
import { Avatar, nomeDoUsuario } from './Avatar.jsx';

const ITENS = [
  { id: 'visao-geral', rotulo: 'Visão geral' },
  { id: 'transacoes',  rotulo: 'Transações' },
  { id: 'limites',     rotulo: 'Limites', novo: true },
  { id: 'projecoes',   rotulo: 'Projeções' },
  { id: 'relatorios',  rotulo: 'Relatórios' },
];

const ESPACOS = {
  pessoal: { rotulo: 'Pessoal', icone: 'usuario', descricao: 'Salário, casa e gastos do dia a dia', conta: 'Conta pessoal' },
  empresa: { rotulo: 'Empresa', icone: 'predio',  descricao: 'Caixa, clientes e despesas do negócio', conta: 'Conta de empresa' },
};

const secao = 'mx-1.5 mb-2.5 text-3xs font-bold uppercase tracking-widest text-texto-2';

export const itemMenu = (ativo = false) => cx(
  'flex h-11.5 w-full items-center gap-3 rounded-icone px-3.5 text-left text-md no-underline cursor-pointer transition-colors duration-150 [&_svg]:size-5',
  ativo ? 'bg-verde-100 font-bold text-verde-800' : 'bg-transparent font-medium text-texto-2 hover:bg-superficie-2 hover:text-texto',
);

/** Menu lateral: espaço da conta (pessoal/empresa), páginas, promo e perfil. No celular, gaveta. */
export function Lateral({ pagina, aberta, popover, aoAlternarPopover, aoFecharPopover }) {
  const estado = useEstado();
  const espaco = ESPACOS[estado.contexto] ?? ESPACOS.pessoal;

  return (
    <aside
      className={cx(
        // h-dvh: altura da tela visível no celular (h-screen passa da barra do navegador).
        // Margens do entalhe e da barra de início do iPhone vêm de env().
        'fixed top-0 left-0 z-90 flex h-dvh w-70 max-w-[85vw] flex-col overflow-y-auto overscroll-contain border-r border-borda bg-superficie',
        'pt-7 pr-4.5 pb-[max(18px,env(safe-area-inset-bottom))] pl-[calc(18px+env(safe-area-inset-left))]',
        // Fechada, a gaveta fica invisible depois de deslizar: sai do Tab e do leitor de tela.
        'shadow-alta transition-[translate,visibility] duration-250 ease-out',
        'lg:visible lg:sticky lg:z-auto lg:w-auto lg:max-w-none lg:translate-x-0 lg:shadow-none lg:transition-none',
        aberta ? 'visible translate-x-0' : 'invisible -translate-x-full',
      )}
      aria-label="Menu principal"
    >
      <a className={cx(logo(), 'mx-1.5 mb-9')} href="#/visao-geral" aria-label="Controle Financeiro — visão geral"><Logo /></a>

      {/* Só mostra: o espaço vem do tipo da conta e não se troca aqui. */}
      <p className={secao}>Seu espaço financeiro</p>
      <div className="mb-7.5 flex items-center gap-3 rounded-xl border border-borda bg-superficie-2 p-2.5">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-icone bg-verde-700 text-white [&_svg]:size-4.5">
          <Icone nome={espaco.icone} />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <strong className="text-md leading-tight text-texto">{espaco.rotulo}</strong>
          <small className="text-xs leading-[1.35] text-texto-2">{espaco.descricao}</small>
        </span>
      </div>

      <p className={secao}>Principal</p>
      <nav className="flex flex-col gap-1" aria-label="Páginas">
        {ITENS.map(item => {
          const ativo = item.id === pagina;
          return (
            <a key={item.id} className={itemMenu(ativo)} href={`#/${item.id}`} aria-current={ativo ? 'page' : undefined}>
              <span><Icone nome={item.id} /></span>{item.rotulo}
              {item.novo && (
                <span className={cx(
                  'ml-auto rounded-sm border border-verde-600/20 px-1.75 py-0.75 text-3xs font-bold uppercase tracking-wider text-verde-700',
                  ativo ? 'bg-white' : 'bg-verde-100',
                )}>
                  Novo
                </span>
              )}
            </a>
          );
        })}
      </nav>

      <div className="mt-8.5 flex flex-col gap-1.5 rounded-2xl border border-verde-600/16 bg-verde-50 p-4.5">
        <span className="inline-flex text-verde-700 [&_svg]:size-5.5"><Icone nome="brilho" /></span>
        <strong className="mt-1.5 text-md">Um futuro mais tranquilo</strong>
        <p className="text-sm leading-[1.55] text-texto-2">Pequenos passos hoje.<br />Mais possibilidades amanhã.</p>
        <a className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-verde-700 no-underline hover:underline [&_svg]:size-3.75" href="#/projecoes">
          Explore suas projeções<span><Icone nome="seta-saida" /></span>
        </a>
      </div>

      <div className="mt-auto flex flex-col gap-2 pt-6">
        <button className={itemMenu()} onClick={() => { aoFecharPopover(); abrirModal('ajuda'); }}>
          <span><Icone nome="ajuda" /></span>Ajuda e orientações
        </button>
        <button
          className="flex w-full items-center gap-3 border-t border-borda bg-transparent px-2 pt-4 pb-1 text-left cursor-pointer"
          data-popover aria-haspopup="menu" aria-expanded={popover === 'usuario'} onClick={() => aoAlternarPopover('usuario')}
        >
          <Avatar />
          <span className="flex min-w-0 flex-1 flex-col">
            <strong className="truncate text-md">{estado.demo ? 'Meu espaço' : nomeDoUsuario(estado.usuario)}</strong>
            <small className="text-xs text-texto-2">{estado.demo ? 'Modo demonstração' : espaco.conta}</small>
          </span>
          <span className="[&_svg]:size-4.25 [&_svg]:text-texto-2"><Icone nome="chev-baixo" /></span>
        </button>
      </div>
    </aside>
  );
}

import { useEstado } from '../hooks/useEstado.js';
import { mudarContexto } from '../lib/acoes.js';
import { abrirModal } from '../lib/modais.js';
import { cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Logo, logo } from '../componentes/Logo.jsx';
import { Avatar, nomeDoUsuario } from './Avatar.jsx';

const ITENS = [
  { id: 'visao-geral', rotulo: 'Visão geral' },
  { id: 'transacoes',  rotulo: 'Transações' },
  { id: 'projecoes',   rotulo: 'Projeções', novo: true },
  { id: 'relatorios',  rotulo: 'Relatórios' },
];

const ESPACOS = [
  { id: 'pessoal', rotulo: 'Pessoal', icone: 'usuario' },
  { id: 'empresa', rotulo: 'Empresa', icone: 'predio' },
];

const secao = 'mx-1.5 mb-2.5 text-3xs font-bold uppercase tracking-widest text-texto-2';

export const itemMenu = (ativo = false) => cx(
  'flex h-11.5 w-full items-center gap-3 rounded-icone px-3.5 text-left text-md no-underline cursor-pointer transition-colors duration-150 [&_svg]:size-5',
  ativo ? 'bg-verde-100 font-bold text-verde-800' : 'bg-transparent font-medium text-texto-2 hover:bg-superficie-2 hover:text-texto',
);

/** Menu lateral: espaço (pessoal/empresa), páginas, promo e perfil. No celular, gaveta. */
export function Lateral({ pagina, aberta, popover, aoAlternarPopover, aoFecharPopover, aoFecharMenu }) {
  const estado = useEstado();
  const empresa = estado.contexto === 'empresa';

  return (
    <aside
      className={cx(
        'fixed top-0 left-0 z-90 flex h-screen w-70 flex-col overflow-y-auto border-r border-borda bg-superficie px-4.5 pt-7 pb-4.5',
        'shadow-alta transition-transform duration-250 ease-out',
        'lg:sticky lg:z-auto lg:w-auto lg:translate-x-0 lg:shadow-none lg:transition-none',
        aberta ? 'translate-x-0' : '-translate-x-full',
      )}
      aria-label="Menu principal"
    >
      <a className={cx(logo(), 'mx-1.5 mb-9')} href="#/visao-geral" aria-label="Controle Financeiro — visão geral"><Logo /></a>

      <p className={secao}>Seu espaço financeiro</p>
      <div className="mb-7.5 grid grid-cols-2 gap-1 rounded-xl border border-borda bg-superficie-2 p-1" role="group" aria-label="Espaço financeiro">
        {ESPACOS.map(e => {
          const ativo = estado.contexto === e.id;
          return (
            <button
              key={e.id}
              className={cx(
                'inline-flex h-9.5 items-center justify-center gap-1.75 rounded-chip text-sm font-semibold cursor-pointer transition-colors duration-150 [&_svg]:size-4.25',
                ativo ? 'bg-superficie text-verde-700 shadow-aba' : 'bg-transparent text-texto-2 hover:text-texto',
              )}
              aria-pressed={ativo}
              onClick={() => { mudarContexto(e.id); aoFecharMenu(); }}
            >
              <span><Icone nome={e.icone} /></span>{e.rotulo}
            </button>
          );
        })}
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
            <small className="text-xs text-texto-2">{estado.demo ? 'Modo demonstração' : (empresa ? 'Espaço da empresa' : 'Espaço pessoal')}</small>
          </span>
          <span className="[&_svg]:size-4.25 [&_svg]:text-texto-2"><Icone nome="chev-baixo" /></span>
        </button>
      </div>
    </aside>
  );
}

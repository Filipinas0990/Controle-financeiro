import { useEstado } from '../hooks/useEstado.js';
import { abrirModal } from '../lib/modais.js';
import { cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Logo, logo } from '../componentes/Logo.jsx';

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

export const itemMenu = (ativo = false, recolhida = false) => cx(
  'group relative flex h-10 w-full items-center gap-3 rounded-full px-3.5 text-left text-sm no-underline cursor-pointer transition-colors duration-150 [&_svg]:size-4.5 [&_svg]:shrink-0',
  recolhida && 'lg:mx-auto lg:size-10 lg:justify-center lg:px-0',
  ativo
    ? 'bg-verde-100 font-semibold text-verde-900 [&_svg]:text-verde-600'
    : 'bg-transparent font-medium text-texto-2 hover:bg-superficie-2 hover:text-texto [&_svg]:text-texto-3 hover:[&_svg]:text-texto-2',
);

/**
 * Menu lateral: navegação e espaço da conta. No celular, gaveta.
 * A conta (nome, ajuda, sair) fica só no avatar do topo.
 */
export function Lateral({
  pagina,
  aberta,
  recolhida = false,
  aoFecharPopover,
  aoAlternarRecolher,
  aoFecharMenu,
}) {
  const estado = useEstado();
  const espaco = ESPACOS[estado.contexto] ?? ESPACOS.pessoal;

  return (
    <aside
      className={cx(
        // h-dvh: altura da tela visível no celular (h-screen passa da barra do navegador).
        'fixed top-0 left-0 z-90 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-borda bg-superficie',
        'pl-[env(safe-area-inset-left)] shadow-alta transition-[translate,visibility] duration-250 ease-out',
        'lg:visible lg:sticky lg:z-40 lg:w-auto lg:max-w-none lg:translate-x-0 lg:pl-0 lg:shadow-none lg:transition-none',
        aberta ? 'visible translate-x-0' : 'invisible -translate-x-full',
      )}
      aria-label="Menu principal"
    >
      {/* Topo da sidebar: marca + botão recolher (desktop) / fechar (celular) */}
      <div
        className={cx(
          'flex shrink-0 items-center justify-between gap-2 border-b border-borda/70 px-4 pt-4 pb-3.5',
          recolhida && 'lg:flex-col lg:gap-2.5 lg:px-2 lg:py-3.5',
        )}
      >
        <a
          className={cx(logo(), 'min-w-0 gap-2.5', recolhida && 'lg:justify-center')}
          href="#/visao-geral"
          aria-label="Controle Financeiro — visão geral"
        >
          <Logo compacto classeTexto={recolhida ? 'lg:hidden' : ''} />
        </a>

        <button
          type="button"
          onClick={aoAlternarRecolher}
          title={recolhida ? 'Expandir menu' : 'Recolher menu'}
          aria-label={recolhida ? 'Expandir menu' : 'Recolher menu'}
          className="hidden size-8 shrink-0 place-items-center rounded-lg text-texto-3 transition-colors duration-150 hover:bg-superficie-2 hover:text-texto cursor-pointer lg:inline-grid [&_svg]:size-4.5"
        >
          <Icone nome={recolhida ? 'expandir' : 'recolher'} />
        </button>

        <button
          type="button"
          onClick={aoFecharMenu}
          aria-label="Fechar menu"
          className="inline-grid size-8 shrink-0 place-items-center rounded-lg text-texto-3 transition-colors duration-150 hover:bg-superficie-2 hover:text-texto cursor-pointer lg:hidden [&_svg]:size-4.5"
        >
          <Icone nome="fechar" />
        </button>
      </div>

      {/* Área rolável de navegação */}
      <div className={cx('flex-1 overflow-y-auto overscroll-contain py-3.5', recolhida ? 'px-3 lg:px-2' : 'px-3')}>
        <nav className="flex flex-col gap-1" aria-label="Páginas">
          {ITENS.map((item) => {
            const ativo = item.id === pagina;
            return (
              <a
                key={item.id}
                className={itemMenu(ativo, recolhida)}
                href={`#/${item.id}`}
                aria-current={ativo ? 'page' : undefined}
                title={recolhida ? item.rotulo : undefined}
              >
                <span className="inline-flex"><Icone nome={item.id} /></span>
                <span className={cx('truncate', recolhida && 'lg:hidden')}>{item.rotulo}</span>
                {item.novo && (
                  <>
                    <span
                      className={cx(
                        'ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-verde-700',
                        ativo ? 'bg-white shadow-[0_1px_2px_rgb(0_0_0/0.06)]' : 'bg-verde-100',
                        recolhida && 'lg:hidden',
                      )}
                    >
                      Novo
                    </span>
                    {recolhida && (
                      <span
                        className="hidden lg:block absolute top-2 right-2 size-1.75 rounded-full bg-verde-600 ring-2 ring-superficie"
                        aria-hidden="true"
                      />
                    )}
                  </>
                )}
              </a>
            );
          })}
        </nav>

        <div className={cx('my-3 border-t border-borda/75', recolhida ? 'mx-2 lg:mx-1.5' : 'mx-2')} />

        <div
          className={cx(
            'flex h-10 items-center gap-3 rounded-full px-3.5 text-sm text-texto-2',
            recolhida && 'lg:mx-auto lg:size-10 lg:justify-center lg:px-0',
          )}
          title={`Espaço ${espaco.rotulo} — ${espaco.descricao}`}
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-verde-50 text-verde-700 [&_svg]:size-3.5">
            <Icone nome={espaco.icone} />
          </span>
          <span className={cx('truncate font-medium', recolhida && 'lg:hidden')}>
            Espaço {espaco.rotulo}
          </span>
        </div>
      </div>

      {/* Rodapé da sidebar: atalho rápido */}
      <div className={cx('mt-auto shrink-0 px-3 pt-2 pb-[max(14px,env(safe-area-inset-bottom))]', recolhida && 'lg:px-2')}>
        <button
          type="button"
          onClick={() => { aoFecharPopover(); aoFecharMenu?.(); abrirModal('transacao'); }}
          title={recolhida ? 'Nova transação' : undefined}
          aria-label="Nova transação"
          className={cx(
            'flex h-9.5 w-full items-center justify-center gap-1.5 rounded-xl border border-verde-600/25 bg-verde-50 px-3 text-xs font-bold text-verde-700 cursor-pointer transition-colors duration-150 hover:border-verde-600/40 hover:bg-verde-100 [&_svg]:size-3.75 [&_svg]:stroke-[2.3]',
            recolhida && 'lg:mx-auto lg:size-10 lg:px-0',
          )}
        >
          <Icone nome="mais" />
          <span className={cx(recolhida && 'lg:hidden')}>Nova transação</span>
        </button>

        <p className={cx('mt-2 text-center text-[11px] font-medium text-texto-3', recolhida && 'lg:hidden')}>
          {estado.demo ? 'Modo demonstração' : espaco.conta}
        </p>
      </div>
    </aside>
  );
}

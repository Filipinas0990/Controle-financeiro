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
  'group relative flex h-9.5 w-full items-center gap-3 rounded-full px-3.5 text-left text-sm no-underline cursor-pointer transition-colors duration-150 [&_svg]:size-4.5 [&_svg]:shrink-0',
  recolhida && 'lg:mx-auto lg:size-10 lg:justify-center lg:px-0',
  ativo
    ? 'bg-[#ddf7e8] font-semibold text-verde-900 [&_svg]:text-verde-600'
    : 'bg-transparent font-medium text-texto-2 hover:bg-superficie-2 hover:text-texto [&_svg]:text-texto-2 hover:[&_svg]:text-texto',
);

/**
 * Menu lateral: cartão flutuante no desktop, gaveta no celular.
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
        // No celular é gaveta em tela cheia; no desktop vira um cartão flutuante preso à janela (sticky top-3).
        'fixed top-0 left-0 z-90 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-borda bg-superficie',
        'pl-[env(safe-area-inset-left)] shadow-alta transition-[translate,visibility] duration-250 ease-out',
        'lg:visible lg:sticky lg:top-3 lg:z-40 lg:my-3 lg:ml-3 lg:h-[calc(100dvh-24px)] lg:w-auto lg:max-w-none lg:translate-x-0',
        'lg:rounded-2xl lg:border lg:border-borda/80 lg:pl-0 lg:shadow-card lg:transition-none',
        aberta ? 'visible translate-x-0' : 'invisible -translate-x-full',
      )}
      aria-label="Menu principal"
    >
      {/* Topo da sidebar: marca + botão circular de recolher (desktop) / fechar (celular) */}
      <div
        className={cx(
          'flex shrink-0 items-center justify-between gap-2 px-4 pt-4.5 pb-2.5',
          recolhida && 'lg:flex-col lg:gap-2.5 lg:px-2 lg:pt-4 lg:pb-2',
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
          className="hidden size-7.5 shrink-0 place-items-center rounded-full border border-borda/90 bg-superficie text-texto-2 transition-colors duration-150 hover:bg-superficie-2 hover:text-texto cursor-pointer lg:inline-grid [&_svg]:size-4"
        >
          <Icone nome={recolhida ? 'expandir' : 'recolher'} />
        </button>

        <button
          type="button"
          onClick={aoFecharMenu}
          aria-label="Fechar menu"
          className="inline-grid size-8 shrink-0 place-items-center rounded-full border border-borda/80 text-texto-2 transition-colors duration-150 hover:bg-superficie-2 hover:text-texto cursor-pointer lg:hidden [&_svg]:size-4"
        >
          <Icone nome="fechar" />
        </button>
      </div>

      {/* Área rolável de navegação */}
      <div className={cx('min-h-0 flex-1 overflow-y-auto overscroll-contain py-2', recolhida ? 'px-3 lg:px-2' : 'px-3')}>
        <nav className="flex flex-col gap-0.5" aria-label="Páginas">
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
      </div>

      {/* Rodapé fixo da sidebar: selo do espaço + botão principal */}
      <div
        className={cx(
          'mt-auto shrink-0 border-t border-borda/60 px-3 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]',
          recolhida && 'lg:px-2 lg:pb-3',
        )}
      >
        {/* Selo suave do espaço (Pessoal / Empresa) */}
        <div
          className={cx(
            'flex h-8.5 w-full items-center justify-center gap-1.5 rounded-lg bg-[#ddf7e8] px-3 text-xs font-semibold text-verde-800',
            recolhida && 'lg:mx-auto lg:size-9 lg:px-0',
          )}
          title={`Espaço ${espaco.rotulo} — ${espaco.descricao}`}
        >
          <span className="inline-flex text-verde-600 [&_svg]:size-3.75"><Icone nome={espaco.icone} /></span>
          <span className={cx('truncate', recolhida && 'lg:hidden')}>Espaço {espaco.rotulo}</span>
        </div>

        <p className={cx('mt-1.5 text-center text-[11px] text-texto-2', recolhida && 'lg:hidden')}>
          {estado.demo ? 'Modo demonstração' : espaco.conta}
        </p>

        {/* Botão de ação principal no rodapé */}
        <button
          type="button"
          onClick={() => { aoFecharPopover(); aoFecharMenu?.(); abrirModal('transacao'); }}
          title={recolhida ? 'Nova transação' : undefined}
          aria-label="Nova transação"
          className={cx(
            'mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-verde-600 px-3 text-sm font-bold text-white shadow-xs cursor-pointer transition-colors duration-150 hover:bg-verde-700 active:translate-y-px [&_svg]:size-4 [&_svg]:stroke-[2.3]',
            recolhida && 'lg:mx-auto lg:size-10 lg:px-0',
          )}
        >
          <Icone nome="mais" />
          <span className={cx(recolhida && 'lg:hidden')}>Nova transação</span>
        </button>
      </div>
    </aside>
  );
}

import { useEstado } from '../hooks/useEstado.js';
import { abrirModal } from '../lib/modais.js';
import { sair, sairDemo } from '../lib/sessao.js';
import { cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Logo, logo } from '../componentes/Logo.jsx';
import { Avatar, nomeDoUsuario } from './Avatar.jsx';

const ITENS = [
  { id: 'visao-geral', rotulo: 'Visão geral' },
  { id: 'transacoes',  rotulo: 'Transações' },
  { id: 'assistente',  rotulo: 'Assistente IA', icone: 'brilho' },
  { id: 'agenda',      rotulo: 'Agenda', icone: 'calendario' },
  { id: 'tarefas',     rotulo: 'Tarefas', icone: 'tarefas' },
  { id: 'limites',     rotulo: 'Limites' },
  { id: 'projecoes',   rotulo: 'Projeções' },
  { id: 'relatorios',  rotulo: 'Relatórios' },
];

const ESPACOS = {
  pessoal: { rotulo: 'Pessoal', icone: 'usuario', descricao: 'Salário, casa e gastos do dia a dia', conta: 'Conta pessoal' },
  empresa: { rotulo: 'Empresa', icone: 'predio',  descricao: 'Caixa, clientes e despesas do negócio', conta: 'Conta de empresa' },
};

const itemPopover = 'flex w-full items-center gap-2.5 rounded-lg bg-transparent px-3 py-2 text-left text-sm font-semibold cursor-pointer hover:bg-superficie-2 [&_svg]:size-5';

export const itemMenu = (ativo = false, recolhida = false) => cx(
  'group relative flex h-11 w-full items-center gap-3 rounded-full px-3.5 text-left text-sm no-underline cursor-pointer transition-colors duration-150 [&_svg]:size-6 [&_svg]:shrink-0',
  recolhida && 'lg:mx-auto lg:size-11 lg:justify-center lg:px-0',
  ativo
    ? 'bg-[#dce8fc] font-semibold text-marca-900 [&_svg]:text-marca-600'
    : 'bg-transparent font-medium text-texto-2 hover:bg-superficie-2 hover:text-texto [&_svg]:text-texto-2 hover:[&_svg]:text-texto',
);

/**
 * Menu lateral: cartão flutuante no desktop, gaveta no celular.
 * A conta (nome, configurações, ajuda, sair) fica aqui, no cartão do rodapé.
 */
export function Lateral({
  pagina,
  aberta,
  recolhida = false,
  popover,
  aoAlternarPopover,
  aoFecharPopover,
  aoAlternarRecolher,
  aoFecharMenu,
}) {
  const estado = useEstado();
  const espaco = ESPACOS[estado.contexto] ?? ESPACOS.pessoal;
  const nome = estado.demo ? 'Visitante' : nomeDoUsuario(estado.usuario);
  const subtitulo = estado.demo ? 'Modo demonstração' : (estado.usuario?.email || espaco.conta);

  return (
    <aside
      className={cx(
        // No celular é gaveta em tela cheia; no desktop vira um cartão flutuante preso à janela (sticky top-3).
        'fixed top-0 left-0 z-90 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-borda bg-superficie',
        'pl-[env(safe-area-inset-left)] shadow-alta transition-[translate,visibility] duration-250 ease-out',
        'lg:visible lg:sticky lg:top-3 lg:z-40 lg:my-3 lg:ml-3 lg:h-[calc(100dvh-24px)] lg:w-auto lg:max-w-none lg:translate-x-0',
        'lg:rounded-2xl lg:border lg:border-borda/80 lg:pl-0 lg:shadow-card lg:transition-none print:hidden',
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
          aria-label="Kelmor Finanças — visão geral"
        >
          <Logo compacto classeTexto={recolhida ? 'lg:hidden' : ''} />
        </a>

        <button
          type="button"
          onClick={aoAlternarRecolher}
          title={recolhida ? 'Expandir menu' : 'Recolher menu'}
          aria-label={recolhida ? 'Expandir menu' : 'Recolher menu'}
          className="hidden size-9 shrink-0 place-items-center rounded-full border border-borda/90 bg-superficie text-texto-2 transition-colors duration-150 hover:bg-superficie-2 hover:text-texto cursor-pointer lg:inline-grid [&_svg]:size-5"
        >
          <Icone nome={recolhida ? 'expandir' : 'recolher'} />
        </button>

        <button
          type="button"
          onClick={aoFecharMenu}
          aria-label="Fechar menu"
          className="inline-grid size-9 shrink-0 place-items-center rounded-full border border-borda/80 text-texto-2 transition-colors duration-150 hover:bg-superficie-2 hover:text-texto cursor-pointer lg:hidden [&_svg]:size-5"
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
                <span className="inline-flex"><Icone nome={item.icone || item.id} /></span>
                <span className={cx('truncate', recolhida && 'lg:hidden')}>{item.rotulo}</span>
                {item.novo && (
                  <>
                    <span
                      className={cx(
                        'ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-marca-700',
                        ativo ? 'bg-white shadow-[0_1px_2px_rgb(0_0_0/0.06)]' : 'bg-marca-100',
                        recolhida && 'lg:hidden',
                      )}
                    >
                      Novo
                    </span>
                    {recolhida && (
                      <span
                        className="hidden lg:block absolute top-2 right-2 size-1.75 rounded-full bg-marca-600 ring-2 ring-superficie"
                        aria-hidden="true"
                      />
                    )}
                  </>
                )}
              </a>
            );
          })}
        </nav>

        <div className={cx('my-3 border-t border-borda/60', recolhida ? 'mx-2 lg:mx-1.5' : 'mx-2')} />

        <button
          type="button"
          className={itemMenu(false, recolhida)}
          title={recolhida ? 'Configurações' : undefined}
          onClick={() => { aoFecharPopover(); aoFecharMenu?.(); abrirModal('configuracoes'); }}
        >
          <span className="inline-flex"><Icone nome="ajustes" /></span>
          <span className={cx('truncate', recolhida && 'lg:hidden')}>Configurações</span>
        </button>
        <button
          type="button"
          className={itemMenu(false, recolhida)}
          title={recolhida ? 'Ajuda e orientações' : undefined}
          onClick={() => { aoFecharPopover(); aoFecharMenu?.(); abrirModal('ajuda'); }}
        >
          <span className="inline-flex"><Icone nome="ajuda" /></span>
          <span className={cx('truncate', recolhida && 'lg:hidden')}>Ajuda e orientações</span>
        </button>
      </div>

      {/* Rodapé fixo da sidebar: pílula do perfil + selo do espaço + botão principal */}
      <div
        className={cx(
          'mt-auto shrink-0 border-t border-borda/60 px-3 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]',
          recolhida && 'lg:px-2 lg:pb-3',
        )}
      >
        <div className="relative">
          {popover === 'usuario' && (
            <div
              role="menu"
              data-popover
              className="absolute bottom-full left-0 z-60 mb-2 w-60 animate-surgir rounded-2xl border border-borda bg-superficie p-1.5 shadow-alta"
            >
              <div className="mb-1 flex flex-col gap-0.5 border-b border-borda px-3 pt-2 pb-2.5">
                <strong className="truncate text-sm">{nome}</strong>
                <span className="truncate text-xs text-texto-2">{subtitulo}</span>
              </div>
              <button
                type="button"
                className={cx(itemPopover, '[&_svg]:text-texto-2')}
                onClick={() => { aoFecharPopover(); aoFecharMenu?.(); abrirModal('configuracoes'); }}
              >
                <Icone nome="ajustes" />Configurações
              </button>
              <button
                type="button"
                className={cx(itemPopover, '[&_svg]:text-texto-2')}
                onClick={() => { aoFecharPopover(); aoFecharMenu?.(); abrirModal('ajuda'); }}
              >
                <Icone nome="ajuda" />Ajuda e orientações
              </button>
              <button
                type="button"
                className={cx(itemPopover, 'text-vermelho-600')}
                onClick={() => { aoFecharPopover(); if (estado.demo) sairDemo(); else sair(); }}
              >
                <Icone nome="sair" />{estado.demo ? 'Entrar com minha conta' : 'Sair da conta'}
              </button>
            </div>
          )}

          <button
            type="button"
            className={cx(
              'flex w-full items-center gap-2.5 rounded-full bg-[#f1f3f7] p-1.5 pr-3.5 text-left cursor-pointer transition-colors duration-150 hover:bg-[#e6e9f0]',
              recolhida && 'lg:mx-auto lg:size-11 lg:justify-center lg:p-0',
            )}
            data-popover
            aria-haspopup="menu"
            aria-expanded={popover === 'usuario'}
            aria-label="Menu da conta"
            title={recolhida ? `${nome} · ${subtitulo}` : undefined}
            onClick={() => aoAlternarPopover('usuario')}
          >
            <Avatar tamanho="sm" destaque />
            <span className={cx('flex min-w-0 flex-1 flex-col', recolhida && 'lg:hidden')}>
              <strong className="truncate text-sm font-bold leading-tight text-texto">{nome}</strong>
              <small className="mt-0.5 truncate text-[11px] leading-tight text-texto-2">{subtitulo}</small>
            </span>
          </button>
        </div>

        {/* Selo suave do espaço (Pessoal / Empresa) */}
        <div
          className={cx(
            'mt-2.5 flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#dce8fc] px-3 text-xs font-semibold text-marca-800',
            recolhida && 'lg:mx-auto lg:size-10 lg:px-0',
          )}
          title={`Espaço ${espaco.rotulo} — ${espaco.descricao}`}
        >
          <span className="inline-flex text-marca-600 [&_svg]:size-5"><Icone nome={espaco.icone} /></span>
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
            'mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-marca-600 px-3 text-sm font-bold text-white shadow-xs cursor-pointer transition-colors duration-150 hover:bg-marca-700 active:translate-y-px [&_svg]:size-5 [&_svg]:stroke-[2.3]',
            recolhida && 'lg:mx-auto lg:size-10.5 lg:px-0',
          )}
        >
          <Icone nome="mais" />
          <span className={cx(recolhida && 'lg:hidden')}>Nova transação</span>
        </button>
      </div>
    </aside>
  );
}

import { useEstado } from '../hooks/useEstado.js';
import { abrirModal } from '../lib/modais.js';
import { sair, sairDemo } from '../lib/sessao.js';
import { itensVisiveis } from '../lib/areas.js';
import { alternarTema, temaAtual } from '../lib/tema.js';
import { useLoja } from '../hooks/useLoja.js';
import { cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Logo, logo } from '../componentes/Logo.jsx';
import { Avatar, nomeDoUsuario } from './Avatar.jsx';


const CONTA = { pessoal: 'Conta pessoal', empresa: 'Conta de empresa' };

const itemPopover = 'flex w-full items-center gap-2.5 rounded-lg bg-transparent px-3 py-2 text-left text-sm font-semibold cursor-pointer hover:bg-superficie-2 [&_svg]:size-5';

/** Item de 40px, raio 12. A cor da área fica no ícone; o ativo usa a cor de seleção. */
export const itemMenu = (ativo = false, recolhida = false) => cx(
  'group flex h-10 w-full shrink-0 items-center gap-2.5 rounded-xl px-2.5 text-left text-sm no-underline cursor-pointer transition-colors duration-120 [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:stroke-[1.6]',
  recolhida && 'lg:mx-auto lg:size-10 lg:justify-center lg:px-0',
  ativo ? 'bg-marca-100 font-semibold text-marca-900' : 'bg-transparent font-medium text-texto-2 hover:bg-superficie-2 hover:text-texto',
);

// Classes por extenso: o Tailwind só gera as que aparecem escritas no código.
const COR_AREA = {
  trabalho: 'text-area-trabalho', estudos: 'text-area-estudos', treinos: 'text-area-treinos',
  compras: 'text-area-compras', financas: 'text-area-financas',
};

/**
 * Menu lateral: coluna fixa na altura da tela no desktop, gaveta no celular.
 * A conta (nome, ajustes, ajuda, sair) fica aqui, no cartão do rodapé.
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
  const nome = estado.demo ? 'Visitante' : nomeDoUsuario(estado.usuario);
  const arroba = estado.usuario?.username ? `@${estado.usuario.username}` : '';
  const subtitulo = estado.demo ? 'Modo demonstração' : (arroba || estado.usuario?.email || CONTA[estado.contexto]);
  const itens = itensVisiveis();   // só as áreas que a conta deixou ligadas (Ajustes → Menu)
  const tema = useLoja(temaAtual);

  return (
    <aside
      className={cx(
        // No celular é gaveta em tela cheia; no desktop é uma coluna presa à janela (sticky).
        'fixed top-0 left-0 z-90 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-borda bg-fundo-2',
        'pl-[env(safe-area-inset-left)] shadow-alta transition-[translate,visibility] duration-250 ease-out',
        'lg:visible lg:sticky lg:z-40 lg:w-auto lg:max-w-none lg:translate-x-0',
        'lg:pl-0 lg:shadow-none lg:transition-none print:hidden',
        aberta ? 'visible translate-x-0' : 'invisible -translate-x-full',
      )}
      aria-label="Menu principal"
    >
      {/* Topo da sidebar: marca + botão de fechar (celular) */}
      <div
        className={cx(
          'flex shrink-0 items-center justify-between gap-2 px-4 pt-5 pb-3',
          recolhida && 'lg:px-2',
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
          onClick={aoFecharMenu}
          aria-label="Fechar menu"
          className="inline-grid size-9 shrink-0 place-items-center rounded-full border border-borda/80 text-texto-2 transition-colors duration-150 hover:bg-superficie-2 hover:text-texto cursor-pointer lg:hidden [&_svg]:size-5"
        >
          <Icone nome="fechar" />
        </button>
      </div>

      {/* Área rolável de navegação: um traço separa os grupos */}
      <nav className={cx('min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-1 [scrollbar-width:thin]', recolhida && 'lg:px-2')} aria-label="Páginas">
        {itens.map((item, i) => {
          const ativo = item.id === pagina;
          return (
            <div key={item.id} className={cx(i > 0 && itens[i - 1].grupo !== item.grupo && 'mt-3 border-t border-borda/60 pt-3', i > 0 && 'mt-0.5')}>
              <a className={itemMenu(ativo, recolhida)} href={`#/${item.id}`} aria-current={ativo ? 'page' : undefined} title={recolhida ? item.rotulo : undefined}>
                <span className={cx('inline-flex', !ativo && COR_AREA[item.cor])}><Icone nome={item.icone || item.id} /></span>
                <span className={cx('truncate', recolhida && 'lg:hidden')}>{item.rotulo}</span>
              </a>
            </div>
          );
        })}
      </nav>

      {/* Rodapé fixo: conta e recolher */}
      <div
        className={cx(
          'mt-auto flex shrink-0 flex-col gap-1 border-t border-borda/60 px-3 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]',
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
              <a
                href="#/ajustes"
                className={cx(itemPopover, 'text-texto no-underline [&_svg]:text-texto-2')}
                onClick={() => { aoFecharPopover(); aoFecharMenu?.(); }}
              >
                <Icone nome="ajustes" />Ajustes
              </a>
              <button type="button" className={cx(itemPopover, '[&_svg]:text-texto-2')} onClick={alternarTema}>
                <Icone nome={tema === 'app-claro' ? 'lua' : 'sol'} />{tema === 'app-claro' ? 'Tema escuro' : 'Tema claro'}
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
              'flex w-full items-center gap-2.5 rounded-xl bg-transparent p-1.5 pr-2.5 text-left cursor-pointer transition-colors duration-120 hover:bg-superficie-2',
              recolhida && 'lg:mx-auto lg:size-11 lg:justify-center lg:p-0',
            )}
            data-popover
            aria-haspopup="menu"
            aria-expanded={popover === 'usuario'}
            aria-label="Menu da conta"
            title={recolhida ? `${nome} · ${subtitulo}` : undefined}
            onClick={() => aoAlternarPopover('usuario')}
          >
            <Avatar tamanho="sm" />
            <span className={cx('flex min-w-0 flex-1 flex-col', recolhida && 'lg:hidden')}>
              <strong className="truncate text-sm font-semibold leading-tight text-texto">{nome}</strong>
              <small className="mt-0.5 truncate text-[11px] leading-tight text-texto-2">{subtitulo}</small>
            </span>
          </button>
        </div>

        <button type="button" onClick={aoAlternarRecolher} aria-label={recolhida ? 'Expandir menu' : 'Recolher menu'}
                title={recolhida ? 'Expandir menu' : undefined} className={cx(itemMenu(false, recolhida), 'max-lg:hidden')}>
          <Icone nome={recolhida ? 'expandir' : 'recolher'} />
          {!recolhida && <span>Recolher</span>}
        </button>
      </div>
    </aside>
  );
}

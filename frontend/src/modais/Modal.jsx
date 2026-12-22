import { useEffect, useId, useRef } from 'react';
import { useEntrada } from '../hooks/useEntrada.js';
import { fecharModal } from '../lib/modais.js';
import { cx, iconeBtn } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';

// Primeiro campo que recebe o foco ao abrir (data-foco força um elemento).
const FOCAVEL = '[data-foco], input:not([type="radio"]):not([type="checkbox"]):not([hidden]), select, textarea, button[type="submit"]';

const LARGURA = {
  padrao:   'max-w-120',
  larga:    'max-w-150',
  estreita: 'max-w-100',
  gaveta:   'max-w-117',
};

const CORPO = {
  padrao: 'flex flex-col gap-4 py-2',
  lista:  'flex flex-col gap-0 pt-2 pb-5',
  ajuda:  'grid grid-cols-1 gap-x-6 gap-y-5 pt-2 pb-6 sm:grid-cols-2',
};

const tituloClasse = 'text-xl font-extrabold tracking-tight';

/** Caixa cinza de informação dentro das janelas. */
export const modalInfo = 'flex flex-col gap-1 rounded-xl bg-superficie-2 px-3.5 py-3 text-sm leading-normal text-texto-2 [&_b]:text-texto [&_strong]:text-texto';

/** Recado centralizado ("Carregando…", "Nada encontrado"). */
export const modalRecado = 'p-6 text-center text-md text-texto-2';

/**
 * Casca de janela: fundo escuro, título, botão de fechar e rodapé.
 * Com `aoEnviar`, corpo e rodapé viram um <form> (Enter envia).
 * Com `semTopo`, o título vai para dentro do corpo (janela de confirmação).
 * Com `lateral`, no desktop vira uma gaveta na altura toda, presa à direita;
 * o corpo rola e o rodapé fica embaixo. No celular continua subindo de baixo.
 * corpo: 'padrao' | 'lista' | 'ajuda'
 */
export function Modal({
  id,
  titulo,
  subtitulo,
  descricao,
  tamanho = 'padrao',
  papel = 'dialog',
  semTopo = false,
  lateral = false,
  corpo = 'padrao',
  rodape,
  rodapeCentral = false,
  aoEnviar,
  children,
}) {
  const caixa = useRef(null);
  const entrou = useEntrada();
  const tituloId = useId();
  const descricaoId = useId();
  const fechar = () => fecharModal(id);

  useEffect(() => {
    const el = caixa.current;
    if (el && !el.contains(document.activeElement)) el.querySelector(FOCAVEL)?.focus();
  }, []);

  const miolo = (
    <div className={cx(lateral ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-7' : 'px-5 sm:px-6', CORPO[corpo])}>
      {semTopo && <h3 id={tituloId} className={cx(tituloClasse, 'mt-4')}>{titulo}</h3>}
      {semTopo && descricao && <p id={descricaoId} className="-mt-2 text-md leading-normal text-texto-2">{descricao}</p>}
      {children}
    </div>
  );
  // No celular o rodapé gruda embaixo da janela (o botão de salvar não some ao
  // rolar um formulário comprido) e os botões dividem a largura.
  const pe = rodape && (
    <footer
      className={cx(
        lateral
          ? 'flex shrink-0 justify-end gap-2.5 border-t border-borda/70 px-5 pt-4 pb-5 max-sm:[&>*]:flex-1 sm:px-7'
          : 'px-5 pt-4 pb-5 max-sm:sticky max-sm:bottom-0 max-sm:bg-superficie sm:px-6',
        !lateral && (rodapeCentral
          ? 'mt-1 flex items-center justify-center gap-4 border-t border-borda/60'
          : 'flex justify-end gap-2.5 max-sm:[&>*]:flex-1'),
      )}
    >
      {rodape}
    </footer>
  );

  return (
    <div
      className={cx(
        // No celular a janela sobe de baixo; pb respeita a barra de início do iPhone.
        'fixed inset-0 z-100 grid items-end justify-items-center bg-veu/45 p-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-[3px] transition-opacity duration-180',
        lateral ? 'sm:items-stretch sm:justify-items-end sm:p-4' : 'sm:items-center sm:p-5',
        entrou ? 'opacity-100' : 'opacity-0',
      )}
      role={papel} aria-modal="true" aria-labelledby={tituloId}
      aria-describedby={semTopo && descricao ? descricaoId : undefined}
      // Clique no fundo escuro fecha.
      onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}
    >
      <div
        ref={caixa}
        className={cx(
          // dvh: altura visível de verdade no celular (100vh conta a barra do navegador).
          'max-h-[calc(100dvh-24px-env(safe-area-inset-bottom))] w-full rounded-t-3xl rounded-b-2xl bg-superficie shadow-alta',
          'transition-transform duration-200 sm:rounded-3xl',
          lateral
            ? cx('flex flex-col overflow-hidden sm:h-full sm:max-h-none', entrou ? 'translate-y-0 sm:translate-x-0' : 'translate-y-2 sm:translate-y-0 sm:translate-x-6')
            : cx('overflow-y-auto overscroll-contain sm:max-h-[calc(100dvh-40px)]', entrou ? 'translate-y-0 scale-100' : 'translate-y-2 scale-98'),
          LARGURA[tamanho],
        )}
      >
        {!semTopo && (
          <header className={cx('flex justify-between gap-3', lateral ? 'shrink-0 items-center px-5 pt-6 pb-4 sm:px-7 sm:pt-7' : 'items-start px-5 pt-5 pb-2.5 sm:px-6')}>
            <div>
              <h3 id={tituloId} className={lateral ? 'text-2xl font-extrabold tracking-tight max-sm:text-xl' : tituloClasse}>{titulo}</h3>
              {subtitulo && <p className="mt-0.5 text-xs text-texto-3">{subtitulo}</p>}
            </div>
            <button
              type="button"
              className={lateral ? 'grid size-9 shrink-0 place-items-center rounded-full bg-superficie-2 text-texto-2 cursor-pointer transition-colors hover:bg-borda hover:text-texto' : iconeBtn()}
              onClick={fechar} aria-label="Fechar"
            >
              <Icone nome="fechar" />
            </button>
          </header>
        )}
        {aoEnviar
          ? <form noValidate className={cx(lateral && 'flex min-h-0 flex-1 flex-col')} onSubmit={e => { e.preventDefault(); aoEnviar(); }}>{miolo}{pe}</form>
          : <>{miolo}{pe}</>}
      </div>
    </div>
  );
}

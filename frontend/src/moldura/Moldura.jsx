import { useEffect, useState } from 'react';
import { abrirModal, pilhaModais } from '../lib/modais.js';
import { cx } from '../estilos/classes.js';
import { NOME_APP } from '../componentes/Logo.jsx';
import { Lateral } from './Lateral.jsx';
import { Topo } from './Topo.jsx';
import { BarraInferior } from './BarraInferior.jsx';

/* ------------------------------------------------------------------ *
 *  Moldura: menu lateral, topo, barra inferior e rodapé em volta da
 *  página aberta
 *
 *  O popover aberto (avisos no topo, conta no menu lateral) fica aqui
 *  para fechar ao trocar de página e ao clicar fora.
 *
 *  Abaixo de lg (960px) o menu lateral vira gaveta e aparece a barra
 *  inferior; o conteúdo ganha folga embaixo para não ficar atrás dela.
 * ------------------------------------------------------------------ */

const TELA_LG = '(min-width: 60rem)';
const CHAVE_RECOLHIDA = 'cf_sidebar_recolhida';

function lerRecolhida() {
  try { return localStorage.getItem(CHAVE_RECOLHIDA) === '1'; } catch { return false; }
}

export function Moldura({ pagina, rotulo, children }) {
  const [menuAberto, setMenuAberto] = useState(false);   // menu lateral no celular
  const [popover, setPopover] = useState(null);          // 'avisos' | 'usuario' | null
  const [recolhida, setRecolhida] = useState(lerRecolhida);

  const alternarPopover = qual => setPopover(atual => (atual === qual ? null : qual));
  const fecharPopover = () => setPopover(null);
  const alternarRecolher = () => setRecolhida((atual) => {
    const prox = !atual;
    try { localStorage.setItem(CHAVE_RECOLHIDA, prox ? '1' : '0'); } catch {}
    return prox;
  });

  // Trocar de página fecha o menu e os popovers.
  useEffect(() => { setMenuAberto(false); setPopover(null); }, [pagina]);

  useEffect(() => { document.title = `${rotulo} · ${NOME_APP}`; }, [rotulo]);

  // Clique fora ou Esc fecham o popover. [data-popover] marca o popover e
  // os botões que o abrem (o clique neles já alterna sozinho).
  useEffect(() => {
    if (!popover) return undefined;
    const aoClicar = (e) => { if (!e.target.closest('[data-popover]')) setPopover(null); };
    const aoTeclar = (e) => { if (e.key === 'Escape') setPopover(null); };
    document.addEventListener('click', aoClicar);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('click', aoClicar);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [popover]);

  // Ctrl K (ou ⌘ K) abre a busca, se nenhuma janela estiver aberta.
  useEffect(() => {
    const aoTeclar = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      if (!pilhaModais.ler().length) abrirModal('busca');
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, []);

  // Gaveta aberta: a página de fundo não rola, Esc fecha e, se a tela
  // crescer até o menu fixo (celular deitado, janela maior), ela some.
  useEffect(() => {
    if (!menuAberto) return undefined;
    const raiz = document.documentElement;
    const telaGrande = window.matchMedia(TELA_LG);
    const fechar = () => setMenuAberto(false);
    const aoTeclar = (e) => {
      // Com uma janela aberta por cima, o Esc é dela.
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) fechar();
    };
    const aoMudarTela = (e) => { if (e.matches) fechar(); };
    raiz.classList.add('overflow-hidden');
    document.addEventListener('keydown', aoTeclar);
    telaGrande.addEventListener('change', aoMudarTela);
    return () => {
      raiz.classList.remove('overflow-hidden');
      document.removeEventListener('keydown', aoTeclar);
      telaGrande.removeEventListener('change', aoMudarTela);
    };
  }, [menuAberto]);

  return (
    <div
      className={cx(
        'grid min-h-dvh print:min-h-0 grid-cols-1 lg:transition-[grid-template-columns] lg:duration-200 lg:ease-out print:block',
        recolhida ? 'lg:grid-cols-[64px_minmax(0,1fr)]' : 'lg:grid-cols-[220px_minmax(0,1fr)]',
      )}
    >
      <Lateral
        pagina={pagina}
        aberta={menuAberto}
        recolhida={recolhida}
        popover={popover}
        aoAlternarPopover={alternarPopover}
        aoFecharPopover={fecharPopover}
        aoAlternarRecolher={alternarRecolher}
        aoFecharMenu={() => setMenuAberto(false)}
      />
      {menuAberto && <div className="fixed inset-0 z-80 bg-veu/40 lg:hidden" onClick={() => setMenuAberto(false)} />}

      {/* pb no celular: altura da barra inferior (h-16 = 64px) + barra de início do iPhone. */}
      <div className="flex min-h-dvh min-w-0 flex-col print:min-h-0 max-lg:pb-[calc(64px+env(safe-area-inset-bottom))] print:pb-0">
        <Topo
          rotulo={rotulo}
          popover={popover}
          aoAlternarPopover={alternarPopover}
          aoFecharPopover={fecharPopover}
          aoAbrirMenu={() => setMenuAberto(true)}
        />
        {/* Sem largura máxima: com o menu recolhido, o conteúdo ocupa o espaço que sobra
            (e fica alinhado com o topo), em vez de deixar uma faixa vazia à direita. */}
        <main
          className={cx(
            'flex w-full flex-1 flex-col outline-none print:p-0!',
            ['tarefas', 'metas'].includes(pagina)
              ? 'min-h-0 gap-3.5 px-3 pt-4 pb-4 sm:gap-4 sm:px-5 sm:pt-5 lg:px-7 lg:pt-5 lg:pb-4'
              : 'gap-5 px-4 pt-5 pb-8 sm:gap-6 sm:px-5 sm:pt-6 sm:pb-10 lg:px-10 lg:pt-9 lg:pb-12',
          )}
          id="conteudo"
          tabIndex={-1}
        >
          {children}
        </main>
        <footer className={cx('px-4 text-xs text-texto-3 sm:px-5 print:hidden', ['tarefas', 'metas'].includes(pagina) ? 'pb-4 lg:px-7 lg:pb-4' : 'pb-6 lg:px-10 lg:pb-7')}>Feito por Filipe Oliveira · João 16:33</footer>
      </div>

      <BarraInferior pagina={pagina} />
    </div>
  );
}

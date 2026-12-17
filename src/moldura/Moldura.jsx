import { useEffect, useState } from 'react';
import { Lateral } from './Lateral.jsx';
import { Topo } from './Topo.jsx';
import { BarraInferior } from './BarraInferior.jsx';

/* ------------------------------------------------------------------ *
 *  Moldura: menu lateral, topo, barra inferior e rodapé em volta da
 *  página aberta
 *
 *  O popover aberto fica aqui porque o botão de perfil do menu lateral
 *  e o avatar do topo abrem o mesmo menu do usuário.
 *
 *  Abaixo de lg (960px) o menu lateral vira gaveta e aparece a barra
 *  inferior; o conteúdo ganha folga embaixo para não ficar atrás dela.
 * ------------------------------------------------------------------ */

const TELA_LG = '(min-width: 60rem)';

export function Moldura({ pagina, rotulo, children }) {
  const [menuAberto, setMenuAberto] = useState(false);   // menu lateral no celular
  const [popover, setPopover] = useState(null);          // 'avisos' | 'usuario' | null

  const alternarPopover = qual => setPopover(atual => (atual === qual ? null : qual));
  const fecharPopover = () => setPopover(null);

  // Trocar de página fecha o menu e os popovers.
  useEffect(() => { setMenuAberto(false); setPopover(null); }, [pagina]);

  useEffect(() => { document.title = `${rotulo} · Controle Financeiro`; }, [rotulo]);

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
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)]">
      <Lateral
        pagina={pagina}
        aberta={menuAberto}
        popover={popover}
        aoAlternarPopover={alternarPopover}
        aoFecharPopover={fecharPopover}
      />
      {menuAberto && <div className="fixed inset-0 z-80 bg-veu/40 lg:hidden" onClick={() => setMenuAberto(false)} />}

      {/* pb no celular: altura da barra inferior (h-16 = 64px) + barra de início do iPhone. */}
      <div className="flex min-w-0 flex-col max-lg:pb-[calc(64px+env(safe-area-inset-bottom))]">
        <Topo
          rotulo={rotulo}
          popover={popover}
          aoAlternarPopover={alternarPopover}
          aoFecharPopover={fecharPopover}
          aoAbrirMenu={() => setMenuAberto(true)}
        />
        <main className="flex w-full max-w-360 flex-col gap-5 px-4 pt-5 pb-8 outline-none sm:gap-6 sm:px-5 sm:pt-6 sm:pb-10 lg:px-10 lg:pt-9 lg:pb-12" id="conteudo" tabIndex={-1}>
          {children}
        </main>
        <footer className="px-4 pb-6 text-xs text-texto-3 sm:px-5 lg:px-10 lg:pb-7">Feito por Filipe Oliveira · João 16:33</footer>
      </div>

      <BarraInferior pagina={pagina} />
    </div>
  );
}

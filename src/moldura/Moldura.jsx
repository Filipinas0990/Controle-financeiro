import { useEffect, useState } from 'react';
import { Lateral } from './Lateral.jsx';
import { Topo } from './Topo.jsx';

/* ------------------------------------------------------------------ *
 *  Moldura: menu lateral, topo e rodapé em volta da página aberta
 *
 *  O popover aberto fica aqui porque o botão de perfil do menu lateral
 *  e o avatar do topo abrem o mesmo menu do usuário.
 * ------------------------------------------------------------------ */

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

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)]">
      <Lateral
        pagina={pagina}
        aberta={menuAberto}
        popover={popover}
        aoAlternarPopover={alternarPopover}
        aoFecharPopover={fecharPopover}
        aoFecharMenu={() => setMenuAberto(false)}
      />
      {menuAberto && <div className="fixed inset-0 z-80 bg-veu/40 lg:hidden" onClick={() => setMenuAberto(false)} />}

      <div className="flex min-w-0 flex-col">
        <Topo
          rotulo={rotulo}
          popover={popover}
          aoAlternarPopover={alternarPopover}
          aoFecharPopover={fecharPopover}
          aoAbrirMenu={() => setMenuAberto(true)}
        />
        <main className="flex w-full max-w-360 flex-col gap-6 px-5 pt-6 pb-10 outline-none lg:px-10 lg:pt-9 lg:pb-12" id="conteudo" tabIndex={-1}>
          {children}
        </main>
        <footer className="px-5 pb-6 text-xs text-texto-3 lg:px-10 lg:pb-7">Feito por Filipe Oliveira · João 16:33</footer>
      </div>
    </div>
  );
}

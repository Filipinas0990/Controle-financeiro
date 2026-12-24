import { useCallback, useRef, useState } from 'react';
import { cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { OPCOES_PERIODO, periodoAtual, rotuloPeriodo, deslocarPeriodo, escolherPreset, escolherIntervalo } from './periodo.js';
import { useFecharFora } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  "‹ Dezembro 2026 ›": as setas andam um período; clicar no nome abre
 *  os atalhos (hoje, esta semana, últimos meses…) e o período livre
 * ------------------------------------------------------------------ */

const itemMenu = 'block w-full rounded-md bg-transparent px-4 py-1.5 text-center text-sm text-texto cursor-pointer hover:bg-black/5';
const campoData = 'h-9 w-full rounded-lg border border-borda-forte bg-superficie px-2 text-sm sem-hover:text-[16px] focus:border-marca-600 focus:outline-none';

export function SeletorPeriodo() {
  const p = periodoAtual();
  const [aberto, setAberto] = useState(false);
  const [livre, setLivre] = useState(false);
  const [de, setDe] = useState(p.de);
  const [ate, setAte] = useState(p.ate);
  const ref = useRef(null);
  const fechar = useCallback(() => { setAberto(false); setLivre(false); }, []);
  useFecharFora(ref, aberto, fechar);

  const alternar = () => {
    setDe(p.de);
    setAte(p.ate);
    setLivre(false);
    setAberto(a => !a);
  };

  return (
    <div ref={ref} className="relative flex items-center justify-center gap-1.5">
      <button className={cx(iconeBtn('padrao', { tamanho: 'sm' }), 'text-texto print:hidden')} onClick={() => deslocarPeriodo(-1)} aria-label="Período anterior">
        <Icone nome="chev-esq" />
      </button>
      <button
        className={cx('min-w-44 rounded-xl px-3 py-1.5 text-center text-lg font-bold cursor-pointer hover:bg-superficie-2', aberto && 'bg-superficie-2')}
        aria-haspopup="menu" aria-expanded={aberto} onClick={alternar}
      >
        {rotuloPeriodo(p)}
      </button>
      <button className={cx(iconeBtn('padrao', { tamanho: 'sm' }), 'text-texto print:hidden')} onClick={() => deslocarPeriodo(1)} aria-label="Próximo período">
        <Icone nome="chev-dir" />
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute top-full left-1/2 z-40 mt-2 w-46 -translate-x-1/2 animate-surgir rounded-lg bg-superficie-2 p-1.5 shadow-alta before:absolute before:-top-1.5 before:left-1/2 before:size-3 before:-translate-x-1/2 before:rotate-45 before:bg-superficie-2 before:content-['']"
        >
          {OPCOES_PERIODO.map(o => (
            <button key={o.tipo} role="menuitem" className={itemMenu} onClick={() => { escolherPreset(o.tipo); fechar(); }}>
              {o.rotulo}
            </button>
          ))}
          <button role="menuitem" aria-expanded={livre} className={cx(itemMenu, livre && 'font-semibold')} onClick={() => setLivre(v => !v)}>
            Escolher período
          </button>
          {livre && (
            <form
              className="mx-1 mt-1.5 mb-1 flex flex-col gap-2 border-t border-borda pt-3"
              onSubmit={e => { e.preventDefault(); if (de && ate) { escolherIntervalo(de, ate); fechar(); } }}
            >
              <label className="flex flex-col gap-1 text-2xs font-semibold text-texto-2">
                De<input type="date" className={campoData} value={de} onChange={e => setDe(e.target.value)} required />
              </label>
              <label className="flex flex-col gap-1 text-2xs font-semibold text-texto-2">
                Até<input type="date" className={campoData} value={ate} onChange={e => setAte(e.target.value)} required />
              </label>
              <button type="submit" className="mt-1 h-8.5 rounded-lg bg-marca-600 text-sm font-semibold text-sobre-marca cursor-pointer hover:bg-marca-800">
                Aplicar
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

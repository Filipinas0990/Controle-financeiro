import { useEffect } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { estudos, atualizarBaralhos, materiaPorId } from '../../lib/estudos.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, card, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { PontoMateria } from './pecas.jsx';

/* Aba Cartões: os baralhos, quantos cartões cada um tem e quantos vencem hoje. */

export function Baralhos() {
  const { baralhos, materias } = useLoja(estudos);
  const paraHoje = baralhos.reduce((t, b) => t + b.para_hoje, 0);

  // As contagens mudam com a virada do dia: confere de novo ao abrir a aba.
  useEffect(() => { atualizarBaralhos().catch(() => {}); }, []);

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-texto-2">
        {baralhos.length
          ? (paraHoje ? `${paraHoje} ${paraHoje === 1 ? 'cartão vence' : 'cartões vencem'} hoje. Cada resposta decide quando o cartão volta.` : 'Tudo revisado por hoje. 🎉')
          : 'Cartões de pergunta e resposta que voltam na hora certa: o que você erra volta logo; o que sabe, demora mais.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {paraHoje > 0 && <a className={btn('primario')} href="#/estudos/revisar"><Icone nome="livro" />Revisar tudo ({paraHoje})</a>}
        <button type="button" className={btn('secundario')} onClick={() => abrirModal('baralho', { aoCriar: b => { location.hash = `#/estudos/cartoes/${b.id}`; } })}>
          <Icone nome="mais" />Novo baralho
        </button>
      </div>
    </div>

    {baralhos.length > 0 && (
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {baralhos.map(b => {
          const materia = materiaPorId(materias, b.materia_id);
          return (
            <li key={b.id} className={cx(card(), 'gap-3')}>
              <a href={`#/estudos/cartoes/${b.id}`} className="flex flex-col gap-1 no-underline">
                <b className="truncate text-md text-texto">{b.nome}</b>
                <span className="flex items-center gap-1.5 text-xs text-texto-2">
                  {materia ? <><PontoMateria materia={materia} className="size-2" />{materia.nome}</> : 'Sem matéria'}
                </span>
              </a>
              <p className="text-sm text-texto-2">
                <b className={cx('font-mono tabular-nums', b.para_hoje ? 'text-violeta-700' : 'text-texto')}>{b.para_hoje}</b> para hoje
                {' · '}{b.total} {b.total === 1 ? 'cartão' : 'cartões'}{b.novos ? ` (${b.novos} ${b.novos === 1 ? 'novo' : 'novos'})` : ''}
              </p>
              <div className="mt-auto flex gap-2">
                {b.para_hoje > 0
                  ? <a className={btn('primario', { tamanho: 'sm' })} href={`#/estudos/revisar/${b.id}`}>Revisar</a>
                  : <span className="inline-flex h-8 items-center text-xs text-texto-3">Nada vencido</span>}
                <a className={btn('fantasma', { tamanho: 'sm' })} href={`#/estudos/cartoes/${b.id}`}>Abrir</a>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </>;
}

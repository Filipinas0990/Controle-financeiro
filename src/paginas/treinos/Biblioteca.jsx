import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { treinos, exerciciosComHistorico } from '../../lib/treinos.js';
import { biblioteca, filtrarExercicios, GRUPOS, EQUIPAMENTOS } from '../../lib/exercicios.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, busca, cx, seletor } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';

/* Aba Exercícios: a biblioteca (prontos + os seus), com busca e filtro por grupo. */

export function Biblioteca() {
  const { exercicios, sessoes } = useLoja(treinos);
  const [texto, setTexto] = useState('');
  const [grupo, setGrupo] = useState('');
  const lista = filtrarExercicios(biblioteca(exercicios), { texto, grupo });
  const vezes = new Map(exerciciosComHistorico(sessoes).map(e => [e.id, e.vezes]));

  return <>
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-texto-3 [&_svg]:size-4"><Icone nome="busca" /></span>
        <input className={busca} type="search" placeholder="Buscar exercício" value={texto} onChange={e => setTexto(e.target.value)} />
      </label>
      <select className={seletor('sm')} value={grupo} onChange={e => setGrupo(e.target.value)} aria-label="Grupo muscular">
        <option value="">Todos os grupos</option>
        {Object.entries(GRUPOS).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
      </select>
      <button type="button" className={cx(btn('primario', { tamanho: 'sm' }), 'ml-auto')} onClick={() => abrirModal('exercicio')}>
        <Icone nome="mais" />Novo exercício
      </button>
    </div>

    {!lista.length && <p className="py-6 text-center text-sm text-texto-2">Nada encontrado. Crie o exercício com o botão acima.</p>}
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {lista.map(e => (
        <li key={e.id} className="flex items-center gap-3 rounded-xl border border-borda bg-superficie px-3.5 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-laranja-100 text-laranja-700 [&_svg]:size-4.5"><Icone nome="haltere" /></span>
          <span className="min-w-0 flex-1">
            <b className="block truncate text-sm">{e.nome}</b>
            <span className="text-xs text-texto-2">
              {GRUPOS[e.grupo]} · {EQUIPAMENTOS[e.equipamento] ?? 'Outro'}{vezes.get(e.id) ? ` · ${vezes.get(e.id)}× feito` : ''}
            </span>
          </span>
          {!e.pronto && (
            <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('exercicio', { exercicio: e })}>Editar</button>
          )}
        </li>
      ))}
    </ul>
  </>;
}

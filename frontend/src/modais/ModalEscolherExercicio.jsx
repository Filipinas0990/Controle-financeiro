import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { treinos } from '../lib/treinos.js';
import { biblioteca, filtrarExercicios, GRUPOS, EQUIPAMENTOS } from '../lib/exercicios.js';
import { abrirModal, fecharModal } from '../lib/modais.js';
import { btn, campoInput, cx, seletor } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: escolher exercício da biblioteca
 *
 *  Cada toque chama aoEscolher(exercicio) e a janela continua aberta
 *  (dá para montar a ficha inteira de uma vez); "Pronto" fecha.
 * ------------------------------------------------------------------ */

export function ModalEscolherExercicio({ id, aoEscolher }) {
  const { exercicios } = useLoja(treinos);
  const [texto, setTexto] = useState('');
  const [grupo, setGrupo] = useState('');
  const [escolhidos, setEscolhidos] = useState([]);
  const lista = filtrarExercicios(biblioteca(exercicios), { texto, grupo });

  function escolher(e) {
    aoEscolher(e);
    setEscolhidos(l => [...l, e.id]);
  }

  return (
    <Modal id={id} titulo="Escolher exercício" subtitulo={escolhidos.length ? `${escolhidos.length} adicionado(s)` : 'Toque para adicionar'} corpo="lista"
           rodape={<button type="button" className={btn('primario')} onClick={() => fecharModal(id)}>Pronto</button>}>
      <div className="flex gap-2 px-1 pb-3">
        <input className={cx(campoInput(), 'min-w-0 flex-1')} type="search" placeholder="Buscar (supino, agachamento, costas…)" value={texto} autoFocus onChange={e => setTexto(e.target.value)} />
        <select className={seletor()} value={grupo} onChange={e => setGrupo(e.target.value)} aria-label="Grupo muscular">
          <option value="">Todos</option>
          {Object.entries(GRUPOS).map(([g, nome]) => <option key={g} value={g}>{nome}</option>)}
        </select>
      </div>
      <ul className="-mx-1 flex max-h-[52vh] flex-col overflow-y-auto">
        {lista.map(e => {
          const vezes = escolhidos.filter(x => x === e.id).length;
          return (
            <li key={e.id}>
              <button type="button" onClick={() => escolher(e)}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors duration-150 hover:bg-superficie-2">
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm">{e.nome}{!e.pronto && <span className="ml-1.5 rounded bg-marca-100 px-1.5 py-0.5 text-2xs font-bold text-marca-700">seu</span>}</b>
                  <span className="text-xs text-texto-2">{GRUPOS[e.grupo]} · {EQUIPAMENTOS[e.equipamento] ?? 'Outro'}</span>
                </span>
                <span className={cx('grid size-7 shrink-0 place-items-center rounded-full [&_svg]:size-4', vezes ? 'bg-verde-600 text-white' : 'bg-superficie-2 text-texto-2')}>
                  <Icone nome={vezes ? 'check' : 'mais'} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'mt-2 self-start')}
              onClick={() => abrirModal('exercicio', { nomeInicial: texto.trim(), aoCriar: escolher })}>
        <Icone nome="mais" />Não achou? Criar exercício{texto.trim() ? ` "${texto.trim()}"` : ''}
      </button>
    </Modal>
  );
}

import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { treinos, salvarFicha } from '../lib/treinos.js';
import { abrirModal, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, cx, erro as classeErro } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: adicionar um exercício a uma ficha (do detalhe da
 *  biblioteca). Entra no fim com 3 séries; ajuste depois na ficha.
 * ------------------------------------------------------------------ */

export function ModalEscolherFicha({ id, exercicio }) {
  const { fichas } = useLoja(treinos);
  const [ocupado, setOcupado] = useState(null);
  const [erro, setErro] = useState('');
  const item = { exercicio: exercicio.id, nome: exercicio.nome, grupo: exercicio.grupo, series: 3, reps: exercicio.medicao === 'tempo' ? '30' : '10', carga: null };

  async function adicionar(f) {
    if (f.itens.length >= 30) return setErro(`"${f.nome}" já tem 30 exercícios, o máximo.`);
    setOcupado(f.id);
    setErro('');
    try {
      await salvarFicha(f.id, { nome: f.nome, dias: f.dias, itens: [...f.itens, item] });
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(`${exercicio.nome} entrou em "${f.nome}".`);
    return undefined;
  }

  return (
    <Modal id={id} titulo="Adicionar a uma ficha" subtitulo={exercicio.nome}>
      {fichas.length ? (
        <ul className="flex flex-col gap-2">
          {fichas.map(f => {
            const ja = f.itens.some(i => i.exercicio === exercicio.id);
            return (
              <li key={f.id}>
                <button type="button" disabled={!!ocupado} onClick={() => adicionar(f)}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-borda px-3.5 py-3 text-left transition-colors duration-150 hover:border-marca-600/50 hover:bg-marca-50/50 disabled:cursor-progress">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm">{f.nome}</b>
                    <span className="text-xs text-texto-2">{f.itens.length} exercícios{ja ? ' · já tem este (entra de novo)' : ''}</span>
                  </span>
                  {ocupado === f.id ? <span className="text-xs text-texto-3">Salvando…</span> : <Icone nome="mais" className="size-4 text-texto-3" />}
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-texto-2">Você ainda não tem fichas.</p>}
      <button type="button" className={cx(btn('secundario'), 'self-start')}
              onClick={() => { fecharModal(id); abrirModal('ficha', { modelo: { nome: '', itens: [item] } }); }}>
        <Icone nome="mais" />Nova ficha com este exercício
      </button>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

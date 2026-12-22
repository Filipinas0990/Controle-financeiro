import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { estudos, registrarEstudo, salvarSessaoEstudo } from '../lib/estudos.js';
import { abrirModal, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { hojeIso } from '../lib/datas.js';
import { btn, campo, campoInput, campoRotulo, campos2, cx, erro as classeErro, seletor } from '../estilos/classes.js';
import { lerNumero } from '../paginas/treinos/pecas.jsx';
import { fmtMinutos } from '../paginas/estudos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* Janela: estudo registrado à mão (aula, leitura, lista…) ou edição de uma sessão. */

export function ModalSessaoEstudo({ id, sessao = null }) {
  const { materias } = useLoja(estudos);
  const ativas = materias.filter(m => !m.arquivada || m.id === sessao?.materia_id);
  const [materiaId, setMateriaId] = useState(sessao ? sessao.materia_id ?? '' : ativas[0]?.id ?? '');
  const [data, setData] = useState(sessao?.data ?? hojeIso());
  const [minutos, setMinutos] = useState(sessao ? String(sessao.minutos) : '');
  const [assunto, setAssunto] = useState(sessao?.assunto ?? '');
  const [notas, setNotas] = useState(sessao?.notas ?? '');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    const min = Math.round(lerNumero(minutos) ?? 0);
    if (min < 1 || min > 1440) return setErro('Quanto tempo? Em minutos (ex.: 50).');
    if (data > hojeIso()) return setErro('A data não pode ser no futuro.');
    const dados = { materia_id: materiaId || null, data, minutos: min, assunto: assunto.trim() || null, notas: notas.trim() || null };
    setSalvando(true);
    try {
      if (sessao) await salvarSessaoEstudo(sessao.id, dados);
      else await registrarEstudo({ ...dados, origem: 'manual' });
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(sessao ? 'Sessão salva.' : `${fmtMinutos(min)} de estudo registrados.`);
  }

  return (
    <Modal id={id} titulo={sessao ? 'Editar sessão' : 'Registrar estudo'} subtitulo={sessao ? null : 'Aula, leitura, lista de exercícios…'} aoEnviar={salvar}
           rodape={<button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>}>
      <label className={campo}>
        <span className={campoRotulo}>Matéria</span>
        <select className={seletor('campo')} value={materiaId} onChange={e => setMateriaId(e.target.value)}>
          <option value="">Sem matéria</option>
          {ativas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
        {!materias.length && (
          <button type="button" className="self-start text-xs font-semibold text-marca-700 hover:underline" onClick={() => abrirModal('materia', { aoCriar: m => setMateriaId(m.id) })}>
            + Cadastrar matéria
          </button>
        )}
      </label>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Data</span>
          <input className={campoInput()} type="date" value={data} max={hojeIso()} onChange={e => setData(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Tempo (min)</span>
          <input className={campoInput()} inputMode="numeric" value={minutos} autoFocus={!sessao} placeholder="50" onChange={e => setMinutos(e.target.value)} />
        </label>
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Assunto <small>(opcional)</small></span>
        <input className={campoInput()} value={assunto} maxLength={120} placeholder="Ex.: Videoaula de funções" onChange={e => setAssunto(e.target.value)} />
      </label>
      <label className={campo}>
        <span className={campoRotulo}>Notas <small>(opcional)</small></span>
        <textarea className={cx(campoInput(), 'h-20 py-2')} value={notas} maxLength={1000} onChange={e => setNotas(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

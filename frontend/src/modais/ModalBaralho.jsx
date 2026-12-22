import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { estudos, criarBaralho, salvarBaralho } from '../lib/estudos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, erro as classeErro, seletor } from '../estilos/classes.js';
import { Modal } from './Modal.jsx';

/* Janela: baralho de cartões (cria ou renomeia). aoCriar recebe o criado. */

export function ModalBaralho({ id, baralho = null, aoCriar }) {
  const { materias } = useLoja(estudos);
  const ativas = materias.filter(m => !m.arquivada || m.id === baralho?.materia_id);
  const [nome, setNome] = useState(baralho?.nome ?? '');
  const [materiaId, setMateriaId] = useState(baralho?.materia_id ?? '');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    if (!nome.trim()) return setErro('Dê um nome para o baralho.');
    const dados = { nome: nome.trim(), materia_id: materiaId || null };
    setSalvando(true);
    let criado = null;
    try {
      if (baralho) await salvarBaralho(baralho.id, dados);
      else criado = await criarBaralho(dados);
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(baralho ? 'Baralho salvo.' : 'Baralho criado. Agora é só pôr os cartões.');
    if (criado) aoCriar?.(criado);
  }

  return (
    <Modal id={id} titulo={baralho ? 'Editar baralho' : 'Novo baralho'} tamanho="estreita" aoEnviar={salvar}
           rodape={<button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>}>
      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={nome} maxLength={60} autoFocus placeholder="Ex.: Vocabulário de inglês" onChange={e => setNome(e.target.value)} />
      </label>
      <label className={campo}>
        <span className={campoRotulo}>Matéria <small>(opcional)</small></span>
        <select className={seletor('campo')} value={materiaId} onChange={e => setMateriaId(e.target.value)}>
          <option value="">Sem matéria</option>
          {ativas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

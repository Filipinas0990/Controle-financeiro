import { useState } from 'react';
import { criarExercicio, salvarExercicio, apagarExercicio } from '../lib/treinos.js';
import { GRUPOS, EQUIPAMENTOS } from '../lib/exercicios.js';
import { confirmar, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, campos2, cx, erro as classeErro, seletor } from '../estilos/classes.js';
import { Modal } from './Modal.jsx';

/* Janela: exercício próprio (cria, edita ou apaga). aoCriar recebe o criado. */

export function ModalExercicio({ id, exercicio = null, nomeInicial = '', aoCriar }) {
  const [nome, setNome] = useState(exercicio?.nome ?? nomeInicial);
  const [grupo, setGrupo] = useState(exercicio?.grupo ?? 'peito');
  const [equipamento, setEquipamento] = useState(exercicio?.equipamento ?? 'maquina');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);

  async function salvar() {
    setErro('');
    if (!nome.trim()) return setErro('Dê um nome para o exercício.');
    const dados = { nome: nome.trim(), grupo, equipamento };
    setOcupado('salvar');
    try {
      if (exercicio) await salvarExercicio(exercicio.id, dados);
      else {
        const criado = await criarExercicio(dados);
        aoCriar?.({ ...criado, pronto: false });
      }
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(exercicio ? 'Exercício salvo.' : `"${dados.nome}" entrou na sua biblioteca.`);
  }

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar "${exercicio.nome}"?`, mensagem: 'Os treinos antigos continuam com o nome dele. Tire-o das fichas que ainda o usam.', botao: 'Apagar' });
    if (!ok) return;
    setOcupado('apagar');
    try {
      await apagarExercicio(exercicio.id);
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Exercício apagado.');
  }

  return (
    <Modal id={id} titulo={exercicio ? 'Editar exercício' : 'Novo exercício'} tamanho="estreita" aoEnviar={salvar}
           rodape={<>
             {exercicio && (
               <button type="button" className={cx(btn('fantasma'), 'mr-auto text-vermelho-600')} disabled={!!ocupado} onClick={apagar}>
                 {ocupado === 'apagar' ? 'Apagando…' : 'Apagar'}
               </button>
             )}
             <button type="submit" className={btn('primario')} disabled={!!ocupado}>{ocupado === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
           </>}>
      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={nome} maxLength={60} autoFocus placeholder="Ex.: Remada cavalinho" onChange={e => setNome(e.target.value)} />
      </label>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Músculo principal</span>
          <select className={seletor('campo')} value={grupo} onChange={e => setGrupo(e.target.value)}>
            {Object.entries(GRUPOS).map(([g, n]) => <option key={g} value={g}>{n}</option>)}
          </select>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Equipamento</span>
          <select className={seletor('campo')} value={equipamento} onChange={e => setEquipamento(e.target.value)}>
            {Object.entries(EQUIPAMENTOS).map(([g, n]) => <option key={g} value={g}>{n}</option>)}
          </select>
        </label>
      </div>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

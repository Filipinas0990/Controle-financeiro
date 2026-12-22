import { useState } from 'react';
import { criarExercicio, salvarExercicio, apagarExercicio } from '../lib/treinos.js';
import { GRUPOS, EQUIPAMENTOS, MEDICOES } from '../lib/exercicios.js';
import { MUSCULOS_DO_MAPA } from '../../../backend/src/compartilhado/treinos.js';
import { confirmar, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, campos2, cx, erro as classeErro, seletor } from '../estilos/classes.js';
import { MapaMuscular, LegendaMapa } from '../componentes/MapaMuscular.jsx';
import { Escolhas } from '../paginas/treinos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: exercício próprio (cria, edita ou apaga)
 *
 *  Nome, músculo principal, até 6 auxiliares, equipamento e como medir
 *  (carga e reps, só reps, tempo ou distância). O corpo ao lado mostra
 *  como vai aparecer. aoCriar recebe o criado.
 * ------------------------------------------------------------------ */

const MAX_AUXILIARES = 6;

export function ModalExercicio({ id, exercicio = null, nomeInicial = '', aoCriar }) {
  const [nome, setNome] = useState(exercicio?.nome ?? nomeInicial);
  const [grupo, setGrupo] = useState(exercicio?.grupo ?? 'peito');
  const [auxiliares, setAuxiliares] = useState(exercicio?.auxiliares ?? []);
  const [equipamento, setEquipamento] = useState(exercicio?.equipamento ?? 'maquina');
  const [medicao, setMedicao] = useState(exercicio?.medicao ?? 'carga_reps');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);

  const mudarGrupo = g => { setGrupo(g); setAuxiliares(a => a.filter(x => x !== g)); };
  const mudarAuxiliares = lista => {
    if (lista.length > MAX_AUXILIARES) return setErro(`No máximo ${MAX_AUXILIARES} músculos auxiliares.`);
    setErro('');
    return setAuxiliares(lista);
  };
  const tocarNoCorpo = m => {
    if (m === grupo) return;
    mudarAuxiliares(auxiliares.includes(m) ? auxiliares.filter(x => x !== m) : [...auxiliares, m]);
  };

  async function salvar() {
    setErro('');
    if (!nome.trim()) return setErro('Dê um nome para o exercício.');
    const dados = { nome: nome.trim(), grupo, equipamento, auxiliares, medicao };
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
    return undefined;
  }

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar "${exercicio.nome}"?`, mensagem: 'Os treinos antigos continuam com o nome dele. Tire-o das fichas que ainda o usam.', botao: 'Apagar' });
    if (!ok) return;
    setOcupado('apagar');
    try {
      await apagarExercicio(exercicio.id);
    } catch (falha) {
      setOcupado(null);
      setErro(traduzirErro(falha));
      return;
    }
    fecharModal(id);
    toast('Exercício apagado.');
    if (location.hash.includes('/exercicio/')) location.hash = '#/treinos/biblioteca';
  }

  return (
    <Modal id={id} titulo={exercicio ? 'Editar exercício' : 'Exercício próprio'} subtitulo="Fica só na sua biblioteca." tamanho="larga" aoEnviar={salvar}
           rodape={<>
             {exercicio && (
               <button type="button" className={cx(btn('fantasma'), 'mr-auto text-vermelho-600')} disabled={!!ocupado} onClick={apagar}>
                 {ocupado === 'apagar' ? 'Apagando…' : 'Apagar'}
               </button>
             )}
             <button type="submit" className={btn('primario')} disabled={!!ocupado}>{ocupado === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
           </>}>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <div className="flex flex-col gap-4">
          <label className={campo}>
            <span className={campoRotulo}>Nome</span>
            <input className={campoInput()} value={nome} maxLength={60} autoFocus placeholder="Ex.: Remada cavalinho" onChange={e => setNome(e.target.value)} />
          </label>
          <div className={campos2}>
            <label className={campo}>
              <span className={campoRotulo}>Músculo principal</span>
              <select className={seletor('campo')} value={grupo} onChange={e => mudarGrupo(e.target.value)}>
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
          <div className={campo}>
            <span className={campoRotulo}>Como medir</span>
            <Escolhas tamanho="sm" opcoes={Object.entries(MEDICOES)} valor={medicao} aoMudar={setMedicao} rotulo="Como medir" />
          </div>
          <div className={campo}>
            <span className={campoRotulo}>Músculos auxiliares <small>(até {MAX_AUXILIARES}; também dá para tocar no corpo)</small></span>
            <Escolhas multiplo tamanho="sm" opcoes={MUSCULOS_DO_MAPA.filter(m => m !== grupo).map(m => [m, GRUPOS[m]])} valor={auxiliares} aoMudar={mudarAuxiliares} rotulo="Músculos auxiliares" />
          </div>
        </div>
        <div className="flex flex-col items-center gap-2 rounded-xl bg-superficie-2 p-3">
          <MapaMuscular principal={[grupo]} auxiliar={auxiliares} aoTocar={tocarNoCorpo} />
          <LegendaMapa />
        </div>
      </div>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

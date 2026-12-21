import { useState } from 'react';
import { criarMateria, salvarMateria, apagarMateria, CORES_MATERIA } from '../lib/estudos.js';
import { confirmar, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { COR } from '../paginas/estudos/pecas.jsx';
import { lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* Janela: matéria (cria, edita, arquiva ou apaga). aoCriar recebe a criada. */

export function ModalMateria({ id, materia = null, aoCriar }) {
  const [nome, setNome] = useState(materia?.nome ?? '');
  const [cor, setCor] = useState(materia?.cor ?? 'marca');
  const [horas, setHoras] = useState(materia?.meta_semana_min ? String(+(materia.meta_semana_min / 60).toFixed(1)).replace('.', ',') : '');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);

  async function salvar() {
    setErro('');
    if (!nome.trim()) return setErro('Dê um nome para a matéria.');
    let meta = null;
    if (horas.trim()) {
      const h = lerNumero(horas);
      if (h == null || h <= 0 || h > 168) return setErro('Meta em horas por semana, como 5 ou 2,5.');
      meta = Math.max(10, Math.round(h * 60));
    }
    const dados = { nome: nome.trim(), cor, meta_semana_min: meta };
    setOcupado('salvar');
    try {
      if (materia) await salvarMateria(materia.id, dados);
      else aoCriar?.(await criarMateria(dados));
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(materia ? 'Matéria salva.' : `"${dados.nome}" criada.`);
  }

  async function arquivar() {
    setOcupado('arquivar');
    try {
      await salvarMateria(materia.id, { arquivada: !materia.arquivada });
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(materia.arquivada ? 'Matéria de volta.' : 'Matéria arquivada. O histórico continua.');
  }

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar "${materia.nome}"?`, mensagem: 'As sessões e os baralhos dela ficam, sem matéria. Para só esconder, arquive.', botao: 'Apagar' });
    if (!ok) return;
    setOcupado('apagar');
    try {
      await apagarMateria(materia.id);
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Matéria apagada.');
  }

  return (
    <Modal id={id} titulo={materia ? 'Editar matéria' : 'Nova matéria'} tamanho="estreita" aoEnviar={salvar}
           rodape={<>
             {materia && <>
               <button type="button" className={cx(btn('fantasma'), 'text-vermelho-600')} disabled={!!ocupado} onClick={apagar}>Apagar</button>
               <button type="button" className={cx(btn('fantasma'), 'mr-auto')} disabled={!!ocupado} onClick={arquivar}>{materia.arquivada ? 'Desarquivar' : 'Arquivar'}</button>
             </>}
             <button type="submit" className={btn('primario')} disabled={!!ocupado}>{ocupado === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
           </>}>
      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={nome} maxLength={60} autoFocus placeholder="Ex.: Direito Constitucional" onChange={e => setNome(e.target.value)} />
      </label>
      <fieldset className={campo}>
        <legend className={cx(campoRotulo, 'mb-1.5')}>Cor</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CORES_MATERIA).map(([c, rotulo]) => (
            <button key={c} type="button" onClick={() => setCor(c)} aria-pressed={cor === c} aria-label={rotulo} title={rotulo}
                    className={cx('grid size-8 cursor-pointer place-items-center rounded-full ring-offset-2 transition-shadow', COR[c].ponto, cor === c ? 'ring-2 ring-texto' : 'hover:ring-2 hover:ring-borda-forte')}>
              {cor === c && <span className="size-2.5 rounded-full bg-white" />}
            </button>
          ))}
        </div>
      </fieldset>
      <label className={campo}>
        <span className={campoRotulo}>Meta por semana (horas) <small>(opcional)</small></span>
        <input className={campoInput()} inputMode="decimal" value={horas} placeholder="Ex.: 5" onChange={e => setHoras(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

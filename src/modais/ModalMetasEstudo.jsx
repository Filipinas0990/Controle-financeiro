import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { estudos, salvarPreferenciasEstudo } from '../lib/estudos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, campos2, erro as classeErro, seletor } from '../estilos/classes.js';
import { lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* Janela: tempos do foco e da pausa, e as metas do dia (minutos e cartões). */

const FOCOS = [15, 20, 25, 30, 40, 45, 50, 60, 90];
const PAUSAS = [3, 5, 10, 15, 20];

export function ModalMetasEstudo({ id }) {
  const { preferencias: p } = useLoja(estudos);
  const [focoMin, setFocoMin] = useState(p.foco_min);
  const [pausaMin, setPausaMin] = useState(p.pausa_min);
  const [metaMin, setMetaMin] = useState(String(p.meta_min));
  const [metaCartoes, setMetaCartoes] = useState(String(p.meta_cartoes));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const focos = FOCOS.includes(p.foco_min) ? FOCOS : [...FOCOS, p.foco_min].sort((a, b) => a - b);
  const pausas = PAUSAS.includes(p.pausa_min) ? PAUSAS : [...PAUSAS, p.pausa_min].sort((a, b) => a - b);

  async function salvar() {
    setErro('');
    const dados = { foco_min: Number(focoMin), pausa_min: Number(pausaMin), meta_min: Math.round(lerNumero(metaMin) ?? 0), meta_cartoes: Math.round(lerNumero(metaCartoes) ?? 0) };
    if (dados.meta_min < 5 || dados.meta_min > 600) return setErro('Meta de estudo: de 5 a 600 minutos por dia.');
    if (dados.meta_cartoes < 1 || dados.meta_cartoes > 500) return setErro('Meta de revisão: de 1 a 500 cartões por dia.');
    setSalvando(true);
    try {
      await salvarPreferenciasEstudo(dados);
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Metas e tempos salvos.');
  }

  return (
    <Modal id={id} titulo="Metas e tempos" subtitulo="Valem a partir do próximo foco" tamanho="estreita" aoEnviar={salvar}
           rodape={<button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>}>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Foco</span>
          <select className={seletor('campo')} value={focoMin} onChange={e => setFocoMin(Number(e.target.value))}>
            {focos.map(m => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Pausa</span>
          <select className={seletor('campo')} value={pausaMin} onChange={e => setPausaMin(Number(e.target.value))}>
            {pausas.map(m => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Estudo por dia (min)</span>
          <input className={campoInput()} inputMode="numeric" value={metaMin} onChange={e => setMetaMin(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Cartões por dia</span>
          <input className={campoInput()} inputMode="numeric" value={metaCartoes} onChange={e => setMetaCartoes(e.target.value)} />
        </label>
      </div>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

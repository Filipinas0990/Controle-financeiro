import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { treinos, salvarPreferencias } from '../lib/treinos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, campos2, erro as classeErro, seletor } from '../estilos/classes.js';
import { lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* Janela: metas do dia (os três anéis) e o descanso padrão entre séries. */

const DESCANSOS = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

export function ModalMetasTreino({ id }) {
  const { preferencias: p } = useLoja(treinos);
  const [min, setMin] = useState(String(p.meta_min));
  const [series, setSeries] = useState(String(p.meta_series));
  const [km, setKm] = useState(String(p.meta_km).replace('.', ','));
  const [descanso, setDescanso] = useState(p.descanso_s);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    const dados = { meta_min: Math.round(lerNumero(min) ?? 0), meta_series: Math.round(lerNumero(series) ?? 0), meta_km: lerNumero(km) ?? 0, descanso_s: Number(descanso) };
    if (dados.meta_min < 5 || dados.meta_min > 600) return setErro('Movimento: de 5 a 600 minutos.');
    if (dados.meta_series < 1 || dados.meta_series > 200) return setErro('Força: de 1 a 200 séries.');
    if (!(dados.meta_km > 0) || dados.meta_km > 500) return setErro('Distância: mais que 0 e até 500 km.');
    setSalvando(true);
    try {
      await salvarPreferencias(dados);
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Metas do dia salvas.');
  }

  return (
    <Modal id={id} titulo="Metas do dia" subtitulo="Os anéis fecham quando você chega nelas" tamanho="estreita" aoEnviar={salvar}
           rodape={<button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>}>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Movimento (min)</span>
          <input className={campoInput()} inputMode="numeric" value={min} onChange={e => setMin(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Força (séries)</span>
          <input className={campoInput()} inputMode="numeric" value={series} onChange={e => setSeries(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Distância (km)</span>
          <input className={campoInput()} inputMode="decimal" value={km} onChange={e => setKm(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Descanso entre séries</span>
          <select className={seletor('campo')} value={descanso} onChange={e => setDescanso(Number(e.target.value))}>
            {DESCANSOS.map(s => <option key={s} value={s}>{s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`}</option>)}
          </select>
        </label>
      </div>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

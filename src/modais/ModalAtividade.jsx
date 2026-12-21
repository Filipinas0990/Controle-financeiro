import { useState } from 'react';
import { registrarTreino, TIPOS_TREINO } from '../lib/treinos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { hojeIso } from '../lib/datas.js';
import { btn, campo, campoInput, campoRotulo, campos2, cx, erro as classeErro, seletor } from '../estilos/classes.js';
import { lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: atividade manual (corrida, caminhada, bike, natação, outra)
 *
 *  Tempo, distância e esforço de 1 a 10. Musculação se registra pelo
 *  treino ao vivo, com as séries.
 * ------------------------------------------------------------------ */

const TIPOS = Object.entries(TIPOS_TREINO).filter(([t]) => t !== 'forca');
const ESFORCO = ['', 'muito leve', 'leve', 'leve', 'moderado', 'moderado', 'puxado', 'puxado', 'muito puxado', 'quase no limite', 'no limite'];

export function ModalAtividade({ id }) {
  const [tipo, setTipo] = useState('corrida');
  const [nome, setNome] = useState('');
  const [data, setData] = useState(hojeIso());
  const [minutos, setMinutos] = useState('');
  const [km, setKm] = useState('');
  const [esforco, setEsforco] = useState(5);
  const [notas, setNotas] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    const duracao = Math.round(lerNumero(minutos) ?? 0);
    if (duracao < 1 || duracao > 1440) return setErro('Quanto tempo durou? Em minutos (ex.: 35).');
    const distancia = km.trim() ? lerNumero(km) : null;
    if (km.trim() && (distancia == null || distancia < 0 || distancia > 1000)) return setErro('Distância em km, como 5 ou 5,2.');
    if (data > hojeIso()) return setErro('A data não pode ser no futuro.');
    setSalvando(true);
    try {
      await registrarTreino({
        tipo, nome: nome.trim() || TIPOS_TREINO[tipo], data, duracao_min: duracao,
        distancia_km: distancia, esforco: Number(esforco), ...(notas.trim() && { notas: notas.trim() }),
      });
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(`${TIPOS_TREINO[tipo]} registrada.`);
  }

  return (
    <Modal id={id} titulo="Registrar atividade" subtitulo="Corrida, caminhada, bike, natação…" aoEnviar={salvar}
           rodape={<button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>}>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Tipo</span>
          <select className={seletor('campo')} value={tipo} onChange={e => setTipo(e.target.value)}>
            {TIPOS.map(([t, rotulo]) => <option key={t} value={t}>{rotulo}</option>)}
          </select>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Data</span>
          <input className={campoInput()} type="date" value={data} max={hojeIso()} onChange={e => setData(e.target.value)} />
        </label>
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Nome <small>(opcional)</small></span>
        <input className={campoInput()} value={nome} maxLength={60} placeholder={`Ex.: ${tipo === 'corrida' ? 'Corrida no parque' : TIPOS_TREINO[tipo]}`} onChange={e => setNome(e.target.value)} />
      </label>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Tempo (min)</span>
          <input className={campoInput()} inputMode="numeric" value={minutos} autoFocus placeholder="35" onChange={e => setMinutos(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Distância (km) <small>(opcional)</small></span>
          <input className={campoInput()} inputMode="decimal" value={km} placeholder="5,2" onChange={e => setKm(e.target.value)} />
        </label>
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Esforço: <b className="text-texto">{esforco}</b> <small>({ESFORCO[esforco]})</small></span>
        <input type="range" min="1" max="10" step="1" value={esforco} onChange={e => setEsforco(Number(e.target.value))} className="accent-marca-600" />
      </label>
      <label className={campo}>
        <span className={campoRotulo}>Notas <small>(opcional)</small></span>
        <textarea className={cx(campoInput(), 'h-20 py-2')} value={notas} maxLength={1000} onChange={e => setNotas(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

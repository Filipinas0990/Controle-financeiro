import { useState } from 'react';
import { treinos, registrarTreino, salvarTreino, TIPOS_TREINO } from '../lib/treinos.js';
import { MODALIDADES, TIPOS_COM_GPS } from '../../../backend/src/compartilhado/treinos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { hojeIso } from '../lib/datas.js';
import { btn, campo, campoInput, campoRotulo, campos2, cx, erro as classeErro, iconeBtn, seletor } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Escolhas, lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: atividade sem séries (corrida, caminhada, bike, natação,
 *  funcional, esporte, outra), nova ou editando uma do histórico.
 *
 *  Tempo, distância, esforço de 1 a 10 e notas; na natação, o tamanho
 *  da piscina, as voltas (viram distância) e as parciais. Musculação se
 *  registra pelo treino ao vivo, com as séries.
 * ------------------------------------------------------------------ */

const TIPOS = Object.entries(TIPOS_TREINO).filter(([t]) => t !== 'forca');
const ESFORCO = ['', 'muito leve', 'leve', 'leve', 'moderado', 'moderado', 'puxado', 'puxado', 'muito puxado', 'quase no limite', 'no limite'];
const SEM_DISTANCIA = ['funcional', 'esporte'];
const PISCINAS = [[25, '25 m'], [50, '50 m']];
const tempoTexto = s => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '');

/** "1:45" ou "105" (segundos) → segundos. */
function lerTempo(texto) {
  const t = String(texto).trim();
  if (!t) return null;
  const m = t.match(/^(\d{1,3}):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const n = lerNumero(t);
  return n == null ? NaN : Math.round(n);
}

export function ModalAtividade({ id, tipo: tipoInicial = 'corrida', nome: nomeInicial = '', distancia = null, minutos: minutosIniciais = null, data: dataInicial = null, sessaoId = null }) {
  const sessao = sessaoId ? treinos.ler().sessoes.find(s => s.id === sessaoId) : null;
  const [tipo, setTipo] = useState(sessao?.tipo ?? (tipoInicial === 'forca' ? 'corrida' : tipoInicial));
  const [modalidade, setModalidade] = useState(sessao?.modalidade ?? null);
  const [nome, setNome] = useState(sessao?.nome ?? nomeInicial ?? '');
  const [data, setData] = useState(sessao?.data ?? dataInicial ?? hojeIso());
  const [minutos, setMinutos] = useState(String(sessao?.duracao_min ?? minutosIniciais ?? ''));
  const [km, setKm] = useState(String(sessao?.distancia_km ?? distancia ?? '').replace('.', ','));
  const [esforco, setEsforco] = useState(sessao?.esforco ?? 5);
  const [notas, setNotas] = useState(sessao?.notas ?? '');
  const [piscina, setPiscina] = useState(sessao?.piscina_m ?? 25);
  const [voltas, setVoltas] = useState('');
  const [parciais, setParciais] = useState(() => (sessao?.parciais ?? []).map(p => ({ metros: String(p.metros), tempo: tempoTexto(p.segundos) })));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const modalidades = Object.entries(MODALIDADES[tipo] ?? {});
  const natacao = tipo === 'natacao';

  function mudarTipo(t) {
    setTipo(t);
    setModalidade(null);
  }
  function mudarVoltas(v) {
    setVoltas(v);
    const n = Math.round(lerNumero(v) ?? 0);
    if (n > 0 && piscina) setKm(String(+((n * piscina) / 1000).toFixed(3)).replace('.', ','));
  }
  const mudarParcial = (i, campos) => setParciais(l => l.map((p, j) => (j === i ? { ...p, ...campos } : p)));

  async function salvar() {
    setErro('');
    const duracao = Math.round(lerNumero(minutos) ?? 0);
    if (duracao < 1 || duracao > 1440) return setErro('Quanto tempo durou? Em minutos (ex.: 35).');
    const distanciaKm = km.trim() && !SEM_DISTANCIA.includes(tipo) ? lerNumero(km) : null;
    if (km.trim() && !SEM_DISTANCIA.includes(tipo) && (distanciaKm == null || distanciaKm < 0 || distanciaKm > 1000)) return setErro('Distância em km, como 5 ou 5,2.');
    if (data > hojeIso()) return setErro('A data não pode ser no futuro.');
    const prontas = [];
    if (natacao) {
      for (const [i, p] of parciais.entries()) {
        if (!p.metros.trim() && !p.tempo.trim()) continue;
        const metros = Math.round(lerNumero(p.metros) ?? -1);
        const segundos = lerTempo(p.tempo);
        if (metros < 0 || metros > 100000) return setErro(`Parcial ${i + 1}: metros de 0 a 100.000.`);
        if (!Number.isFinite(segundos) || segundos < 0 || segundos > 86400) return setErro(`Parcial ${i + 1}: tempo como 1:45 ou em segundos.`);
        prontas.push({ metros, segundos });
      }
    }
    const dados = {
      tipo, modalidade: modalidade || null, nome: nome.trim() || (modalidade && MODALIDADES[tipo][modalidade]) || TIPOS_TREINO[tipo], data, duracao_min: duracao,
      distancia_km: distanciaKm, esforco: Number(esforco), notas: notas.trim() || null,
      piscina_m: natacao && piscina ? piscina : null, parciais: natacao ? prontas : [],
      // Mudou de corrida para outra coisa: o percurso do GPS sai junto.
      ...(sessao && !TIPOS_COM_GPS.includes(tipo) && sessao.percurso && { percurso: null }),
    };
    if (!sessao && !dados.notas) delete dados.notas;
    setSalvando(true);
    try {
      if (sessao) await salvarTreino(sessao.id, dados);
      else await registrarTreino(dados);
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(sessao ? 'Atividade salva.' : `${TIPOS_TREINO[tipo]} registrada.`);
    return undefined;
  }

  return (
    <Modal id={id} titulo={sessao ? 'Editar atividade' : 'Registrar atividade'} subtitulo={sessao ? sessao.nome : 'Corrida, natação, yoga, futebol…'} aoEnviar={salvar}
           rodape={<button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>}>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Tipo</span>
          <select className={seletor('campo')} value={tipo} onChange={e => mudarTipo(e.target.value)}>
            {TIPOS.map(([t, rotulo]) => <option key={t} value={t}>{rotulo}</option>)}
          </select>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Data</span>
          <input className={campoInput()} type="date" value={data} max={hojeIso()} onChange={e => setData(e.target.value)} />
        </label>
      </div>
      {modalidades.length > 0 && (
        <div className={campo}>
          <span className={campoRotulo}>Modalidade <small>(opcional)</small></span>
          <Escolhas tamanho="sm" opcoes={modalidades} valor={modalidade} aoMudar={m => setModalidade(atual => (atual === m ? null : m))} rotulo="Modalidade" />
        </div>
      )}
      <label className={campo}>
        <span className={campoRotulo}>Nome <small>(opcional)</small></span>
        <input className={campoInput()} value={nome} maxLength={60} placeholder={`Ex.: ${tipo === 'corrida' ? 'Corrida no parque' : (modalidade && MODALIDADES[tipo][modalidade]) || TIPOS_TREINO[tipo]}`} onChange={e => setNome(e.target.value)} />
      </label>

      {natacao && (
        <div className="grid gap-3 rounded-xl bg-superficie-2 p-3.5 sm:grid-cols-2">
          <div className={campo}>
            <span className={campoRotulo}>Piscina</span>
            <div className="flex items-center gap-2">
              <Escolhas tamanho="sm" opcoes={PISCINAS} valor={piscina} aoMudar={setPiscina} rotulo="Tamanho da piscina" />
              <input className={campoInput('mini')} inputMode="numeric" aria-label="Outro tamanho de piscina (m)" value={piscina ?? ''}
                     onChange={e => { const n = Math.round(lerNumero(e.target.value) ?? 0); setPiscina(n >= 10 && n <= 100 ? n : null); }} />
            </div>
          </div>
          <label className={campo}>
            <span className={campoRotulo}>Voltas <small>(preenche a distância)</small></span>
            <input className={campoInput()} inputMode="numeric" value={voltas} placeholder="40" onChange={e => mudarVoltas(e.target.value)} />
          </label>
        </div>
      )}

      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Tempo (min)</span>
          <input className={campoInput()} inputMode="numeric" value={minutos} autoFocus={!sessao} placeholder="35" onChange={e => setMinutos(e.target.value)} />
        </label>
        {!SEM_DISTANCIA.includes(tipo) && (
          <label className={campo}>
            <span className={campoRotulo}>Distância (km) <small>(opcional)</small></span>
            <input className={campoInput()} inputMode="decimal" value={km} placeholder={natacao ? '1,5' : '5,2'} onChange={e => setKm(e.target.value)} />
          </label>
        )}
      </div>

      {natacao && (
        <div className="flex flex-col gap-2">
          <span className={campoRotulo}>Parciais <small>(opcional: metros e tempo de cada bloco)</small></span>
          {parciais.map((p, i) => (
            // eslint-disable-next-line react/no-array-index-key -- a posição é a parcial
            <div key={i} className="grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_2rem] items-center gap-2">
              <span className="font-mono text-xs text-texto-3">{i + 1}.</span>
              <input className={campoInput()} inputMode="numeric" placeholder="100 m" aria-label={`Metros da parcial ${i + 1}`} value={p.metros} onChange={e => mudarParcial(i, { metros: e.target.value })} />
              <input className={campoInput()} placeholder="1:45" aria-label={`Tempo da parcial ${i + 1}`} value={p.tempo} onChange={e => mudarParcial(i, { tempo: e.target.value })} />
              <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={() => setParciais(l => l.filter((_, j) => j !== i))} aria-label={`Tirar parcial ${i + 1}`}><Icone nome="fechar" /></button>
            </div>
          ))}
          <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'self-start')} disabled={parciais.length >= 200}
                  onClick={() => setParciais(l => [...l, { metros: l.at(-1)?.metros ?? '100', tempo: '' }])}><Icone nome="mais" />Parcial</button>
        </div>
      )}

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

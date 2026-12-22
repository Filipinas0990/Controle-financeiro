import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { aoVivo, seriesParaSalvar, terminarTreino } from '../lib/treinos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Escolhas, fmtDuracao, fmtNumero } from '../paginas/treinos/pecas.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: terminar o treino ao vivo
 *
 *  Resumo (tempo, séries, volume), esforço de 1 a 10 e notas. Salva na
 *  conta e abre o detalhe da sessão.
 * ------------------------------------------------------------------ */

const ESFORCOS = Array.from({ length: 10 }, (_, i) => [i + 1, String(i + 1)]);
const TEXTO_ESFORCO = ['', 'muito leve', 'leve', 'leve', 'moderado', 'moderado', 'puxado', 'puxado', 'muito puxado', 'quase no limite', 'no limite'];

export function ModalTerminarTreino({ id }) {
  const treino = useLoja(aoVivo);
  const [esforco, setEsforco] = useState(null);
  const [notas, setNotas] = useState(treino?.notas ?? '');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  if (!treino) return <Modal id={id} titulo="Terminar o treino"><p className={modalInfo}>Nenhum treino em andamento.</p></Modal>;

  const series = seriesParaSalvar(treino);
  const total = treino.exercicios.reduce((t, e) => t + e.series.length, 0);
  const minutos = Math.max(1, Math.round((Date.now() - treino.inicio) / 60000));
  const volume = Math.round(series.filter(s => s.tipo !== 'aquecimento').reduce((t, s) => t + (s.carga ?? 0) * (s.reps ?? 0), 0));

  async function salvar() {
    setErro('');
    setSalvando(true);
    let sessao;
    try {
      sessao = await terminarTreino({ esforco, notas });
    } catch (falha) {
      setSalvando(false);
      return setErro(falha.codigo ? traduzirErro(falha) : falha.message || 'Não deu para salvar. O treino continua guardado neste aparelho.');
    }
    fecharModal(id);
    toast(`Treino salvo: ${series.length} ${series.length === 1 ? 'série' : 'séries'} em ${fmtDuracao(sessao.duracao_min)}. Bom trabalho.`);
    location.hash = `#/treinos/historico/sessao/${sessao.id}`;
    return undefined;
  }

  return (
    <Modal id={id} titulo="Terminar o treino" subtitulo={treino.nome} aoEnviar={salvar}
           rodape={<>
             <button type="button" className={cx(btn('fantasma'), 'mr-auto')} onClick={() => fecharModal(id)}>Voltar ao treino</button>
             <button type="submit" className={btn('primario')} disabled={salvando || !series.length}>{salvando ? 'Salvando…' : 'Salvar treino'}</button>
           </>}>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[[fmtDuracao(minutos), 'de treino'], [`${series.length} de ${total}`, 'séries feitas'], [volume ? `${fmtNumero(volume)} kg` : '—', 'de volume']].map(([v, r]) => (
          <div key={r} className="rounded-xl bg-superficie-2 px-2 py-3">
            <b className="block font-titulo text-2xl font-normal tabular-nums">{v}</b>
            <span className="text-xs text-texto-2">{r}</span>
          </div>
        ))}
      </div>
      {!series.length && <p className={modalInfo}>Nenhuma série marcada como feita. Marque as que você fez (o ✓ de cada linha) para poder salvar.</p>}
      {series.length > 0 && series.length < total && <p className="text-sm text-texto-2">Só as séries marcadas são salvas.</p>}
      <div className={campo}>
        <span className={campoRotulo}>Esforço <small>(opcional){esforco ? `: ${TEXTO_ESFORCO[esforco]}` : ''}</small></span>
        <Escolhas tamanho="sm" opcoes={ESFORCOS} valor={esforco} aoMudar={v => setEsforco(atual => (atual === v ? null : v))} rotulo="Esforço de 1 a 10" />
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Notas <small>(opcional)</small></span>
        <textarea className={cx(campoInput(), 'h-20 py-2')} value={notas} maxLength={1000} placeholder="Como foi?" onChange={e => setNotas(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

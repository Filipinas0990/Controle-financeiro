import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { treinos, salvarCheckin } from '../lib/treinos.js';
import { GRUPOS, MUSCULOS_DO_MAPA } from '../../../backend/src/compartilhado/treinos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { hojeIso } from '../lib/datas.js';
import { btn, cx, erro as classeErro } from '../estilos/classes.js';
import { MapaMuscular } from '../componentes/MapaMuscular.jsx';
import { Escolhas } from '../paginas/treinos/pecas.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: check-in de prontidão (uns 30 segundos)
 *
 *  Sono, energia, estresse (escala de 5) e o que dói (toque no corpo).
 *  Tudo opcional, mas pelo menos uma resposta. É dado de saúde: na
 *  primeira vez, só salva com a autorização marcada.
 * ------------------------------------------------------------------ */

const SONO = [[1, 'Muito ruim'], [2, 'Ruim'], [3, 'Ok'], [4, 'Bom'], [5, 'Ótimo']];
const ENERGIA = [[1, 'Muito baixa'], [2, 'Baixa'], [3, 'Normal'], [4, 'Alta'], [5, 'Muito alta']];
const ESTRESSE = [[1, 'Nenhum'], [2, 'Pouco'], [3, 'Médio'], [4, 'Alto'], [5, 'Muito alto']];

export function ModalCheckin({ id, checkin = null }) {
  const { preferencias } = useLoja(treinos);
  const [sono, setSono] = useState(checkin?.sono ?? null);
  const [energia, setEnergia] = useState(checkin?.energia ?? null);
  const [estresse, setEstresse] = useState(checkin?.estresse ?? null);
  const [dores, setDores] = useState(checkin?.dores ?? []);
  const [autorizo, setAutorizo] = useState(false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const jaAutorizou = !!preferencias.saude_autorizada_em;
  const alternar = v => setter => setter(atual => (atual === v ? null : v));
  const alternarDor = m => setDores(ds => (ds.includes(m) ? ds.filter(x => x !== m) : [...ds, m]));
  const respondeu = sono != null || energia != null || estresse != null || dores.length > 0;

  async function salvar() {
    setErro('');
    if (!respondeu) return setErro('Responda pelo menos uma pergunta (ou marque uma dor).');
    if (!jaAutorizou && !autorizo) return setErro('Marque a autorização para poder salvar.');
    setSalvando(true);
    try {
      await salvarCheckin(hojeIso(), { sono, energia, estresse, dores }, { autorizo: !jaAutorizou && autorizo });
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Check-in salvo. A prontidão de hoje está no painel.');
    return undefined;
  }

  return (
    <Modal id={id} titulo="Check-in de prontidão" subtitulo="Uns 30 segundos. Pule o que não quiser responder." tamanho="larga" aoEnviar={salvar}
           rodape={<>
             <button type="button" className={cx(btn('fantasma'), 'mr-auto')} onClick={() => fecharModal(id)}>Agora não</button>
             <button type="submit" className={btn('primario')} disabled={salvando || (!jaAutorizou && !autorizo)}>{salvando ? 'Salvando…' : 'Salvar e ver a prontidão'}</button>
           </>}>
      <Pergunta titulo="Como foi o sono?"><Escolhas tamanho="sm" opcoes={SONO} valor={sono} aoMudar={v => alternar(v)(setSono)} rotulo="Sono" /></Pergunta>
      <Pergunta titulo="Como está a energia?"><Escolhas tamanho="sm" opcoes={ENERGIA} valor={energia} aoMudar={v => alternar(v)(setEnergia)} rotulo="Energia" /></Pergunta>
      <Pergunta titulo="E o estresse?"><Escolhas tamanho="sm" opcoes={ESTRESSE} valor={estresse} aoMudar={v => alternar(v)(setEstresse)} rotulo="Estresse" /></Pergunta>
      <Pergunta titulo="Algo dói?" dica="Toque nos músculos que doem. Se nada dói, é só seguir: o gerador deixa de fora o que mexe com eles.">
        <div className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
          <MapaMuscular marcados={dores} tomMarcado="vermelho" aoTocar={alternarDor} className="mx-auto w-44 sm:w-full" />
          <div className="flex flex-col gap-2">
            <Escolhas multiplo tamanho="sm" tom="vermelho" opcoes={MUSCULOS_DO_MAPA.map(m => [m, GRUPOS[m]])} valor={dores} aoMudar={setDores} rotulo="Músculos que doem" />
            <span className="text-xs text-texto-3">{dores.length ? `${dores.length} ${dores.length === 1 ? 'músculo marcado' : 'músculos marcados'}` : 'Nenhum músculo marcado'}</span>
          </div>
        </div>
      </Pergunta>

      {jaAutorizou ? (
        <p className="text-xs text-texto-3">Você autorizou guardar estes dados de saúde. Para apagar tudo e tirar a autorização: Ajustes, Treinos.</p>
      ) : (
        <label className={cx(modalInfo, 'cursor-pointer flex-row items-start gap-3')}>
          <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-marca-600" checked={autorizo} onChange={e => setAutorizo(e.target.checked)} />
          <span>Autorizo o Kelmor a guardar estes dados de saúde (sono, energia, estresse e dores) para calcular a minha prontidão. Só eu vejo, e posso apagar tudo quando quiser em Ajustes, Treinos.</span>
        </label>
      )}
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

function Pergunta({ titulo, dica, children }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{titulo}{dica && <span className="mt-0.5 block text-xs font-normal text-texto-2">{dica}</span>}</legend>
      {children}
    </fieldset>
  );
}

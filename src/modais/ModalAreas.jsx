import { useState } from 'react';
import { salvarAreas, areasOcultas } from '../lib/areas.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, erro as classeErro } from '../estilos/classes.js';
import { EscolhaDeAreas } from '../componentes/EscolhaDeAreas.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela do primeiro acesso: a pessoa monta o próprio menu.
 *  Fechar sem salvar deixa tudo ligado (quem abriu passa aoFechar).
 * ------------------------------------------------------------------ */

export function ModalAreas({ id }) {
  const [ocultas, setOcultas] = useState(areasOcultas);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    setSalvando(true);
    try {
      await salvarAreas(ocultas);
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Menu pronto. Dá para mudar quando quiser em Ajustes → Menu.');
    return undefined;
  }

  return (
    <Modal id={id} titulo="Monte o seu menu" subtitulo="Ligue as áreas que você vai usar. Dá para mudar depois em Ajustes." aoEnviar={salvar}
           rodape={<>
             <button type="button" className={btn('fantasma')} onClick={() => fecharModal(id)} disabled={salvando}>Deixar tudo ligado</button>
             <button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
           </>}>
      <EscolhaDeAreas ocultas={ocultas} aoMudar={setOcultas} />
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

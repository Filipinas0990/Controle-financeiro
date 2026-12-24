import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { btn } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/** O token do PDV aparece uma vez só: o servidor guarda apenas o hash. */
export function ModalToken({ id, nome, token }) {
  const copiar = () => navigator.clipboard.writeText(token).then(() => toast('Token copiado.'), () => toast('Selecione o token e copie à mão.', 'aviso'));
  return (
    <Modal id={id} titulo="Copie o token agora" subtitulo={nome} rodape={<>
      <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Já copiei</button>
      <button type="button" className={btn('primario')} data-foco onClick={copiar}><Icone nome="copiar" />Copiar token</button>
    </>}>
      <code className="block rounded-xl border border-borda bg-fundo-2 p-3.5 font-mono text-sm break-all select-all">{token}</code>
      <div className={modalInfo}><span><b>Ele não aparece de novo.</b> Cole no seu PDV ou entregue a quem cuida dele. Se perder, gere outro: o antigo para de valer.</span></div>
    </Modal>
  );
}

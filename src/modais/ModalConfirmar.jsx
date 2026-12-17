import { fecharModal } from '../lib/modais.js';
import { btn } from '../estilos/classes.js';
import { Modal } from './Modal.jsx';

/** Janela de confirmação aberta por confirmar() em lib/modais.js. */
export function ModalConfirmar({ id, titulo, mensagem, botao, perigo, aoConfirmar }) {
  return (
    <Modal
      id={id}
      titulo={titulo}
      descricao={mensagem}
      tamanho="estreita"
      papel="alertdialog"
      semTopo
      rodape={<>
        <button type="button" className={btn('secundario')} data-foco onClick={() => fecharModal(id)}>Cancelar</button>
        <button type="button" className={btn(perigo ? 'perigo' : 'primario')} onClick={() => { aoConfirmar(); fecharModal(id); }}>
          {botao}
        </button>
      </>}
    />
  );
}

import { useState } from 'react';
import { criarCartoes, lerCartoesDeTexto } from '../lib/estudos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: importar cartões colando texto
 *
 *  Uma linha por cartão: frente e verso separados por tabulação (copiar
 *  duas colunas da planilha já vem assim), ponto e vírgula ou " | ".
 *  Sobe de 200 em 200 (o limite de cada envio da API).
 * ------------------------------------------------------------------ */

const LOTE = 200;

export function ModalImportarCartoes({ id, baralhoId, aoImportar }) {
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { cartoes, ignoradas } = lerCartoesDeTexto(texto);

  async function importar() {
    setErro('');
    if (!cartoes.length) return setErro('Nenhuma linha com frente e verso. Separe com tabulação, ; ou |.');
    setEnviando(true);
    let feitos = 0;
    try {
      for (let i = 0; i < cartoes.length; i += LOTE) {
        const criados = await criarCartoes(baralhoId, cartoes.slice(i, i + LOTE));
        feitos += criados.length;
        aoImportar?.(criados);
      }
    } catch (falha) {
      setEnviando(false);
      return setErro(`${feitos ? `${feitos} entraram; o resto não. ` : ''}${traduzirErro(falha)}`);
    }
    fecharModal(id);
    toast(`${feitos} ${feitos === 1 ? 'cartão importado' : 'cartões importados'}.`);
    return undefined;
  }

  return (
    <Modal id={id} titulo="Importar cartões" subtitulo="Cole da planilha ou de um texto: uma linha por cartão" aoEnviar={importar}
           rodape={<button type="submit" className={btn('primario')} disabled={enviando || !cartoes.length}>
             {enviando ? 'Importando…' : cartoes.length ? `Importar ${cartoes.length}` : 'Importar'}
           </button>}>
      <label className={campo}>
        <span className={campoRotulo}>Frente e verso por linha</span>
        <textarea className={cx(campoInput(), 'h-56 py-2 font-mono text-sm')} value={texto} autoFocus spellCheck={false}
                  placeholder={'Capital da Austrália; Camberra\nH2O; Água\nArt. 5º da CF | Direitos e garantias fundamentais'}
                  onChange={e => setTexto(e.target.value)} />
      </label>
      <p className="text-xs text-texto-2">
        {texto.trim()
          ? `${cartoes.length} ${cartoes.length === 1 ? 'cartão pronto' : 'cartões prontos'}${ignoradas ? `, ${ignoradas} ${ignoradas === 1 ? 'linha ignorada' : 'linhas ignoradas'} (sem separador, frente ou verso)` : ''}.`
          : 'Na planilha: selecione as duas colunas, copie e cole aqui.'}
      </p>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

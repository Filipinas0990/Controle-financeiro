import { useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { categoriasDe } from '../lib/categorias.js';
import { db } from '../lib/db.js';
import { fecharModal } from '../lib/modais.js';
import { plural } from '../lib/formato.js';
import { traduzirErro } from '../lib/erros.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoRotulo, erro as classeErro } from '../estilos/classes.js';
import { Seletor } from '../componentes/Seletor.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: apagar uma categoria criada
 *
 *  Com lançamentos, a pessoa escolhe para onde eles vão (padrão: Outros).
 *  O servidor move os lançamentos, tira o limite e apaga, tudo ou nada.
 * ------------------------------------------------------------------ */

export function ModalApagarCategoria({ id, tipo, codigo }) {
  const estado = useEstado();
  const contexto = estado.contexto;
  const categoria = categoriasDe(contexto, tipo, { escondidas: true }).find(c => c.id === codigo);
  const destinos = categoriasDe(contexto, tipo).filter(c => c.id !== codigo);
  const [destino, setDestino] = useState(destinos.some(c => c.id === 'outros') ? 'outros' : '');
  const [erro, setErro] = useState('');
  const [apagando, setApagando] = useState(false);

  if (!categoria) {
    return (
      <Modal id={id} titulo="Categoria não encontrada" tamanho="estreita">
        <p className="pb-4 text-md text-texto-2">Ela pode ter sido apagada em outra aba ou aparelho.</p>
      </Modal>
    );
  }

  // Todos com o código (um lançamento pode ter trocado de tipo); os do outro tipo ficam sem categoria.
  const lancamentos = estado.transacoes.filter(t => t.categoria === codigo).length;
  const temLimite = estado.limites.some(l => l.categoria === codigo && l.valor != null);
  const nomeDestino = destino ? destinos.find(c => c.id === destino)?.rotulo : 'Sem categoria';

  async function apagar() {
    setErro('');
    setApagando(true);
    try {
      const { movidos } = await db.apagarCategoria(tipo, codigo, destino);
      fecharModal(id);
      toast(movidos
        ? `"${categoria.rotulo}" apagada. ${plural(movidos, 'lançamento foi', 'lançamentos foram')} para ${nomeDestino}.`
        : `"${categoria.rotulo}" apagada.`);
    } catch (falha) {
      setApagando(false);
      setErro(traduzirErro(falha));
    }
  }

  return (
    <Modal
      id={id} titulo={`Apagar "${categoria.rotulo}"?`} tamanho="estreita" papel="alertdialog" semTopo
      descricao={lancamentos
        ? `${plural(lancamentos, 'lançamento está', 'lançamentos estão')} nesta categoria. Escolha para onde ${lancamentos === 1 ? 'ele vai' : 'eles vão'}.`
        : 'Nenhum lançamento usa esta categoria.'}
      rodape={<>
        <button type="button" className={btn('secundario')} data-foco onClick={() => fecharModal(id)} disabled={apagando}>Cancelar</button>
        <button type="button" className={btn('perigo')} onClick={apagar} disabled={apagando}>
          {apagando ? 'Apagando…' : 'Apagar'}
        </button>
      </>}
    >
      {lancamentos > 0 && (
        <label className={campo}>
          <span className={campoRotulo}>Mover os lançamentos para</span>
          <Seletor tamanho="campo" value={destino} onChange={e => setDestino(e.target.value)}>
            {destinos.map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
            <option value="">Sem categoria</option>
          </Seletor>
        </label>
      )}
      {temLimite && (
        <p className="text-sm text-texto-2">O limite de gastos de "{categoria.rotulo}" também será removido.</p>
      )}
      {erro && <p className={classeErro} role="alert">{erro}</p>}
    </Modal>
  );
}

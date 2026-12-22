import { valorEfetivo } from '../lib/calculos.js';
import { fmt, plural } from '../lib/formato.js';
import { LinhaTransacao } from '../componentes/LinhaTransacao.jsx';
import { Modal, modalRecado } from './Modal.jsx';

/** Janela: lançamentos de uma descrição (clique nas maiores despesas dos relatórios). */
export function ModalLancamentos({ id, lista }) {
  const total = lista.reduce((a, t) => a + valorEfetivo(t), 0);
  return (
    <Modal id={id} titulo={lista[0]?.descricao || 'Lançamentos'} tamanho="larga" corpo="lista">
      {lista.length ? (
        <>
          <p className="pb-2 text-sm text-texto-2">{plural(lista.length, 'lançamento', 'lançamentos')} no período · {fmt(total)}</p>
          <ul className="flex flex-col">{lista.map(t => <LinhaTransacao key={t.id} t={t} acoes={false} />)}</ul>
        </>
      ) : <p className={modalRecado}>Nenhum lançamento encontrado.</p>}
    </Modal>
  );
}

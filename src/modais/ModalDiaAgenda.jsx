import { useEstado } from '../hooks/useEstado.js';
import { GRUPOS, OPCOES_REPETIR, itensDaAgenda, filtrarItens } from '../lib/agenda.js';
import { abrirItem, alternarConcluido } from '../lib/acoes-agenda.js';
import { alternarStatus } from '../lib/acoes.js';
import { infoCategoria } from '../lib/categorias.js';
import { fmt, plural, capitalizar } from '../lib/formato.js';
import { dataLonga, deIso } from '../lib/datas.js';
import { abrirModal, fecharModal } from '../lib/modais.js';
import { btn, cx, iconeBtn } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal, modalRecado } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: tudo o que está marcado num dia da agenda
 *
 *  Abre pelo "+N mais" do calendário e, no celular (onde o calendário
 *  só mostra pontinhos), ao tocar num dia.
 * ------------------------------------------------------------------ */

function detalheDe(item, contexto) {
  if (item.origem === 'compromisso') {
    const c = item.compromisso;
    const repete = c.repetir !== 'nao' && OPCOES_REPETIR.find(o => o.id === c.repetir)?.rotulo;
    return [item.hora || 'Dia todo', c.local, repete].filter(Boolean).join(' · ');
  }
  const t = item.transacao;
  const entrada = t.tipo === 'entrada';
  const situacao = item.concluido ? (entrada ? 'Recebido' : 'Pago') : (entrada ? 'A receber' : 'A pagar');
  const categoria = t.categoria ? infoCategoria(t.categoria, contexto, t.tipo).rotulo : null;
  return [situacao, categoria].filter(Boolean).join(' · ');
}

function Linha({ item, contexto }) {
  const g = GRUPOS[item.grupo];
  const transacao = item.origem === 'transacao';
  const rotuloAlternar = item.concluido
    ? (transacao ? 'Voltar para pendente' : 'Reabrir')
    : (transacao ? (item.transacao.tipo === 'entrada' ? 'Marcar como recebido' : 'Marcar como pago') : 'Marcar como concluído');

  return (
    <li className="flex items-center gap-2 border-b border-borda/70 py-2.5 last:border-b-0">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg bg-transparent py-1 pr-1 text-left cursor-pointer"
        onClick={() => abrirItem(item)}
      >
        <span className={cx('size-2.5 shrink-0 rounded-full', g.ponto)} aria-hidden="true" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={cx('truncate text-md font-semibold', item.concluido && 'text-texto-3 line-through')}>{item.titulo}</span>
          <span className="truncate text-xs text-texto-2">{detalheDe(item, contexto)}</span>
        </span>
      </button>
      {item.valor != null && (
        <span className={cx('shrink-0 text-sm font-bold tabular-nums', item.concluido && 'text-texto-3')}>{fmt(item.valor)}</span>
      )}
      <button
        type="button"
        className={iconeBtn(item.concluido ? 'padrao' : 'confirmar', { tamanho: 'sm' })}
        title={rotuloAlternar}
        aria-label={`${rotuloAlternar}: ${item.titulo}`}
        onClick={() => (transacao ? alternarStatus(item.transacao) : alternarConcluido(item.compromisso, item.data))}
      >
        <Icone nome={item.concluido ? 'historico' : 'check'} />
      </button>
    </li>
  );
}

export function ModalDiaAgenda({ id, data }) {
  const { filtrosAgenda, contexto } = useEstado();
  const todos = itensDaAgenda(data, data);
  const itens = filtrarItens(todos, filtrosAgenda);
  const escondidos = todos.length - itens.length;

  return (
    <Modal
      id={id}
      titulo={capitalizar(dataLonga(data))}
      subtitulo={String(deIso(data).getFullYear())}
      corpo="lista"
      rodape={<>
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Fechar</button>
        <button type="button" className={btn('marca')} onClick={() => abrirModal('compromisso', { data })}>
          <Icone nome="mais" /> Novo compromisso
        </button>
      </>}
    >
      {itens.length
        ? <ul>{itens.map(item => <Linha key={item.chave} item={item} contexto={contexto} />)}</ul>
        : <p className={modalRecado}>Nada marcado para este dia.</p>}
      {escondidos > 0 && (
        <p className="pt-2 text-xs text-texto-3">
          {plural(escondidos, 'item escondido', 'itens escondidos')} pelos filtros da agenda.
        </p>
      )}
    </Modal>
  );
}

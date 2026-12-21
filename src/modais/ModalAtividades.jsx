import { useEffect, useState } from 'react';
import { db } from '../lib/db.js';
import { fmt, capitalizar } from '../lib/formato.js';
import { rotuloMes } from '../lib/datas.js';
import { traduzirErro } from '../lib/erros.js';
import { cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal, modalRecado } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: atividades do mês (o que foi adicionado, editado, removido…)
 * ------------------------------------------------------------------ */

const ICONE_ACAO = { adicionou: 'mais', removeu: 'lixeira', editou: 'editar', abateu: 'abater' };

const TOM_ACAO = {
  adicionou: 'bg-marca-100 text-marca-700',
  removeu:   'bg-vermelho-100 text-vermelho-700',
  abateu:    'bg-amarelo-100 text-amarelo-700',
  editou:    'bg-azul-100 text-azul-700',
};

export function ModalAtividades({ id, chave, contexto }) {
  const [logs, setLogs] = useState(null);   // null = carregando
  const [erro, setErro] = useState('');

  useEffect(() => {
    let ativo = true;
    db.listarLogs(chave, contexto)
      .then(lista => { if (ativo) setLogs(lista); })
      .catch(falha => { if (ativo) setErro(traduzirErro(falha)); });
    return () => { ativo = false; };
  }, [chave, contexto]);

  let conteudo;
  if (erro)               conteudo = <p className={modalRecado}>{erro}</p>;
  else if (!logs)         conteudo = <p className={modalRecado}>Carregando…</p>;
  else if (!logs.length)  conteudo = <p className={modalRecado}>Nenhuma atividade registrada neste mês.</p>;
  else conteudo = logs.map(log => <ItemLog key={log.id} log={log} />);

  return (
    <Modal id={id} titulo={`Atividades · ${rotuloMes(chave)}`} tamanho="larga" corpo="lista">
      {conteudo}
    </Modal>
  );
}

function ItemLog({ log }) {
  const quando = new Date(log.criado_em);
  const data = quando.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="flex gap-3 border-b border-borda py-3 last:border-b-0">
      <span className={cx('grid size-8 shrink-0 place-items-center rounded-chip [&_svg]:size-4', TOM_ACAO[log.acao] || 'bg-superficie-2 text-texto-2')}>
        <Icone nome={ICONE_ACAO[log.acao] || 'historico'} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5 text-sm">
        <span>{capitalizar(log.acao)} <strong>{log.descricao}</strong>{log.valor ? ` · ${fmt(log.valor)}` : ''}</span>
        {log.extra && <small className="text-texto-2">{log.extra}</small>}
        <time className="font-mono text-2xs text-texto-3" dateTime={log.criado_em}>{data} às {hora}</time>
      </div>
    </div>
  );
}

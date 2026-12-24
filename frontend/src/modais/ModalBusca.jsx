import { useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { doContexto, ordenarPorData, valorEfetivo } from '../lib/calculos.js';
import { itensVisiveis } from '../lib/areas.js';
import { navegar } from '../lib/acoes.js';
import { abrirModal, fecharModal } from '../lib/modais.js';
import { fmt, semAcento } from '../lib/formato.js';
import { dataCurta } from '../lib/datas.js';
import { cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal } from './Modal.jsx';

/* Busca do topo (Ctrl K): páginas e lançamentos. Setas escolhem, Enter abre. */

const simples = t => semAcento(t).toLowerCase();

export function ModalBusca({ id }) {
  useEstado();
  const [texto, setTexto] = useState('');
  const [foco, setFoco] = useState(0);
  const termo = simples(texto.trim());

  const paginas = [...itensVisiveis(), { id: 'ajustes', rotulo: 'Ajustes' }]
    .filter(p => simples(p.rotulo).includes(termo))
    .map(p => ({ chave: p.id, icone: p.icone || p.id, titulo: p.rotulo, abrir: () => navegar(p.id) }));
  const lancamentos = termo.length < 2 ? [] : ordenarPorData(doContexto().filter(t => simples(t.descricao).includes(termo))).slice(0, 8)
    .map(t => ({
      chave: t.id, icone: t.tipo === 'entrada' ? 'seta-entrada' : 'seta-saida', titulo: t.descricao,
      sub: `${dataCurta(t.dataEf)} · ${fmt(valorEfetivo(t))}`,
      abrir: () => (t.origem === 'vendas' ? navegar('vendas') : abrirModal('transacao', { t })),
    }));
  const itens = [...paginas, ...lancamentos];
  const atual = Math.min(foco, itens.length - 1);

  const abrir = (item) => { fecharModal(id); item?.abrir(); };
  function aoTeclar(e) {
    const passo = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!passo || !itens.length) return;
    e.preventDefault();
    setFoco((atual + passo + itens.length) % itens.length);
  }

  return (
    <Modal id={id} titulo="Buscar" corpo="lista" aoEnviar={() => itens.length && abrir(itens[atual])}>
      <input className="h-11 w-full rounded-[10px] border border-borda bg-fundo-2 px-3.5 text-base placeholder:text-texto-3 focus:border-marca-600 focus:outline-none"
             data-foco value={texto} placeholder="Página ou lançamento" aria-label="Buscar" autoComplete="off"
             role="combobox" aria-expanded="true" aria-controls="busca-itens" aria-activedescendant={itens[atual] ? `busca-${itens[atual].chave}` : undefined}
             onKeyDown={aoTeclar} onChange={e => { setTexto(e.target.value); setFoco(0); }} />
      <ul id="busca-itens" role="listbox" className="mt-3 flex max-h-[50dvh] flex-col overflow-y-auto">
        {itens.map((item, i) => (
          <li key={item.chave} id={`busca-${item.chave}`} role="option" aria-selected={i === atual}
              className={cx('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm', i === atual ? 'bg-marca-100 text-marca-900' : 'text-texto')}
              onMouseEnter={() => setFoco(i)} onClick={() => abrir(item)}>
            <Icone nome={item.icone} />
            <span className="min-w-0 flex-1 truncate font-medium">{item.titulo}</span>
            {item.sub && <span className="shrink-0 text-xs text-texto-2 tabular-nums">{item.sub}</span>}
          </li>
        ))}
      </ul>
      {!itens.length && <p className="px-3 py-6 text-center text-sm text-texto-2">Nada encontrado.</p>}
    </Modal>
  );
}

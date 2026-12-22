import { useEffect } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { estudos, carregarEstudos } from '../../lib/estudos.js';
import { abrirModal } from '../../lib/modais.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, erro as classeErro } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Bloco } from './pecas.jsx';

/* Aba Estudos (#/ajustes/estudos): tempos do foco e metas do dia (a mesma janela de Estudos). */

export function AbaEstudos() {
  const dados = useLoja(estudos);
  useEffect(() => { carregarEstudos(); }, []);

  if (dados.situacao === 'erro') {
    return <div className="flex flex-col items-start gap-3">
      <p className={classeErro} role="alert">{traduzirErro(dados.erro)}</p>
      <button type="button" className={btn('secundario')} onClick={() => carregarEstudos({ forcar: true })}>Tentar de novo</button>
    </div>;
  }
  if (dados.situacao !== 'pronto') return <p className="py-6 text-md text-texto-2">Carregando…</p>;

  const p = dados.preferencias;
  const itens = [
    ['Foco', `${p.foco_min} min`],
    ['Pausa', `${p.pausa_min} min`],
    ['Estudo por dia', `${p.meta_min} min`],
    ['Revisão por dia', `${p.meta_cartoes} cartões`],
  ];

  return (
    <Bloco
      titulo="Foco e metas do dia"
      descricao="O timer de foco usa estes tempos, e os anéis do Resumo usam as metas."
      acao={<button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('metas-estudo')}><Icone nome="editar" />Alterar</button>}
    >
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {itens.map(([rotulo, valor]) => (
          <div key={rotulo} className="rounded-xl bg-superficie-2 px-3.5 py-3">
            <dt className="text-xs text-texto-2">{rotulo}</dt>
            <dd className="mt-0.5 text-md font-semibold tabular-nums">{valor}</dd>
          </div>
        ))}
      </dl>
    </Bloco>
  );
}

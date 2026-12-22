import { useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { cx } from '../../estilos/classes.js';
import { metasDoContexto } from '../../lib/metas.js';
import { CartaoMeta } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Concluídas e arquivadas: o número fica guardado como estava ao
 *  fechar. Pelo menu ··· dá para reabrir (se houver vaga) ou apagar.
 * ------------------------------------------------------------------ */

export function Arquivadas({ ctx }) {
  const estado = useEstado();
  const [qual, setQual] = useState('concluida');
  const doCtx = metasDoContexto(estado.metas, ctx);
  const conta = { concluida: doCtx.filter(m => m.estado === 'concluida').length, arquivada: doCtx.filter(m => m.estado === 'arquivada').length };
  const lista = doCtx.filter(m => m.estado === qual)
    .sort((a, b) => String(b.fechada_em ?? b.atualizado_em).localeCompare(String(a.fechada_em ?? a.atualizado_em)));

  return (
    <div className="flex flex-col gap-4">
      <header className="min-w-0">
        <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] text-texto sm:text-[30px]">Arquivadas</h1>
        <p className="mt-1 text-sm text-texto-2 max-sm:hidden">As conquistas e o que ficou para depois. Não contam no limite de metas abertas.</p>
      </header>
      <div className="flex self-start rounded-xl border border-borda bg-superficie-2 p-0.75" role="tablist" aria-label="Quais">
        {[['concluida', 'Concluídas'], ['arquivada', 'Arquivadas']].map(([v, r]) => (
          <button key={v} type="button" role="tab" aria-selected={qual === v} onClick={() => setQual(v)}
                  className={cx('flex h-7.5 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors',
                    qual === v ? 'bg-superficie text-texto shadow-opcao' : 'text-texto-2 hover:text-texto')}>
            {r}<span className="text-texto-3">{conta[v]}</span>
          </button>
        ))}
      </div>
      {lista.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">
          {lista.map(m => <CartaoMeta key={m.id} meta={m} />)}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-borda px-4 py-10 text-center text-sm text-texto-2">
          {qual === 'concluida' ? 'Quando concluir uma meta, ela fica guardada aqui.' : 'Nada arquivado. Arquivar tira a meta da frente sem apagar.'}
        </p>
      )}
    </div>
  );
}

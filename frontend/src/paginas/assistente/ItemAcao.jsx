import { ACOES, descreverAcao } from '../../../../backend/src/compartilhado/acoes.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';

/* ------------------------------------------------------------------ *
 *  Linha de uma ação no cartão do assistente: tarefa, compromisso,
 *  treino, estudo ou número de meta. Só dá para marcar e desmarcar;
 *  para mudar algo, é pedir a correção na conversa ("é às 15h").
 * ------------------------------------------------------------------ */

const ROTULO = { tarefa: 'Tarefa', compromisso: 'Agenda', treino: 'Treino', estudo: 'Estudo', meta: 'Meta' };

export function ItemAcao({ item, comCaixa = true, travado = false, aoMarcar }) {
  const { titulo, detalhes } = descreverAcao(item);
  const apagado = !travado && comCaixa && !item.marcado;
  return (
    <li className={cx('flex items-start gap-3 border-b border-borda py-3 transition-opacity last:border-b-0', apagado && 'opacity-55')}>
      {comCaixa && !travado && (
        <input
          type="checkbox" className="mt-2 size-4.5 shrink-0 cursor-pointer accent-marca-600"
          checked={!!item.marcado} onChange={e => aoMarcar(e.target.checked)} aria-label={`Salvar ${titulo}`}
        />
      )}
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-marca-50 text-marca-700 [&_svg]:size-4.5">
        <Icone nome={ACOES[item.acao].icone} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-2xs font-bold tracking-wider text-texto-3 uppercase">{ROTULO[item.acao]}</span>
        <span className="text-md leading-snug font-semibold break-words">{titulo}</span>
        {detalhes.length > 0 && (
          <span className="flex flex-wrap gap-1.5">
            {detalhes.map(d => <span key={d} className="rounded-md bg-superficie-2 px-1.75 py-0.5 text-xs text-texto-2">{d}</span>)}
          </span>
        )}
      </div>
    </li>
  );
}

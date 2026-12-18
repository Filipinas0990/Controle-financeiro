import { useEstado } from '../../hooks/useEstado.js';
import { itensDaAgenda, filtrarItens, diasDaGrade } from '../../lib/agenda.js';
import { mudarMes, irParaMesAtual } from '../../lib/acoes.js';
import { abrirModal } from '../../lib/modais.js';
import { inicioDoMesIso, rotuloMes } from '../../lib/datas.js';
import { btn, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { BarraRapida } from './BarraRapida.jsx';
import { FiltrosAgenda } from './FiltrosAgenda.jsx';
import { ResumoAgenda } from './ResumoAgenda.jsx';
import { Calendario } from './Calendario.jsx';

/* ------------------------------------------------------------------ *
 *  Agenda
 *
 *  Compromissos e lançamentos com data no calendário do mês. A lógica
 *  (repetições, grupos, "adicionar rápido") fica em lib/agenda.js.
 * ------------------------------------------------------------------ */

export function Agenda() {
  const { mesSel: c, filtrosAgenda } = useEstado();
  const dias = diasDaGrade(c);
  const todos = itensDaAgenda(dias[0], dias.at(-1));
  const inicioMes = inicioDoMesIso(c);
  const fimMes = inicioDoMesIso(c + 1);
  const doMes = todos.filter(i => i.data >= inicioMes && i.data < fimMes);

  return (
    <section className="flex flex-col gap-5 rounded-3xl border border-borda/80 bg-superficie p-4 shadow-card [print-color-adjust:exact] sm:gap-6 sm:p-6 lg:p-7 print:border-0 print:p-0 print:shadow-none">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <h1 className="text-titulo font-extrabold leading-tight tracking-tighter">Agenda</h1>
        <div className="flex items-center gap-1.5">
          <button className={cx(iconeBtn('padrao', { tamanho: 'sm' }), 'print:hidden')} onClick={() => mudarMes(-1)} aria-label="Mês anterior">
            <Icone nome="chev-esq" />
          </button>
          <button
            className="min-w-40 rounded-md bg-transparent px-2 py-1 text-center text-xl font-semibold cursor-pointer hover:bg-superficie-2"
            onClick={irParaMesAtual}
            title="Voltar para o mês atual"
          >
            {rotuloMes(c)}
          </button>
          <button className={cx(iconeBtn('padrao', { tamanho: 'sm' }), 'print:hidden')} onClick={() => mudarMes(1)} aria-label="Próximo mês">
            <Icone nome="chev-dir" />
          </button>
        </div>
        <button className={cx(btn('marca', { tamanho: 'grande' }), 'ml-auto print:hidden max-sm:w-full')} onClick={() => abrirModal('compromisso')}>
          Novo compromisso
        </button>
      </header>

      <BarraRapida />
      <FiltrosAgenda itensDoMes={doMes} />
      <ResumoAgenda c={c} itensDoMes={doMes} />
      <Calendario c={c} dias={dias} itens={filtrarItens(todos, filtrosAgenda)} />
    </section>
  );
}

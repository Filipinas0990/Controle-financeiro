import { cx } from '../../estilos/classes.js';
import { rel, mudarRel, ESCALAS, escalasDisponiveis, escalaEfetiva, intervalos } from './periodo.js';
import { fluxoPorIntervalo, num } from './dados.js';
import { AcoesExportar, CaixaNaoPagas, Escalas } from './pecas.jsx';
import { BarrasFluxo, Legenda } from './BarrasFluxo.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Entradas x Saídas: colunas por dia, semana ou mês, o saldo e a
 *  tabela com os mesmos números
 * ------------------------------------------------------------------ */

const OPCOES = [...ESCALAS, ['acumulado', 'acumulado']];

export function AbaFluxo({ p, lista }) {
  const acumulado = rel.escalaFluxo === 'acumulado';
  const escala = acumulado ? 'acumulado' : escalaEfetiva(rel.escalaFluxo, p);
  const linhas = fluxoPorIntervalo(lista, intervalos(p, escalaEfetiva(acumulado ? 'dia' : escala, p)), acumulado);

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-bold">Entradas x Saídas</h2>
        <AcoesExportar />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-14 gap-y-4 print:hidden">
        <Escalas
          opcoes={OPCOES} valor={escala} disponiveis={{ ...escalasDisponiveis(p), acumulado: true }}
          aoMudar={e => mudarRel({ escalaFluxo: e })}
        />
        <CaixaNaoPagas />
      </div>

      <div className="mt-10 flex flex-col gap-4">
        <Legenda />
        <BarrasFluxo linhas={linhas} />
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-140 text-md">
          <thead>
            <tr className="border-b border-borda text-sm text-texto-2 [&>th]:px-1 [&>th]:pb-3 [&>th]:font-medium">
              <th><span className="sr-only">Período</span></th>
              <th className="text-right">Entradas</th>
              <th className="text-right">Saídas</th>
              <th className="text-right">Resultado</th>
              <th className="text-right">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(l => (
              <tr key={l.de} className="border-b border-borda [&>td]:px-1 [&>td]:py-2.5">
                <td className="text-center text-texto-2">{l.longo}</td>
                <Valor v={l.entradas} />
                <Valor v={l.saidas} />
                <Valor v={l.resultado} />
                <Valor v={l.saldo} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Valor({ v }) {
  const zero = Math.abs(v) < 0.005;
  return (
    <td className={cx('text-right tabular-nums', zero ? 'text-texto-3/70' : v < 0 ? 'text-vermelho-600' : 'text-texto')}>
      {num(v)}
    </td>
  );
}

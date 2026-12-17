import { useEstado } from '../../hooks/useEstado.js';
import { mudarPeriodoRelatorio } from '../../lib/acoes.js';
import { btn, card, cx, grade } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Filtro } from '../../componentes/Filtro.jsx';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { BarraContexto } from '../../componentes/BarraContexto.jsx';
import { EstadoVazio } from '../../componentes/EstadoVazio.jsx';
import { todosOsMeses, recortar, agregar } from './dados.js';
import { exportarCsv } from './csv.js';
import { Resumo } from './Resumo.jsx';
import { Regra } from './Regra.jsx';
import { EntradasSaidas } from './EntradasSaidas.jsx';
import { Resultado } from './Resultado.jsx';
import { SaldoAcumulado } from './SaldoAcumulado.jsx';
import { DespesasPorCategoria } from './DespesasPorCategoria.jsx';
import { MaioresDespesas } from './MaioresDespesas.jsx';

const PERIODOS = [[6, '6 meses'], [12, '12 meses'], [0, 'Tudo']];

export function Relatorios() {
  const { periodoRel } = useEstado();
  const todos = todosOsMeses();
  const { atual, anterior } = recortar(todos);

  const periodos = (
    <div className="flex flex-wrap items-center gap-1.5 py-2" role="group" aria-label="Período">
      {PERIODOS.map(([v, rotulo]) => (
        <Filtro key={v} ativo={periodoRel === v} rotulo={rotulo} onClick={() => mudarPeriodoRelatorio(v)} />
      ))}
      <button className={cx(btn('secundario', { tamanho: 'sm' }), 'ml-1.5')} onClick={exportarCsv}><Icone nome="download" />Exportar CSV</button>
    </div>
  );

  const topo = (
    <>
      <CabecalhoPagina eyebrow="Relatórios" titulo="Sua história financeira." sub="Compare meses, veja tendências e exporte seus dados." acao={false} />
      <BarraContexto direita={periodos} />
    </>
  );

  if (!todos.length) {
    return (
      <>
        {topo}
        <section className={card()}>
          <EstadoVazio
            titulo="Ainda não há o que comparar"
            texto="Os relatórios usam receitas e despesas pagas. Lance algumas e volte aqui."
            botao="Nova transação"
          />
        </section>
      </>
    );
  }

  const a = agregar(atual);
  const ant = anterior.some(m => m.entradas || m.saidas) ? agregar(anterior) : null;

  return (
    <>
      {topo}
      <Resumo a={a} ant={ant} />
      <Regra meses={atual} />
      <div className={grade.metade}>
        <EntradasSaidas meses={atual} />
        <Resultado meses={atual} />
      </div>
      <SaldoAcumulado meses={atual} />
      <div className={grade.metade}>
        <DespesasPorCategoria meses={atual} />
        <MaioresDespesas meses={atual} />
      </div>
      <p className="text-center text-xs text-texto-3">by Laura — tentando não falir desde 2024 💅</p>
    </>
  );
}

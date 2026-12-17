import { doMes, valorEfetivo, metaDoMes } from '../../lib/calculos.js';
import { COR_DESPESA } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { rotuloMes, nomeMes, mesCurto, chaveHoje, diasNoMes, diaDoIso } from '../../lib/datas.js';
import { card } from '../../estilos/classes.js';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { Legenda } from '../../graficos/Legenda.jsx';
import { LinhaDica } from '../../graficos/Dica.jsx';
import { GraficoLinhas } from '../../graficos/GraficoLinhas.jsx';
import { graficoVazio } from '../../graficos/classes.js';

/* ------------------------------------------------------------------ *
 *  Ritmo de gastos do mês
 *  A linha tracejada é o ritmo que fecharia o mês exatamente na renda.
 * ------------------------------------------------------------------ */

const COR_REFERENCIA = '#8a958f';

function Numeros({ itens }) {
  return (
    // Celular: dois por linha (o último ocupa a linha se sobrar sozinho), em vez de um embaixo do outro.
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] sm:gap-3 max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
      {itens.filter(Boolean).map(([rotulo, valor]) => (
        <div key={rotulo} className="flex min-w-0 flex-col gap-1 rounded-xl bg-superficie-2 px-3.5 py-3 sm:px-4 sm:py-3.5">
          <span className="text-xs text-texto-2">{rotulo}</span>
          <strong className="text-lg font-extrabold tracking-tight tabular-nums sm:text-xl">{valor}</strong>
        </div>
      ))}
    </div>
  );
}

export function CardRitmo({ c, r }) {
  const hoje = chaveHoje();
  const mes = nomeMes(c).toLowerCase();
  const topo = sub => <TopoCard titulo={`Ritmo de gastos · ${nomeMes(c)}`} sub={sub} />;

  if (c > hoje) {
    return (
      <section className={card()}>
        {topo('Mês que ainda não começou')}
        <Numeros itens={[
          ['Receitas lançadas', fmt(r.receitasTotal)],
          ['Despesas lançadas', fmt(r.despesasTotal)],
          ['Saldo previsto', fmt(r.saldoPrevisto)],
        ]} />
      </section>
    );
  }

  const dias = diasNoMes(c);
  const ultimoDia = c === hoje ? new Date().getDate() : dias;
  const porDia = new Array(dias).fill(0);
  doMes(c).filter(t => t.tipo === 'saida' && t.status === 'pago')
    .forEach(t => { porDia[diaDoIso(t.dataEf) - 1] += valorEfetivo(t); });
  let soma = 0;
  const acumulado = porDia.map((v, i) => (i < ultimoDia ? +(soma += v).toFixed(2) : null));

  if (!soma) {
    return (
      <section className={card()}>
        {topo('Despesas pagas, acumuladas dia a dia')}
        <p className={graficoVazio}>Nenhuma despesa paga em {mes} ainda.</p>
      </section>
    );
  }

  const base = metaDoMes(c) || r.receitasTotal;
  const ideal = base > 0 ? porDia.map((_, i) => +((base / dias) * (i + 1)).toFixed(2)) : null;
  const acima = ideal && soma > ideal[ultimoDia - 1];
  const ritmoDia = soma / ultimoDia;
  const rotulos = Array.from({ length: dias }, (_, i) => `${String(i + 1).padStart(2, '0')} ${mesCurto(c)}`);

  const sub = c === hoje
    ? (ideal ? <>Até hoje você está {acima ? <b>acima</b> : 'dentro'} do ritmo que fecha o mês na renda</> : 'Despesas pagas, acumuladas dia a dia')
    : `Como foram os gastos de ${mes}`;

  return (
    <section className={card()}>
      {topo(sub)}
      <Legenda itens={[
        { cor: COR_DESPESA, rotulo: 'Gasto acumulado' },
        ...(ideal ? [{ cor: COR_REFERENCIA, rotulo: `Ritmo ideal (renda de ${fmt(base)})`, tracejado: true }] : []),
      ]} />
      <GraficoLinhas
        key={c}
        series={[
          { nome: 'Gasto acumulado', cor: COR_DESPESA, valores: acumulado, area: true },
          ...(ideal ? [{ nome: 'Ritmo ideal', cor: COR_REFERENCIA, valores: ideal, referencia: true }] : []),
        ]}
        rotulosX={rotulos}
        marcasX={[...new Set([0, 6, 12, 18, 24, dias - 1])]}
        rotuloAria={`Despesas acumuladas em ${rotuloMes(c)}${ideal ? ', comparadas ao ritmo que fecha o mês na renda' : ''}`}
        dica={i => (
          <>
            <strong>{rotulos[i]}</strong>
            {acumulado[i] == null
              ? <LinhaDica rotulo="Esse dia ainda não chegou." />
              : <>
                  <LinhaDica cor={COR_DESPESA} rotulo="Acumulado" valor={fmt(acumulado[i])} />
                  <LinhaDica rotulo="No dia" valor={fmt(porDia[i])} />
                </>}
            {ideal && <LinhaDica total rotulo="Ritmo ideal" valor={fmt(ideal[i])} />}
          </>
        )}
      />
      <Numeros itens={[
        [c === hoje ? 'Gasto até hoje' : 'Gasto no mês', fmt(soma)],
        ['Média por dia', fmt(ritmoDia)],
        c === hoje && ['No ritmo atual, fecha em', fmt(ritmoDia * dias)],
        base && [c === hoje ? 'Ainda cabe no mês' : 'Sobrou da renda', fmt(base - (c === hoje ? r.despesasTotal : soma))],
      ]} />
    </section>
  );
}

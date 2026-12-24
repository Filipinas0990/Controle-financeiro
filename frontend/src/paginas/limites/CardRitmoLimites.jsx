import { useEstado } from '../../hooks/useEstado.js';
import { doMes, valorEfetivo } from '../../lib/calculos.js';
import { COR_DESPESA } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { rotuloMes, nomeMes, mesCurto, chaveHoje, diasNoMes, diaDoIso } from '../../lib/datas.js';
import { verRitmoDaCategoria } from '../../lib/acoes.js';
import { card } from '../../estilos/classes.js';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { Seletor } from '../../componentes/Seletor.jsx';
import { Numeros } from '../../componentes/Numeros.jsx';
import { Legenda } from '../../graficos/Legenda.jsx';
import { LinhaDica } from '../../graficos/Dica.jsx';
import { GraficoLinhas } from '../../graficos/GraficoLinhas.jsx';
import { graficoVazio } from '../../graficos/classes.js';

/* ------------------------------------------------------------------ *
 *  Ritmo dos gastos contra o limite
 *
 *  A linha cheia soma as despesas pagas dia a dia; a tracejada é o ritmo
 *  que fecharia o mês exatamente no limite. Dá para ver todas as
 *  categorias com limite juntas ou uma só (o seletor, ou o botão de
 *  gráfico em cada categoria).
 * ------------------------------------------------------------------ */

const COR_REFERENCIA = 'var(--color-serie-3)';

export function CardRitmoLimites({ c, comLimite }) {
  const { categoriaRitmo } = useEstado();
  // A categoria escolhida pode não ter limite neste mês: aí mostra todas.
  const escolhida = comLimite.find(u => u.id === categoriaRitmo) ?? null;
  const alvos = escolhida ? [escolhida] : comLimite;
  const ids = new Set(alvos.map(u => u.id));
  const limite = alvos.reduce((a, u) => a + u.limite, 0);
  const livre = limite - alvos.reduce((a, u) => a + u.usado, 0);   // respeita "mostrar previstos"
  const cor = escolhida?.cor ?? COR_DESPESA;
  const nome = escolhida?.rotulo ?? 'categorias com limite';
  const hoje = chaveHoje();
  const mes = nomeMes(c).toLowerCase();

  const seletor = (
    <Seletor tamanho="sm" value={escolhida?.id ?? ''} aria-label="Categoria do gráfico"
             onChange={e => verRitmoDaCategoria(e.target.value, false)}>
      <option value="">Todas com limite</option>
      {comLimite.map(u => <option key={u.id} value={u.id}>{u.rotulo}</option>)}
    </Seletor>
  );
  // O seletor fica numa linha própria (com a legenda): no celular não cabe ao lado do título.
  const topo = (sub, legenda = null) => (
    <>
      <TopoCard titulo={`Ritmo dos gastos · ${nomeMes(c)}`} sub={sub} />
      <div className="flex flex-wrap items-center justify-between gap-3">{legenda ?? <span />}{seletor}</div>
    </>
  );

  if (c > hoje) {
    return (
      <section className={card()} id="card-ritmo-limites">
        {topo('Despesas pagas, acumuladas dia a dia')}
        <p className={graficoVazio}>{nomeMes(c)} ainda não começou. O gráfico aparece quando as despesas forem pagas.</p>
      </section>
    );
  }

  const dias = diasNoMes(c);
  const ultimoDia = c === hoje ? new Date().getDate() : dias;
  const porDia = new Array(dias).fill(0);
  doMes(c).filter(t => t.tipo === 'saida' && t.status === 'pago' && ids.has(t.categoria || ''))
    .forEach(t => { porDia[diaDoIso(t.dataEf) - 1] += valorEfetivo(t); });
  let soma = 0;
  const acumulado = porDia.map((v, i) => (i < ultimoDia ? +(soma += v).toFixed(2) : null));

  if (!soma) {
    return (
      <section className={card()} id="card-ritmo-limites">
        {topo('Despesas pagas, acumuladas dia a dia')}
        <p className={graficoVazio}>Nenhuma despesa paga em {escolhida ? escolhida.rotulo : 'categorias com limite'} em {mes} ainda.</p>
      </section>
    );
  }

  const ideal = porDia.map((_, i) => +((limite / dias) * (i + 1)).toFixed(2));
  const acima = soma > ideal[ultimoDia - 1];
  const noRitmo = (soma / ultimoDia) * dias;
  const diasQueFaltam = dias - ultimoDia + 1;   // hoje ainda conta
  const rotulos = Array.from({ length: dias }, (_, i) => `${String(i + 1).padStart(2, '0')} ${mesCurto(c)}`);

  const sub = c === hoje
    ? <>Até hoje você está {acima ? <b>acima</b> : 'dentro'} do ritmo que fecha o mês no limite</>
    : `Como foram os gastos de ${mes}`;

  return (
    <section className={card()} id="card-ritmo-limites">
      {topo(sub, (
        <Legenda itens={[
          { cor, rotulo: escolhida ? `${escolhida.rotulo}: pago acumulado` : 'Pago acumulado (todas com limite)' },
          { cor: COR_REFERENCIA, rotulo: `Ritmo que fecha no limite (${fmt(limite)})`, tracejado: true },
        ]} />
      ))}
      <GraficoLinhas
        key={`${c}-${escolhida?.id ?? ''}`}
        series={[
          { nome: 'Pago acumulado', cor, valores: acumulado, area: true },
          { nome: 'Ritmo até o limite', cor: COR_REFERENCIA, valores: ideal, referencia: true },
        ]}
        rotulosX={rotulos}
        marcasX={[...new Set([0, 6, 12, 18, 24, dias - 1])]}
        rotuloAria={`Despesas pagas de ${nome} acumuladas em ${rotuloMes(c)}, comparadas ao ritmo que fecha o mês no limite de ${fmt(limite)}`}
        dica={i => (
          <>
            <strong>{rotulos[i]}</strong>
            {acumulado[i] == null
              ? <LinhaDica rotulo="Esse dia ainda não chegou." />
              : <>
                  <LinhaDica cor={cor} rotulo="Acumulado" valor={fmt(acumulado[i])} />
                  <LinhaDica rotulo="No dia" valor={fmt(porDia[i])} />
                </>}
            <LinhaDica total rotulo="Ritmo até o limite" valor={fmt(ideal[i])} />
          </>
        )}
      />
      <Numeros itens={c === hoje ? [
        ['Pago até hoje', fmt(soma)],
        ['No ritmo atual, fecha em', fmt(noRitmo)],
        livre >= 0
          ? ['Dá para gastar por dia', fmt(livre / diasQueFaltam)]
          : ['Passou do limite', fmt(-livre)],
      ] : [
        ['Gasto no mês', fmt(soma)],
        ['Limite', fmt(limite)],
        livre >= 0 ? ['Sobrou do limite', fmt(livre)] : ['Passou do limite', fmt(-livre)],
      ]} />
    </section>
  );
}

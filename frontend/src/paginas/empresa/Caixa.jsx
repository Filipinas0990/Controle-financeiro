import { preverMeses } from '@compartilhado/empresa.js';
import { useEstado } from '../../hooks/useEstado.js';
import { caixaDoMes, contasDaEmpresa } from '../../lib/empresa.js';
import { COR_DESPESA, COR_RECEITA, infoCategoria } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { chaveHoje, mesCurto, nomeMes, rotuloMes } from '../../lib/datas.js';
import { card, cx, grade, kpis, tabela, tabelaWrap } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { EstadoVazio } from '../../componentes/EstadoVazio.jsx';
import { Kpi } from '../../componentes/Kpi.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { GraficoLinhas } from '../../graficos/GraficoLinhas.jsx';
import { Legenda } from '../../graficos/Legenda.jsx';
import { LinhaDica, NotaDica } from '../../graficos/Dica.jsx';
import { BotaoImprimir, TopoImpresso, Valor } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Fluxo de caixa (#/caixa): o que entrou e saiu de verdade nos últimos
 *  6 meses e a previsão dos próximos 6, feita pelo histórico. Sempre a
 *  partir de hoje: previsão não depende do mês aberto nas outras telas.
 * ------------------------------------------------------------------ */

const LEGENDA = [{ rotulo: 'Entradas', cor: COR_RECEITA }, { rotulo: 'Saídas', cor: COR_DESPESA }];

export function Caixa() {
  useEstado();
  const hoje = chaveHoje();
  const meses = Array.from({ length: 6 }, (_, i) => caixaDoMes(hoje - 5 + i));
  const previsao = preverMeses(contasDaEmpresa(hoje - 6, hoje + 6), hoje, 6);

  return (
    <>
      <div className="print:hidden"><CabecalhoPagina eyebrow="Empresa" titulo="Fluxo de caixa." sub="O que entrou, o que saiu e o que vem nos próximos 6 meses." acoes={<BotaoImprimir />} /></div>
      <TopoImpresso titulo="Fluxo de caixa" />
      {previsao ? <Previsao p={previsao} /> : (
        <section className={card()}><EstadoVazio titulo="A previsão precisa de 2 meses de histórico" texto="Importe os extratos dos últimos meses e ela aparece aqui." /></section>
      )}
      <Realizado meses={meses} />
    </>
  );
}

function Realizado({ meses }) {
  return (
    <section className={card()}>
      <TopoCard titulo="O que já aconteceu" sub="Só o que foi pago ou recebido, com aportes" />
      <Legenda itens={LEGENDA} />
      <GraficoLinhas altura={230} rotulosX={meses.map(m => mesCurto(m.chave))} marcasX={meses.map((_, i) => i)} rotuloAria="Entradas e saídas do caixa por mês"
        series={[{ nome: 'Entradas', cor: COR_RECEITA, area: true, valores: meses.map(m => m.entrou) }, { nome: 'Saídas', cor: COR_DESPESA, valores: meses.map(m => m.saiu) }]}
        dica={i => <Dica titulo={rotuloMes(meses[i].chave)} entra={meses[i].entrou} sai={meses[i].saiu} />} />
      <Tabela linhas={meses.map(m => ({ chave: m.chave, entra: m.entrou, sai: m.saiu }))} saldo="Saldo do mês" />
    </section>
  );
}

function Dica({ titulo, entra, sai, nota }) {
  return <><strong>{titulo}</strong><LinhaDica cor={COR_RECEITA} rotulo="Entradas" valor={fmt(entra)} /><LinhaDica cor={COR_DESPESA} rotulo="Saídas" valor={fmt(sai)} /><LinhaDica rotulo="Saldo" valor={fmt(entra - sai)} total />{nota && <NotaDica>{nota}</NotaDica>}</>;
}

function Tabela({ linhas, saldo }) {
  let acumulado = 0;
  return (
    <div className={tabelaWrap}>
      <table className={cx(tabela, 'min-w-110 print:min-w-0')}>
        <thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>{saldo}</th><th>Acumulado</th></tr></thead>
        <tbody>
          {linhas.map((l) => {
            acumulado += l.entra - l.sai;
            return <tr key={l.chave}><td>{nomeMes(l.chave)}</td><td>{fmt(l.entra)}</td><td>{fmt(l.sai)}</td><td><Valor v={l.entra - l.sai} forte /></td><td><Valor v={acumulado} /></td></tr>;
          })}
        </tbody>
      </table>
    </div>
  );
}

const TENDENCIA = {
  queda:       { rotulo: 'Em queda', icone: 'seta-saida', tom: 'laranja', cor: 'var(--color-laranja-600)' },
  crescimento: { rotulo: 'Em crescimento', icone: 'projecoes', tom: 'verde', cor: 'var(--color-verde-600)' },
  estavel:     { rotulo: 'Estável', icone: 'abater', tom: undefined, cor: 'var(--color-texto-3)' },
};

function Previsao({ p }) {
  const t = TENDENCIA[p.tendencia];
  const contra = p.efeitos.filter(e => e.efeito < 0).slice(0, 4);
  const aFavor = p.efeitos.filter(e => e.efeito > 0).reverse().slice(0, 4);
  const { ajuste, disponivel } = p;

  return <>
    <div className={cx(kpis(3), 'print:grid-cols-3')}>
      <Kpi rotulo="Próximos 6 meses" icone={t.icone} tom={t.tom} valor={t.rotulo} nota={`${fmt(Math.abs(p.variacao))} ${p.variacao < 0 ? 'a menos' : 'a mais'} por mês`} corPonto={t.cor} />
      <Kpi rotulo="Resultado previsto" icone="carteira" destaque negativo={p.total < 0} valor={fmt(p.total)} nota="soma dos 6 meses" />
      {ajuste > 0
        ? <Kpi rotulo="Quanto ajustar" icone="alerta" tom="amarelo" valor={`${fmt(ajuste)}/mês`} nota={p.total < 0 ? 'para sair do prejuízo' : 'para manter o resultado de hoje'} corPonto="var(--color-amarelo-600)" />
        : <Kpi rotulo="Livre para usar" icone="porquinho" tom="verde" valor={fmt(disponivel)} nota="pró-labore, dividendos ou expansão" corPonto="var(--color-verde-600)" />}
    </div>

    <div className={cx(grade.fluxo, 'print:grid-cols-1')}>
      <section className={card()}>
        <TopoCard titulo="O que vem pela frente" sub={`Previsão pelos últimos ${p.historico} meses`} />
        <Legenda itens={LEGENDA} />
        <GraficoLinhas altura={230} rotulosX={p.linhas.map(l => mesCurto(l.chave))} marcasX={p.linhas.map((_, i) => i)} rotuloAria="Previsão de entradas e saídas por mês"
          series={[{ nome: 'Entradas', cor: COR_RECEITA, area: true, valores: p.linhas.map(l => l.receitas) }, { nome: 'Saídas', cor: COR_DESPESA, valores: p.linhas.map(l => l.despesas) }]}
          dica={i => <Dica titulo={rotuloMes(p.linhas[i].chave)} entra={p.linhas[i].receitas} sai={p.linhas[i].despesas} nota="Estimado pelo histórico" />} />
        <Tabela linhas={p.linhas.map(l => ({ chave: l.chave, entra: l.receitas, sai: l.despesas }))} saldo="Previsto" />
      </section>

      <section className={cx(card(), 'self-start')}>
        <TopoCard titulo={p.tendencia === 'queda' ? 'De onde vem a queda' : 'O que move o resultado'} sub="Diferença média por mês, contra os últimos 3" />
        {!p.efeitos.length && <p className="text-sm text-texto-2">Nada muda de forma relevante.</p>}
        <Efeitos titulo="Pesa contra" lista={contra} />
        <Efeitos titulo="Ajuda" lista={aFavor} />
        <div className="mt-auto rounded-xl bg-superficie-2 px-3.5 py-3 text-sm text-texto-2 [&_b]:text-texto">
          {ajuste > 0
            ? <>Corte ou venda <b>{fmt(ajuste)}</b> a mais por mês para {p.total < 0 ? 'sair do prejuízo' : 'não perder o resultado de hoje'}. Comece pelo topo da lista.</>
            : disponivel > 0
              ? <>Dos {fmt(p.total)} previstos, separe <b>{fmt(p.reserva)}</b> (um mês de despesas) de reserva. Sobram <b>{fmt(disponivel)}</b>.</>
              : <>O previsto ainda não cobre uma reserva de um mês de despesas (<b>{fmt(p.reserva)}</b>). Segure retiradas extras.</>}
        </div>
        <p className="text-xs text-texto-3">É uma estimativa: média e tendência dos últimos meses. Aportes ficam de fora; despesas já lançadas contam.</p>
      </section>
    </div>
  </>;
}

function Efeitos({ titulo, lista }) {
  if (!lista.length) return null;
  return (
    <div>
      <p className="mb-1.5 text-2xs font-bold tracking-wider uppercase text-texto-3">{titulo}</p>
      <ul className="flex flex-col gap-2 text-sm">
        {lista.map(e => (
          <li key={`${e.tipo}${e.categoria}`} className="flex justify-between gap-3">
            <span>{e.tipo === 'entrada' ? (e.efeito < 0 ? 'Vendendo menos' : 'Vendendo mais') : infoCategoria(e.categoria, 'empresa', 'saida').rotulo}</span>
            <b className="whitespace-nowrap tabular-nums">{e.efeito < 0 ? '−' : '+'} {fmt(Math.abs(e.efeito))}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

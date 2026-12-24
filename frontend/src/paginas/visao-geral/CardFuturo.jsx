import { useEstado } from '../../hooks/useEstado.js';
import { fmt, plural } from '../../lib/formato.js';
import { nomeMes, chaveHoje, diasNoMes } from '../../lib/datas.js';
import { btn, card, cardTopo, eyebrow, seloIcone } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Ponto } from '../../componentes/Ponto.jsx';

const chip = 'inline-flex items-center gap-2 rounded-full border border-marca-600/14 bg-superficie/80 px-3 py-1.5 text-xs text-texto-2';

/** Um olhar para o futuro: como o mês fecha se o que está lançado se confirmar. */
export function CardFuturo({ r }) {
  const { mesSel: c } = useEstado();
  const hoje = chaveHoje();
  const mes = nomeMes(c).toLowerCase();
  const valor = v => <strong className="whitespace-nowrap font-extrabold text-marca-800">{fmt(v)}</strong>;
  let frase, extra = '';

  if (c < hoje) {
    frase = <>Você fechou {mes} com {valor(r.saldo)} de saldo.</>;
    if (r.qtdAPagar || r.qtdAReceber) extra = `Ainda há ${plural(r.qtdAPagar + r.qtdAReceber, 'lançamento pendente', 'lançamentos pendentes')} nesse mês.`;
  } else {
    frase = <>Se tudo o que está lançado se confirmar, você termina {mes} com {valor(r.saldoPrevisto)}.</>;
    if (c === hoje && r.despesas > 0) {
      const ritmo = r.despesas / new Date().getDate();
      extra = `No ritmo atual (${fmt(ritmo)} por dia), os gastos do mês chegam a ${fmt(ritmo * diasNoMes(c))}.`;
    }
  }

  return (
    <section className={card('futuro')}>
      <header className={cardTopo}>
        <p className={eyebrow('icone')}><span className={seloIcone()}><Icone nome="projecoes" /></span>Um olhar para o futuro</p>
        <a className={btn('claro', { tamanho: 'sm' })} href="#/projecoes">Projeções</a>
      </header>
      <p className="max-w-[44ch] text-xl leading-normal">{frase}</p>
      {extra && <p className="text-sm text-texto-2">{extra}</p>}
      <div className="mt-auto flex flex-wrap gap-2.5">
        <span className={chip}><Ponto cor="var(--color-amarelo-600)" />Falta pagar <b className="text-texto tabular-nums">{fmt(r.aPagar)}</b></span>
        <span className={chip}><Ponto cor="var(--color-marca-600)" />A receber <b className="text-texto tabular-nums">{fmt(r.aReceber)}</b></span>
      </div>
    </section>
  );
}

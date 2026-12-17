import { useEstado } from '../../hooks/useEstado.js';
import { doMes, resumir, pendentes, valorEfetivo } from '../../lib/calculos.js';
import { fmt, plural } from '../../lib/formato.js';
import { nomeMes, mesCurto, hojeIso } from '../../lib/datas.js';
import { rolarAte } from '../../lib/acoes.js';
import { kpis } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { BarraContexto } from '../../componentes/BarraContexto.jsx';
import { Kpi } from '../../componentes/Kpi.jsx';
import { CardRitmo } from './CardRitmo.jsx';
import { CardProximos } from './CardProximos.jsx';
import { CardPendentes } from './CardPendentes.jsx';

/** Média de receitas e despesas pagas dos últimos n meses com movimento antes de `chave`. */
function mediaRecente(chave, n = 3) {
  const meses = [];
  for (let k = chave - 1; k >= chave - 12 && meses.length < n; k--) {
    const r = resumir(doMes(k));
    if (r.receitas || r.despesas) meses.push({ chave: k, ...r });
  }
  if (!meses.length) return null;
  const media = campo => meses.reduce((a, m) => a + m[campo], 0) / meses.length;
  return { meses, receitas: media('receitas'), despesas: media('despesas') };
}

export function Projecoes() {
  const { mesSel: c } = useEstado();
  const r = resumir(doMes(c));
  const media = mediaRecente(c);
  const pend = pendentes();
  const aPagar = pend.filter(t => t.tipo === 'saida');
  const totalPagar = aPagar.reduce((a, t) => a + valorEfetivo(t), 0);
  const vencidas = aPagar.filter(t => t.dataEf < hojeIso()).length;
  const baseMedia = media ? media.meses.map(m => mesCurto(m.chave)).reverse().join(', ') : '';

  return (
    <>
      <CabecalhoPagina
        eyebrow="Projeções"
        titulo="Um olhar para o futuro."
        sub="Antecipe o fim do mês e os próximos meses com base no que você já lançou."
      />
      <BarraContexto />
      <section className={kpis(3)}>
        <Kpi destaque negativo={r.saldoPrevisto < 0} rotulo={`Saldo previsto em ${nomeMes(c).toLowerCase()}`} icone="projecoes"
             valor={fmt(r.saldoPrevisto)} nota="Pago e pendente do mês, somados" />
        <Kpi rotulo="Gasto médio mensal" icone="seta-saida" tom="laranja" corPonto="var(--color-laranja-600)"
             valor={media ? fmt(media.despesas) : '—'} nota={media ? `Média de ${baseMedia}` : 'Sem meses anteriores com movimento'} />
        <Kpi rotulo="Contas pendentes" icone="calendario" tom="amarelo" corPonto="var(--color-amarelo-600)"
             valor={fmt(totalPagar)}
             nota={aPagar.length ? `${plural(aPagar.length, 'conta', 'contas')}${vencidas ? ` · ${plural(vencidas, 'vencida', 'vencidas')}` : ''}` : 'Nada a pagar'}
             href="#/projecoes" aoClicar={() => rolarAte('pendentes')} />
      </section>
      <CardRitmo c={c} r={r} />
      <CardProximos c={c} media={media} />
      <CardPendentes pend={pend} />
    </>
  );
}

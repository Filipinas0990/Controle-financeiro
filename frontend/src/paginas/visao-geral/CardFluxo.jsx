import { useEstado } from '../../hooks/useEstado.js';
import { doMes, resumir, valorEfetivo } from '../../lib/calculos.js';
import { COR_RECEITA, COR_DESPESA } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { rotuloMes, nomeMes, mesCurto, chaveHoje, diasNoMes, diaDoIso } from '../../lib/datas.js';
import { mudarModoFluxo } from '../../lib/acoes.js';
import { card, cardMeio, cardNota } from '../../estilos/classes.js';
import { Seletor } from '../../componentes/Seletor.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { Legenda } from '../../graficos/Legenda.jsx';
import { LinhaDica } from '../../graficos/Dica.jsx';
import { GraficoLinhas } from '../../graficos/GraficoLinhas.jsx';
import { graficoVazio } from '../../graficos/classes.js';

/* ------------------------------------------------------------------ *
 *  Fluxo de caixa: o mês dia a dia (acumulado) ou os últimos 6 meses
 * ------------------------------------------------------------------ */

function DicaFluxo({ titulo, receitas, despesas }) {
  return (
    <>
      <strong>{titulo}</strong>
      <LinhaDica cor={COR_RECEITA} rotulo="Receitas" valor={fmt(receitas)} />
      <LinhaDica cor={COR_DESPESA} rotulo="Despesas" valor={fmt(despesas)} />
      <LinhaDica total rotulo="Saldo" valor={fmt(receitas - despesas)} />
    </>
  );
}

function dadosDoMes(c) {
  const dias = diasNoMes(c);
  const rec = new Array(dias).fill(0), des = new Array(dias).fill(0);
  doMes(c).filter(t => t.status === 'pago').forEach(t => {
    (t.tipo === 'entrada' ? rec : des)[diaDoIso(t.dataEf) - 1] += valorEfetivo(t);
  });
  if (!rec.some(Boolean) && !des.some(Boolean)) return null;

  // No mês corrente a linha para em hoje: o resto do mês ainda não aconteceu.
  const ultimoDia = c === chaveHoje() ? new Date().getDate() : dias;
  const acumular = arr => { let s = 0; return arr.map((v, i) => (i < ultimoDia ? +(s += v).toFixed(2) : null)); };
  const recAc = acumular(rec), desAc = acumular(des);
  const rotulos = Array.from({ length: dias }, (_, i) => `${String(i + 1).padStart(2, '0')} ${mesCurto(c)}`);

  return {
    series:  [{ nome: 'Receitas', cor: COR_RECEITA, valores: recAc, area: true },
              { nome: 'Despesas', cor: COR_DESPESA, valores: desAc }],
    rotulosX: rotulos,
    marcasX:  [...new Set([0, 6, 12, 18, 24, dias - 1])].filter(i => i < dias),
    rotuloAria: `Receitas e despesas pagas, acumuladas dia a dia em ${rotuloMes(c)}`,
    dica: i => (recAc[i] == null
      ? <><strong>{rotulos[i]}</strong><LinhaDica rotulo="Esse dia ainda não chegou." /></>
      : <DicaFluxo titulo={rotulos[i]} receitas={recAc[i]} despesas={desAc[i]} />),
  };
}

function dadosSeisMeses(c) {
  const chaves = Array.from({ length: 6 }, (_, i) => c - 5 + i);
  const meses = chaves.map(k => resumir(doMes(k)));
  if (!meses.some(m => m.receitas || m.despesas)) return null;
  return {
    series:  [{ nome: 'Receitas', cor: COR_RECEITA, valores: meses.map(m => m.receitas), area: true },
              { nome: 'Despesas', cor: COR_DESPESA, valores: meses.map(m => m.despesas) }],
    rotulosX: chaves.map(k => mesCurto(k)),
    marcasX:  chaves.map((_, i) => i),
    rotuloAria: 'Receitas e despesas pagas nos últimos 6 meses',
    dica: i => <DicaFluxo titulo={rotuloMes(chaves[i])} receitas={meses[i].receitas} despesas={meses[i].despesas} />,
  };
}

export function CardFluxo() {
  const { mesSel, modoFluxo } = useEstado();
  const doMesAtual = modoFluxo === 'mes';
  const dados = doMesAtual ? dadosDoMes(mesSel) : dadosSeisMeses(mesSel);

  return (
    <section className={card()}>
      <TopoCard titulo="Fluxo de caixa" sub="Acompanhe suas entradas e saídas">
        <Seletor tamanho="sm" value={modoFluxo} onChange={e => mudarModoFluxo(e.target.value)} aria-label="Período do gráfico">
          <option value="mes">{mesSel === chaveHoje() ? 'Este mês' : nomeMes(mesSel)}</option>
          <option value="6m">Últimos 6 meses</option>
        </Seletor>
      </TopoCard>
      <div className={cardMeio}>
        <Legenda itens={[{ cor: COR_RECEITA, rotulo: 'Receitas' }, { cor: COR_DESPESA, rotulo: 'Despesas' }]} />
        <span className={cardNota}>{doMesAtual ? 'Valores acumulados' : 'Totais por mês'}</span>
      </div>
      {dados
        // key: trocar de mês ou de modo começa um gráfico novo (sem dica presa).
        ? <GraficoLinhas key={`${modoFluxo}-${mesSel}`} {...dados} />
        : (
          <p className={graficoVazio}>{doMesAtual
            ? `Nenhuma receita ou despesa paga em ${nomeMes(mesSel).toLowerCase()} ainda.`
            : 'Nada pago nos últimos 6 meses.'}</p>
        )}
    </section>
  );
}

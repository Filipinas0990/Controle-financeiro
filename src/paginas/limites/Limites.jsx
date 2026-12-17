import { useEstado } from '../../hooks/useEstado.js';
import { usoDosLimites } from '../../lib/limites.js';
import { fmt, fmtPct, pct } from '../../lib/formato.js';
import { nomeMes, rotuloMes } from '../../lib/datas.js';
import { abrirModal } from '../../lib/modais.js';
import { kpis } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { BarraContexto } from '../../componentes/BarraContexto.jsx';
import { LinhaAviso } from '../../componentes/LinhaAviso.jsx';
import { Kpi } from '../../componentes/Kpi.jsx';
import { CardCategoriasLimite } from './CardCategoriasLimite.jsx';
import { CardRitmoLimites } from './CardRitmoLimites.jsx';

/* ------------------------------------------------------------------ *
 *  Limite de gastos
 *
 *  Quanto a pessoa quer gastar em cada categoria no mês, e quanto já
 *  foi. As barras somam sozinhas conforme as despesas são lançadas.
 *  Os cálculos ficam em lib/limites.js.
 * ------------------------------------------------------------------ */

const somar = (lista, campo) => lista.reduce((a, u) => a + u[campo], 0);

export function Limites() {
  const { mesSel: c, previstosLimites } = useEstado();
  const uso = usoDosLimites(c, { comPrevistos: previstosLimites });
  const comLimite = uso.filter(u => u.limite);

  return (
    <>
      <CabecalhoPagina
        eyebrow="Limite de gastos"
        titulo="Gaste com intenção."
        sub="Defina quanto quer gastar em cada categoria e veja o mês somar enquanto as despesas entram."
      />
      <BarraContexto />
      <AvisoDosLimites c={c} comLimite={comLimite} />
      {comLimite.length > 0 && <KpisDosLimites c={c} comLimite={comLimite} previstos={previstosLimites} />}
      <CardCategoriasLimite c={c} uso={uso} />
      {comLimite.length > 0 && <CardRitmoLimites c={c} comLimite={comLimite} />}
    </>
  );
}

function KpisDosLimites({ c, comLimite, previstos }) {
  const mes = nomeMes(c).toLowerCase();
  const limite = somar(comLimite, 'limite');
  const pago = somar(comLimite, 'pago');
  const pendente = somar(comLimite, 'pendente');
  const livre = limite - somar(comLimite, 'usado');

  return (
    <section className={kpis(3)} aria-label={`Limites de ${rotuloMes(c)}`}>
      <Kpi destaque negativo={livre < 0} icone="limites"
           rotulo={livre < 0 ? `Passou dos limites em ${mes}` : `Ainda cabe em ${mes}`}
           valor={fmt(Math.abs(livre))}
           nota={`Os limites somam ${fmt(limite)}`} />
      <Kpi rotulo="Já gasto" icone="seta-saida" tom="laranja" corPonto="var(--color-laranja-600)"
           valor={fmt(pago)} nota={`${fmtPct(Math.round(pct(pago, limite)))} do total dos limites`} />
      <Kpi rotulo="Previsto" icone="calendario" tom="amarelo" corPonto="var(--color-amarelo-600)"
           valor={fmt(pendente)}
           nota={!pendente ? 'Nenhuma conta pendente nessas categorias'
               : previstos ? 'Contas pendentes, já somadas nas barras'
               : 'Contas pendentes, fora das barras agora'} />
    </section>
  );
}

/** Linha fina com o recado mais importante dos limites do mês. */
function AvisoDosLimites({ c, comLimite }) {
  const mes = nomeMes(c).toLowerCase();
  if (!comLimite.length) {
    return <LinhaAviso texto={`Nenhum limite em ${mes}.`} link="Definir o primeiro" aoClicar={() => abrirModal('limite')} />;
  }
  const passaram = comLimite.filter(u => u.situacao === 'critico');
  if (passaram.length) {
    const texto = passaram.length === 1
      ? `${passaram[0].rotulo} passou do limite em ${mes}.`
      : `${passaram.length} categorias passaram do limite em ${mes}.`;
    return <LinhaAviso tom="alerta" texto={texto} />;
  }
  const perto = comLimite.filter(u => u.situacao === 'atencao');
  if (perto.length) {
    const texto = perto.length === 1
      ? `${perto[0].rotulo} está perto do limite em ${mes}.`
      : `${perto.length} categorias estão perto do limite em ${mes}.`;
    return <LinhaAviso tom="laranja" texto={texto} />;
  }
  return <LinhaAviso tom="verde" texto={`Tudo dentro dos limites em ${mes}.`} />;
}

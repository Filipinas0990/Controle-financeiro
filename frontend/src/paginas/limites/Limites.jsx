import { useEstado } from '../../hooks/useEstado.js';
import { usoDosLimites } from '../../lib/limites.js';
import { nomeMes } from '../../lib/datas.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { BarraContexto } from '../../componentes/BarraContexto.jsx';
import { LinhaAviso } from '../../componentes/LinhaAviso.jsx';
import { CardCategoriasLimite } from './CardCategoriasLimite.jsx';
import { CardRitmoLimites } from './CardRitmoLimites.jsx';
import { SemLimites } from './SemLimites.jsx';

/* ------------------------------------------------------------------ *
 *  Limite de gastos
 *
 *  Quanto a pessoa quer gastar em cada categoria no mês, e quanto já
 *  foi. As barras somam sozinhas conforme as despesas são lançadas.
 *  Os cálculos ficam em lib/limites.js.
 * ------------------------------------------------------------------ */

export function Limites() {
  const { mesSel: c, previstosLimites } = useEstado();
  const uso = usoDosLimites(c, { comPrevistos: previstosLimites });
  const comLimite = uso.filter(u => u.limite);

  // Sem nenhum limite no mês, a página é só o convite para definir o primeiro.
  if (!comLimite.length) return <SemLimites />;

  return (
    <>
      <CabecalhoPagina
        eyebrow="Limite de gastos"
        titulo="Gaste com intenção."
        sub="Defina quanto quer gastar em cada categoria e veja o mês somar enquanto as despesas entram."
        acao={false}
      />
      <BarraContexto />
      <AvisoDosLimites c={c} comLimite={comLimite} />
      <CardCategoriasLimite c={c} uso={uso} />
      <CardRitmoLimites c={c} comLimite={comLimite} />
    </>
  );
}

/** Linha fina com o recado mais importante dos limites do mês. */
function AvisoDosLimites({ c, comLimite }) {
  const mes = nomeMes(c).toLowerCase();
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

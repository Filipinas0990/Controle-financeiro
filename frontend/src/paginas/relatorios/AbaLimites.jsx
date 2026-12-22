import { useEstado } from '../../hooks/useEstado.js';
import { usoDosLimites } from '../../lib/limites.js';
import { nomeMes, rotuloMes } from '../../lib/datas.js';
import { abrirModal } from '../../lib/modais.js';
import { btn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { LinhaAviso } from '../../componentes/LinhaAviso.jsx';
import { CardCategoriasLimite } from '../limites/CardCategoriasLimite.jsx';
import { CardRitmoLimites } from '../limites/CardRitmoLimites.jsx';
import { rel } from './periodo.js';

/* ------------------------------------------------------------------ *
 *  Relatórios → Limites
 *
 *  Quanto já foi gasto em cada categoria com limite no mês, e o ritmo.
 *  Os limites são por mês: com outro período escolhido, vale o mês
 *  aberto. Definir e mudar também dá em Ajustes → Finanças.
 * ------------------------------------------------------------------ */

export function AbaLimites() {
  const { mesSel: c, previstosLimites } = useEstado();
  const uso = usoDosLimites(c, { comPrevistos: previstosLimites });
  const comLimite = uso.filter(u => u.limite);
  const mes = rotuloMes(c).toLowerCase();

  if (!comLimite.length) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <h2 className="text-lg font-bold">Nenhum limite em {mes}</h2>
        <p className="max-w-[46ch] text-md leading-normal text-texto-2">
          Defina quanto quer gastar em cada categoria e veja aqui o mês somar enquanto as despesas entram.
        </p>
        <button type="button" className={btn('primario')} onClick={() => abrirModal('limite')}><Icone nome="mais" />Definir limite</button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {rel.periodo.tipo !== 'mes' && <p className="text-sm text-texto-2">Os limites são por mês: aqui aparece {mes}.</p>}
      <AvisoDosLimites c={c} comLimite={comLimite} />
      <CardCategoriasLimite c={c} uso={uso} />
      <CardRitmoLimites c={c} comLimite={comLimite} />
    </div>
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

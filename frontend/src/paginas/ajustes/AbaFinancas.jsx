import { useEstado } from '../../hooks/useEstado.js';
import { areaVisivel, areasOcultas } from '../../lib/areas.js';
import { AbaCategorias } from './AbaCategorias.jsx';
import { BlocoLimites, BlocoMetas, BlocoRenda } from './BlocosFinancas.jsx';
import { AvisoDemo } from './pecas.jsx';

/* Aba Finanças (#/ajustes/financas): categorias, limites, metas e a renda de referência.
   Na demonstração só Categorias funciona; Limites e Metas somem se a área estiver desligada. */

export function AbaFinancas() {
  const estado = useEstado();
  const ocultas = areasOcultas(estado);
  return <>
    <AbaCategorias />
    {estado.demo ? <AvisoDemo /> : <>
      {areaVisivel('limites', ocultas) && <BlocoLimites />}
      {areaVisivel('metas', ocultas) && <BlocoMetas />}
      <BlocoRenda />
    </>}
  </>;
}

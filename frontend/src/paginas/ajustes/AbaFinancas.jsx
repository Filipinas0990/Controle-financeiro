import { useEstado } from '../../hooks/useEstado.js';
import { areaVisivel, areasOcultas } from '../../lib/areas.js';
import { AbaCategorias } from './AbaCategorias.jsx';
import { BlocoMetas, BlocoRenda } from './BlocosFinancas.jsx';
import { AvisoDemo } from './pecas.jsx';

/* Aba Finanças (#/ajustes/financas): categorias, metas e a renda de referência.
   Na demonstração só Categorias funciona; Metas some se a área estiver desligada. */

export function AbaFinancas() {
  const estado = useEstado();
  return <>
    <AbaCategorias />
    {estado.demo ? <AvisoDemo /> : <>
      {areaVisivel('metas', areasOcultas(estado)) && <BlocoMetas />}
      <BlocoRenda />
    </>}
  </>;
}

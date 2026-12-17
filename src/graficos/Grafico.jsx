import { useRef } from 'react';
import { useLargura } from '../hooks/useLargura.js';
import { useDica, Dica } from './Dica.jsx';

/**
 * Contêiner de gráfico em SVG: mede a largura real (o texto fica sempre no
 * tamanho certo) e redesenha quando ela muda.
 *
 *   <Grafico desenhar={(largura, dica) => <svg …/>} />
 */
export function Grafico({ desenhar }) {
  const ref = useRef(null);
  const largura = useLargura(ref);
  const dica = useDica(ref);
  return (
    <div className="relative w-full min-w-0" ref={ref}>
      {largura > 0 && desenhar(largura, dica)}
      <Dica dica={dica} />
    </div>
  );
}

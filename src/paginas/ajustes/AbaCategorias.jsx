import { useEstado } from '../../hooks/useEstado.js';
import { categoriasDe } from '../../lib/categorias.js';
import { abrirModal } from '../../lib/modais.js';
import { btn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Bloco } from './pecas.jsx';

/* Aba Categorias: atalho para a gaveta de categorias (saídas ou entradas). */

export function AbaCategorias() {
  const { contexto } = useEstado();
  const saidas = categoriasDe(contexto, 'saida').length;
  const entradas = categoriasDe(contexto, 'entrada').length;

  return (
    <Bloco titulo="Categorias" descricao="Crie, renomeie, esconda ou apague as categorias que aparecem nos lançamentos.">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn('secundario')} onClick={() => abrirModal('categorias', { tipoInicial: 'saida' })}>
          <Icone nome="seta-saida" />Saídas <span className="text-texto-3">· {saidas}</span>
        </button>
        <button type="button" className={btn('secundario')} onClick={() => abrirModal('categorias', { tipoInicial: 'entrada' })}>
          <Icone nome="seta-entrada" />Entradas <span className="text-texto-3">· {entradas}</span>
        </button>
      </div>
    </Bloco>
  );
}

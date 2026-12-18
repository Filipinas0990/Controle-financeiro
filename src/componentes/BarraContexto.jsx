import { useEstado } from '../hooks/useEstado.js';
import { mudarMes, irParaMesAtual } from '../lib/acoes.js';
import { rotuloMes } from '../lib/datas.js';
import { iconeBtn } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/** Espaço da conta (pessoal ou empresa) + navegação de mês (ou outro conteúdo à direita). */
export function BarraContexto({ direita }) {
  const { contexto } = useEstado();
  const empresa = contexto === 'empresa';
  return (
    <div className="mt-1.5 flex flex-col items-stretch border-b border-borda sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
      {/* Só mostra: cada conta tem um espaço só, que vem do tipo dela. */}
      <div className="flex">
        <span className="-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 border-marca-700 px-0.5 py-3.5 text-sm font-semibold text-marca-700 sm:text-md">
          <Icone nome={empresa ? 'predio' : 'usuario'} />{empresa ? 'Minha empresa' : 'Minha vida financeira'}
        </span>
      </div>
      {direita ?? <NavegacaoMes />}
    </div>
  );
}

export function NavegacaoMes() {
  const { mesSel } = useEstado();
  return (
    <div className="flex items-center justify-between gap-1 py-1.5 sm:justify-start sm:py-0">
      <button className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => mudarMes(-1)} aria-label="Mês anterior"><Icone nome="chev-esq" /></button>
      <button className="inline-flex h-9 items-center gap-2.5 rounded-md bg-transparent px-2.5 text-md font-semibold cursor-pointer hover:bg-superficie-2 [&_svg]:text-texto-2"
              onClick={irParaMesAtual} title="Voltar para o mês atual">
        <Icone nome="calendario" /><span>{rotuloMes(mesSel)}</span>
      </button>
      <button className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => mudarMes(1)} aria-label="Próximo mês"><Icone nome="chev-dir" /></button>
    </div>
  );
}

import { useEstado } from '../hooks/useEstado.js';
import { mudarContexto, mudarMes, irParaMesAtual } from '../lib/acoes.js';
import { rotuloMes } from '../lib/datas.js';
import { cx, iconeBtn } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

const aba = ativa => cx(
  'inline-flex items-center gap-2 py-3.5 px-0.5 -mb-px border-b-2 bg-transparent font-semibold cursor-pointer whitespace-nowrap sm:whitespace-normal',
  'text-sm sm:text-md transition-[color,border-color] duration-150',
  ativa ? 'text-verde-700 border-verde-700' : 'text-texto-2 border-transparent hover:text-texto',
);

/** Abas Pessoal/Empresa + navegação de mês (ou outro conteúdo à direita). */
export function BarraContexto({ direita }) {
  const { contexto } = useEstado();
  const empresa = contexto === 'empresa';
  return (
    <div className="mt-1.5 flex flex-col items-stretch border-b border-borda sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
      <div className="flex gap-4.5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] sm:gap-6.5 sm:overflow-visible" role="tablist" aria-label="Espaço financeiro">
        <button className={aba(!empresa)} role="tab" aria-selected={!empresa} onClick={() => mudarContexto('pessoal')}>
          <Icone nome="usuario" />Minha vida financeira
        </button>
        <button className={aba(empresa)} role="tab" aria-selected={empresa} onClick={() => mudarContexto('empresa')}>
          <Icone nome="predio" />Minha empresa
        </button>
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

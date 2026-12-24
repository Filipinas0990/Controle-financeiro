import { useEstado } from '../../hooks/useEstado.js';
import { fmt } from '../../lib/formato.js';
import { rotuloMes, hojeIso } from '../../lib/datas.js';
import { btn, cx, erro as classeErro } from '../../estilos/classes.js';
import { NavegacaoMes } from '../../componentes/BarraContexto.jsx';
import { Icone } from '../../componentes/Icone.jsx';

/* Peças comuns das páginas da empresa. */

/** Imprimir abre a janela do navegador: "Salvar como PDF" gera o arquivo. */
export function BotaoImprimir({ rotulo = 'Imprimir ou PDF' }) {
  return <button type="button" className={btn('secundario')} onClick={() => window.print()}><Icone nome="imprimir" />{rotulo}</button>;
}

/** Cabeçalho que só existe no papel. */
export function TopoImpresso({ titulo }) {
  const { usuario, mesSel } = useEstado();
  return (
    <div className="hidden items-end justify-between border-b border-borda pb-3 print:flex">
      <div>
        <strong className="font-titulo text-2xl font-normal">{titulo}</strong>
        <p className="text-sm text-texto-2">{usuario?.nome} · {rotuloMes(mesSel)}</p>
      </div>
      <span className="text-xs text-texto-3">Emitido em {hojeIso().split('-').reverse().join('/')}</span>
    </div>
  );
}

/** Mês aberto e, à direita, os filtros da página. */
export function BarraMes({ children }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borda py-1.5 print:hidden"><NavegacaoMes />{children}</div>;
}

/** Valor com sinal: negativo em vermelho e com o "−" na frente (nunca só a cor). `neutro` deixa só o sinal. */
export function Valor({ v, forte = false, neutro = false }) {
  return <span className={cx('whitespace-nowrap tabular-nums', forte && 'font-bold', !neutro && (v < -0.005 ? 'text-vermelho-600' : 'text-texto'))}>{v < -0.005 ? `− ${fmt(-v)}` : fmt(v)}</span>;
}

export const textoPct = v => (v == null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`);

export function Aviso({ tom = 'info', icone = 'alerta', children }) {
  return (
    <div className={cx('flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm text-texto [&_svg]:mt-0.5 [&_a]:font-semibold [&_a]:text-texto',
      tom === 'alerta' ? 'border-laranja-600/45 bg-laranja-100 [&_svg]:text-laranja-600' : 'border-borda bg-superficie [&_svg]:text-azul-600')}>
      <Icone nome={icone} /><span className="min-w-0">{children}</span>
    </div>
  );
}

export const Falha = ({ texto }) => (texto ? <p className={classeErro} role="alert">{texto}</p> : null);

/** Barra de resultado: cresce para a direita (lucro) ou para a esquerda (prejuízo) do meio. */
export function BarraResultado({ valor, maximo }) {
  const largura = maximo > 0 ? Math.min(50, (Math.abs(valor) / maximo) * 50) : 0;
  return (
    <span className="relative block h-2.5 w-full rounded-full bg-medidor" aria-hidden="true">
      <i className="absolute inset-y-[-3px] left-1/2 w-px bg-borda-forte" />
      <i className={cx('absolute inset-y-0', valor < 0 ? 'right-1/2 rounded-l-full bg-vermelho-600' : 'left-1/2 rounded-r-full bg-verde-600')} style={{ width: `${largura}%` }} />
    </span>
  );
}

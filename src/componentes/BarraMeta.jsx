import { fmtPct } from '../lib/formato.js';

const COR_BARRA = {
  bom:     'bg-marca-600',
  atencao: 'bg-amarelo-600',
  critico: 'bg-vermelho-600',
};

/** Barra de progresso com a marca da meta (regra 50-30-20). */
export function BarraMeta({ rotulo, valor, percentual, meta, status }) {
  return (
    <div className="flex flex-col gap-2 pb-3.5">
      <div className="flex justify-between gap-3 text-sm text-texto-2">
        <span>{rotulo}</span>
        <span><b className="text-texto tabular-nums">{valor}</b> · {fmtPct(percentual)}</span>
      </div>
      <div className="relative h-2 rounded-full bg-medidor" role="img" aria-label={`${rotulo}: ${fmtPct(percentual)} (meta ${meta}%)`}>
        <div className={`h-full rounded-full transition-[width] duration-400 ease-in-out ${COR_BARRA[status]}`} style={{ width: `${Math.min(100, percentual)}%` }} />
        <div className="absolute -top-1 -bottom-1 -ml-px w-0.5 rounded-xs bg-texto-2" style={{ left: `${meta}%` }}>
          <span className="absolute top-4.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-3xs text-texto-3">{meta}%</span>
        </div>
      </div>
    </div>
  );
}

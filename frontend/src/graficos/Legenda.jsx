import { cx } from '../estilos/classes.js';

/** Legenda: a identidade da série nunca fica só na cor. */
export function Legenda({ itens }) {
  return (
    <div className="flex flex-wrap gap-4.5">
      {itens.map(i => (
        <span className="inline-flex items-center gap-2 text-xs text-texto-2" key={i.rotulo}>
          <i
            className={cx(
              'shrink-0',
              i.tracejado ? 'h-0 w-4 border-t-2 border-dashed'
                : i.clara ? 'size-2.5 rounded-[3px] opacity-35'
                : 'size-2 rounded-full',
            )}
            style={i.tracejado ? { borderColor: i.cor } : { background: i.cor }}
          />
          {i.rotulo}
        </span>
      ))}
    </div>
  );
}

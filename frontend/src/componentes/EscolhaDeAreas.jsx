import { AREAS, GRUPOS_AREAS, areaDisponivel } from '../lib/areas.js';
import { cx } from '../estilos/classes.js';

/* ------------------------------------------------------------------ *
 *  Lista de áreas com chave liga/desliga, por grupo
 *  (Ajustes → Menu e a janela do primeiro acesso).
 *  ocultas: ids desligados; aoMudar recebe a lista nova.
 * ------------------------------------------------------------------ */

export function Chave({ ligada, aoMudar, rotulo, desabilitada = false }) {
  return (
    <button type="button" role="switch" aria-checked={ligada} aria-label={rotulo} disabled={desabilitada}
            onClick={() => aoMudar(!ligada)}
            className={cx(
              'relative inline-flex h-6 w-10.5 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600 disabled:cursor-not-allowed disabled:opacity-50',
              ligada ? 'bg-marca-600' : 'bg-borda-forte',
            )}>
      <span className={cx('size-4.5 rounded-full bg-fundo shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-150', ligada ? 'translate-x-5.25' : 'translate-x-0.75')} />
    </button>
  );
}

export function EscolhaDeAreas({ ocultas, aoMudar }) {
  const alternar = (id, ligar) => aoMudar(ligar ? ocultas.filter(x => x !== id) : [...ocultas, id]);
  return (
    <div className="flex flex-col gap-5">
      {Object.entries(GRUPOS_AREAS).filter(([grupo]) => Object.entries(AREAS).some(([id, a]) => a.grupo === grupo && areaDisponivel(id))).map(([grupo, nome]) => (
        <fieldset key={grupo} className="flex flex-col">
          <legend className="mb-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3">{nome}</legend>
          <ul className="flex flex-col divide-y divide-borda rounded-xl border border-borda">
            {Object.entries(AREAS).filter(([id, a]) => a.grupo === grupo && areaDisponivel(id)).map(([id, a]) => {
              const ligada = !ocultas.includes(id);
              return (
                <li key={id}>
                  <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
                    <span className="min-w-0">
                      <b className={cx('block text-sm', !ligada && 'text-texto-2')}>{a.rotulo}</b>
                      <span className="block text-xs text-texto-2">{a.descricao}</span>
                    </span>
                    <Chave ligada={ligada} rotulo={a.rotulo} aoMudar={l => alternar(id, l)} />
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}

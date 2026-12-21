import { useEstado } from '../hooks/useEstado.js';
import { faltaChaveIa } from '../lib/conta.js';
import { abrirModal } from '../lib/modais.js';
import { btn, cx } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

/* ------------------------------------------------------------------ *
 *  Aviso "cadastre a sua chave da xAI" (cada conta usa a própria).
 *  Some sozinho quando a conta tem chave ou na demonstração.
 * ------------------------------------------------------------------ */

export function AvisoChaveIa({ texto, className }) {
  useEstado();   // redesenha quando a chave é cadastrada
  if (!faltaChaveIa()) return null;
  return (
    <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amarelo-600/30 bg-amarelo-100 px-4 py-3 text-sm text-amarelo-700', className)}>
      <Icone nome="alerta" className="size-4.5 shrink-0" />
      <span className="min-w-0 flex-1">{texto}</span>
      <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('configuracoes', { secao: 'ia' })}>
        <Icone nome="ajustes" />Cadastrar chave
      </button>
    </div>
  );
}

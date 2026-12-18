import { cx } from '../estilos/classes.js';

/* Cor pela situação (a mesma das barras da regra 50-30-20). O previsto é o mesmo tom, mais claro. */
const COR = {
  bom:     ['bg-marca-600',    'bg-marca-600/35'],
  atencao: ['bg-amarelo-600',  'bg-amarelo-600/35'],
  critico: ['bg-vermelho-600', 'bg-vermelho-600/35'],
};

const LARGURA = 'h-full transition-[width] duration-400 ease-in-out';

/**
 * Barra de um limite de gastos.
 *
 *   pago      cheio, na cor da situação
 *   previsto  (pendente) o mesmo tom mais claro, separado por um fio branco
 *   hoje      fração do mês que já passou (só no mês atual): a marca mostra
 *             até onde o gasto iria se fosse espalhado por igual no mês
 *
 * Passou do limite: a barra enche e um corte branco mostra onde o limite estava.
 * A situação nunca fica só na cor: quem usa mostra o texto ao lado.
 */
export function BarraLimite({ pago, previsto = 0, limite, hoje = null, situacao = 'bom', grande = false, rotulo }) {
  const escala = Math.max(limite, pago + previsto) || 1;
  const pos = v => `${Math.min(100, (v / escala) * 100)}%`;
  const [cheia, clara] = COR[situacao] ?? COR.bom;
  const passou = pago + previsto > limite;
  const temHoje = hoje != null;

  return (
    <div className={cx('relative', grande && temHoje && 'mt-6')} role="img" aria-label={rotulo} title={rotulo}>
      <div className={cx('flex overflow-hidden rounded-full bg-medidor', grande ? 'h-6' : 'h-4')}>
        {pago > 0 && <div className={cx(LARGURA, cheia, !previsto && 'rounded-r-full')} style={{ width: pos(pago) }} />}
        {previsto > 0 && (
          <div className={cx(LARGURA, clara, 'rounded-r-full', pago > 0 && 'border-l-3 border-superficie')} style={{ width: pos(previsto) }} />
        )}
      </div>
      {passou && <div className="absolute inset-y-0 -ml-px w-0.5 bg-superficie" style={{ left: pos(limite) }} />}
      {temHoje && (
        <div className="absolute -top-1.5 -bottom-1.5 -ml-px w-0.5 rounded-xs bg-texto-2" style={{ left: pos(limite * hoje) }}>
          {grande && (
            <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-3xs font-semibold text-texto-3">Hoje</span>
          )}
        </div>
      )}
    </div>
  );
}

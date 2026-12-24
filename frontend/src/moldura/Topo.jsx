import { useEffect, useRef } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { pendentes, valorEfetivo } from '../lib/calculos.js';
import { fmt, plural } from '../lib/formato.js';
import { prazo, hojeIso, diasEntre } from '../lib/datas.js';
import { alternarStatus, navegar, rolarAte } from '../lib/acoes.js';
import { abrirModal } from '../lib/modais.js';
import { areaVisivel } from '../lib/areas.js';
import { btn, cx, iconeBtn } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';

/** Contas a pagar vencidas ou que vencem nos próximos `dias`. */
function contasProximas(dias) {
  const hoje = hojeIso();
  return pendentes().filter(t => t.tipo === 'saida' && diasEntre(hoje, t.dataEf) <= dias);
}

/** Topo: busca (Ctrl K), sino de avisos e o botão de registrar. O menu da conta fica no menu lateral. */
export function Topo({ rotulo, popover, aoAlternarPopover, aoFecharPopover, aoAbrirMenu }) {
  const estado = useEstado();
  const urgentes = estado.carregado ? contasProximas(3).length : 0;

  return (
    <header className="sticky top-0 z-50 flex h-17 items-center gap-3 border-b border-borda bg-fundo/90 px-4 backdrop-blur-[8px] sm:gap-4 sm:px-5 lg:px-10 print:hidden">
      <button className={cx(iconeBtn(), 'lg:hidden')} onClick={aoAbrirMenu} aria-label="Abrir menu"><span><Icone nome="menu" /></span></button>
      <strong className="min-w-0 truncate text-md font-semibold text-texto lg:hidden">{rotulo}</strong>
      <button type="button" onClick={() => abrirModal('busca')}
              className="hidden h-9.5 w-full max-w-110 items-center gap-2.5 rounded-[10px] border border-borda bg-fundo-2 px-3 text-left text-sm text-texto-3 cursor-pointer transition-colors duration-160 hover:border-borda-forte lg:flex [&_svg]:size-4">
        <Icone nome="busca" />Buscar páginas e lançamentos
        <kbd className="ml-auto rounded-lg border border-borda px-1.5 font-mono text-xs text-texto-2">Ctrl K</kbd>
      </button>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
        <button className={cx(iconeBtn(), 'lg:hidden')} onClick={() => abrirModal('busca')} aria-label="Buscar"><span><Icone nome="busca" /></span></button>
        <button className={cx(iconeBtn(), '[&_svg]:size-5.25')} data-popover aria-haspopup="true" aria-expanded={popover === 'avisos'}
                aria-label={urgentes ? `Avisos: ${plural(urgentes, 'conta vencendo', 'contas vencendo')}` : 'Avisos'}
                onClick={() => aoAlternarPopover('avisos')}>
          <span><Icone nome="sino" /></span>
          {urgentes > 0 && <i className="absolute top-2 right-2.25 size-2 rounded-full bg-laranja-600 ring-2 ring-fundo" />}
        </button>
        {areaVisivel('transacoes') && (
          <button type="button" className={cx(btn('primario'), 'max-lg:hidden')} onClick={() => abrirModal('transacao')} title="Nova transação">
            <Icone nome="mais" />Registrar
          </button>
        )}
      </div>

      {popover === 'avisos' && <PopoverAvisos aoFechar={aoFecharPopover} />}
    </header>
  );
}

/** Caixa flutuante; o primeiro botão recebe o foco ao abrir. */
function Popover({ largura, papel, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector('button')?.focus(); }, []);
  return (
    <div
      ref={ref} role={papel} data-popover
      className={cx(
        'absolute top-15.5 right-3 left-3 z-60 animate-surgir rounded-2xl border border-borda bg-superficie p-2 shadow-alta',
        'sm:right-5 sm:left-auto lg:top-15.5 lg:right-10',
        largura,
      )}
    >
      {children}
    </div>
  );
}

function TopoPopover({ titulo, sub }) {
  return (
    <header className="mb-1.5 flex flex-col gap-0.5 border-b border-borda px-3 pt-2.5 pb-3">
      <strong className="text-md">{titulo}</strong>
      <span className="text-xs text-texto-2">{sub}</span>
    </header>
  );
}

const itemPopover = 'flex w-full items-center gap-2.5 rounded-lg bg-transparent px-3 py-2.5 text-left text-sm font-semibold cursor-pointer hover:bg-superficie-2 [&_svg]:size-4.25';

function PopoverAvisos({ aoFechar }) {
  useEstado();
  const contas = contasProximas(7);
  const hoje = hojeIso();
  return (
    <Popover largura="sm:w-85">
      <TopoPopover titulo="Contas a pagar" sub="vencidas e próximos 7 dias" />
      {contas.length ? (
        <ul className="max-h-80 overflow-y-auto">
          {contas.map(t => {
            const vencida = t.dataEf < hoje;
            return (
              <li key={t.id} className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 hover:bg-superficie-2">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-md font-semibold">{t.descricao}</span>
                  <span className={cx('text-xs', vencida ? 'font-semibold text-vermelho-600' : 'text-texto-2')}>
                    {prazo(t.dataEf)} · {fmt(valorEfetivo(t))}
                  </span>
                </div>
                <button className={iconeBtn('confirmar', { tamanho: 'sm' })} onClick={() => alternarStatus(t)}
                        title="Marcar como pago" aria-label={`Marcar ${t.descricao} como pago`}>
                  <Icone nome="check" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="flex items-center gap-2 px-3 py-4 text-sm text-texto-2 [&_svg]:text-marca-600">
          <Icone nome="check" />Nenhuma conta vencendo nos próximos 7 dias.
        </p>
      )}
      <button
        className={cx(itemPopover, 'mt-1.5 justify-between rounded-t-none rounded-b-lg border-t border-borda text-marca-700 [&_svg]:size-3.75')}
        onClick={() => { aoFechar(); navegar('projecoes'); rolarAte('pendentes'); }}
      >
        Ver todas as pendentes<Icone nome="seta-dir" />
      </button>
    </Popover>
  );
}

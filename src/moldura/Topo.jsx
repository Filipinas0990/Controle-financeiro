import { useEffect, useRef } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { pendentes, valorEfetivo } from '../lib/calculos.js';
import { fmt, plural } from '../lib/formato.js';
import { prazo, hojeIso, diasEntre } from '../lib/datas.js';
import { alternarStatus, navegar, rolarAte } from '../lib/acoes.js';
import { abrirModal } from '../lib/modais.js';
import { sair, sairDemo } from '../lib/sessao.js';
import { cx, iconeBtn } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Avatar } from './Avatar.jsx';

/** Contas a pagar vencidas ou que vencem nos próximos `dias`. */
function contasProximas(dias) {
  const hoje = hojeIso();
  return pendentes().filter(t => t.tipo === 'saida' && diasEntre(hoje, t.dataEf) <= dias);
}

/** Topo: migalhas, sino de avisos e menu do usuário. */
export function Topo({ rotulo, popover, aoAlternarPopover, aoFecharPopover, aoAbrirMenu }) {
  const estado = useEstado();
  const urgentes = estado.carregado ? contasProximas(3).length : 0;

  return (
    <header className="sticky top-0 z-50 flex h-17 items-center gap-3 border-b border-borda bg-white/92 px-4 backdrop-blur-[8px] sm:gap-4 sm:px-5 lg:h-20 lg:px-10">
      <button className={cx(iconeBtn(), 'lg:hidden')} onClick={aoAbrirMenu} aria-label="Abrir menu"><span><Icone nome="menu" /></span></button>
      <nav className="flex min-w-0 items-center gap-2.5 text-md text-texto-2 [&_svg]:size-4" aria-label="Você está em">
        <span className="max-sm:hidden">{estado.contexto === 'empresa' ? 'Finanças da empresa' : 'Finanças pessoais'}</span>
        <span className="max-sm:hidden"><Icone nome="chev-dir" /></span>
        <strong className="font-bold text-texto">{rotulo}</strong>
      </nav>

      <div className="ml-auto flex items-center gap-3.5">
        <span className="hidden items-center gap-1.75 text-xs text-texto-2 lg:inline-flex [&_svg]:size-4"><span><Icone nome="escudo" /></span>Seu espaço, seguro</span>
        <button className={cx(iconeBtn(), '[&_svg]:size-5.25')} data-popover aria-haspopup="true" aria-expanded={popover === 'avisos'}
                aria-label={urgentes ? `Avisos: ${plural(urgentes, 'conta vencendo', 'contas vencendo')}` : 'Avisos'}
                onClick={() => aoAlternarPopover('avisos')}>
          <span><Icone nome="sino" /></span>
          {urgentes > 0 && <i className="absolute top-2 right-2.25 size-2 rounded-full bg-laranja-600 shadow-[0_0_0_2px_#fff]" />}
        </button>
        <Avatar data-popover aria-haspopup="menu" aria-expanded={popover === 'usuario'} aria-label="Sua conta"
                onClick={() => aoAlternarPopover('usuario')} />
      </div>

      {popover === 'avisos'  && <PopoverAvisos aoFechar={aoFecharPopover} />}
      {popover === 'usuario' && <PopoverUsuario aoFechar={aoFecharPopover} />}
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
        'sm:right-5 sm:left-auto lg:top-18 lg:right-10',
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
        <p className="flex items-center gap-2 px-3 py-4 text-sm text-texto-2 [&_svg]:text-verde-600">
          <Icone nome="check" />Nenhuma conta vencendo nos próximos 7 dias.
        </p>
      )}
      <button
        className={cx(itemPopover, 'mt-1.5 justify-between rounded-t-none rounded-b-lg border-t border-borda text-verde-700 [&_svg]:size-3.75')}
        onClick={() => { aoFechar(); navegar('projecoes'); rolarAte('pendentes'); }}
      >
        Ver todas as pendentes<Icone nome="seta-dir" />
      </button>
    </Popover>
  );
}

function PopoverUsuario({ aoFechar }) {
  const { demo, usuario } = useEstado();
  return (
    <Popover largura="sm:w-67.5" papel="menu">
      <TopoPopover
        titulo={demo ? 'Modo demonstração' : (usuario?.nome || '')}
        sub={demo ? 'Nada aqui é salvo' : (usuario?.email || '')}
      />
      <button className={cx(itemPopover, '[&_svg]:text-texto-2')} onClick={() => { aoFechar(); abrirModal('ajuda'); }}>
        <Icone nome="ajuda" />Ajuda e orientações
      </button>
      <button className={cx(itemPopover, 'text-vermelho-600')} onClick={() => { aoFechar(); if (demo) sairDemo(); else sair(); }}>
        <Icone nome="sair" />{demo ? 'Entrar com minha conta' : 'Sair da conta'}
      </button>
    </Popover>
  );
}

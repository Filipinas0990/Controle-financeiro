import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { estudos, inicioDaSemana } from '../../lib/estudos.js';
import { abrirModal } from '../../lib/modais.js';
import { hojeIso } from '../../lib/datas.js';
import { btn, card, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { comecarFoco, corDe, fmtMinutos } from './pecas.jsx';

/* Aba Matérias: cada uma com a cor, a meta da semana e o tempo estudado. */

export function Materias() {
  const { materias, sessoes, baralhos } = useLoja(estudos);
  const [verArquivadas, setVerArquivadas] = useState(false);
  const hoje = hojeIso();
  const semana = inicioDaSemana(hoje);
  const ativas = materias.filter(m => !m.arquivada);
  const arquivadas = materias.filter(m => m.arquivada);

  const contas = m => {
    const daMateria = sessoes.filter(s => s.materia_id === m.id);
    return {
      semana: daMateria.reduce((t, s) => t + (s.data >= semana && s.data <= hoje ? s.minutos : 0), 0),
      total: daMateria.reduce((t, s) => t + s.minutos, 0),
      baralhos: baralhos.filter(b => b.materia_id === m.id).length,
    };
  };

  const cartao = m => {
    const c = contas(m);
    const cor = corDe(m);
    return (
      <li key={m.id} className={cx(card(), 'gap-3', m.arquivada && 'opacity-70')}>
        <div className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-4.5', cor.suave)}><Icone nome="capelo" /></span>
            <b className="truncate text-md" title={m.nome}>{m.nome}</b>
          </span>
          <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => abrirModal('materia', { materia: m })} aria-label={`Editar ${m.nome}`} title="Editar">
            <Icone nome="editar" />
          </button>
        </div>
        {m.meta_semana_min ? (
          <div className="flex flex-col gap-1.5">
            <span className="flex justify-between text-xs text-texto-2">
              <span>Semana</span><span className="font-mono tabular-nums">{fmtMinutos(c.semana)} / {fmtMinutos(m.meta_semana_min)}</span>
            </span>
            <span className="h-2 overflow-hidden rounded-full bg-superficie-2">
              <span className={cx('block h-full rounded-full', cor.ponto)} style={{ width: `${Math.min(100, (c.semana / m.meta_semana_min) * 100)}%` }} />
            </span>
          </div>
        ) : <p className="text-xs text-texto-2">Semana: <span className="font-mono tabular-nums">{fmtMinutos(c.semana)}</span> · sem meta</p>}
        <p className="text-xs text-texto-3">{fmtMinutos(c.total)} no último ano{c.baralhos ? ` · ${c.baralhos} ${c.baralhos === 1 ? 'baralho' : 'baralhos'}` : ''}</p>
        {!m.arquivada && (
          <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'mt-auto self-start')} onClick={() => comecarFoco({ materia_id: m.id })}>
            <Icone nome="cronometro" />Focar nesta
          </button>
        )}
      </li>
    );
  };

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-texto-2">
        {ativas.length ? 'Dê uma meta de horas por semana para ver quanto falta.' : 'Cadastre o que você estuda: cada matéria ganha uma cor e o seu tempo.'}
      </p>
      <button type="button" className={btn('secundario')} onClick={() => abrirModal('materia')}><Icone nome="mais" />Nova matéria</button>
    </div>
    {ativas.length > 0 && <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{ativas.map(cartao)}</ul>}
    {arquivadas.length > 0 && (
      <div className="flex flex-col gap-3">
        <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'self-start')} onClick={() => setVerArquivadas(v => !v)} aria-expanded={verArquivadas}>
          <Icone nome={verArquivadas ? 'chev-baixo' : 'chev-dir'} />{arquivadas.length} {arquivadas.length === 1 ? 'arquivada' : 'arquivadas'}
        </button>
        {verArquivadas && <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{arquivadas.map(cartao)}</ul>}
      </div>
    )}
  </>;
}

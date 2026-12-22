import { useEffect, useMemo, useRef, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { pilhaModais, abrirModal } from '../../lib/modais.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import {
  HORIZONTES, FONTES, metasDoContexto, filtrarMetas, ordenarMetas, areasDaRoda, revisoesDaVez, acharMeta,
} from '../../lib/metas.js';
import { ComMenu, Opcoes, digitando } from '../tarefas/pecas.jsx';
import { CartaoMeta, abrirMeta } from './pecas.jsx';
import { AvisoRevisao } from './Revisoes.jsx';

/* ------------------------------------------------------------------ *
 *  Ativas e pausadas: busca, filtros (área, horizonte, origem), os
 *  cartões e, no topo, a revisão que estiver na vez.
 * ------------------------------------------------------------------ */

const ORIGENS = [
  ['manual', 'Atualizadas por você'], ['dinheiro', 'Em dinheiro'],
  ...Object.entries(FONTES).map(([k, f]) => [k, `De ${f.rotulo}`]),
];

const EXEMPLOS = [
  { titulo: 'Ler 12 livros', alvo: 12, unidade: 'livros', horizonte: 'ano' },
  { titulo: 'Juntar a reserva de emergência', alvo: 10000, dinheiro: true, area: 'financas' },
  { titulo: 'Correr 100 km', alvo: 100, unidade: 'km', horizonte: 'trimestre', area: 'saude' },
];

function Filtro({ rotulo, valor, opcoes, aoMudar }) {
  const ativo = opcoes.find(o => o.valor === valor);
  return (
    <ComMenu largura={240} botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={alternar} {...a}
              className={cx('inline-flex h-8.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.75 text-xs font-semibold transition-colors',
                ativo ? 'border-marca-600/40 bg-marca-50 text-marca-800' : 'border-borda bg-superficie text-texto-2 hover:border-borda-forte hover:text-texto')}>
        {ativo ? ativo.rotulo : rotulo}<Icone nome="chev-baixo" className="size-3.5" />
      </button>
    )}>
      {fechar => (
        <Opcoes opcoes={[{ valor: null, rotulo: `Qualquer ${rotulo.toLowerCase()}` }, ...opcoes]} valor={valor ?? null}
                aoEscolher={(v) => { aoMudar(v); fechar(); }} />
      )}
    </ComMenu>
  );
}

export function ListaMetas({ ctx, padrao, atalhos }) {
  const estado = useEstado();
  const pilha = useLoja(pilhaModais);
  const [situacao, setSituacao] = useState('ativa');
  const [filtro, setFiltro] = useState({ area: null, horizonte: null, origem: null, busca: '' });
  const [foco, setFoco] = useState(-1);
  const busca = useRef(null);

  const doCtx = metasDoContexto(estado.metas, ctx);
  const contagem = { ativa: doCtx.filter(x => x.estado === 'ativa').length, pausada: doCtx.filter(x => x.estado === 'pausada').length };
  const lista = useMemo(() => ordenarMetas(filtrarMetas(doCtx, { ...filtro, estado: situacao })), [doCtx, filtro, situacao]);
  const filtrando = filtro.area || filtro.horizonte || filtro.origem || filtro.busca;
  const daVez = revisoesDaVez().find(r => ['pendente', 'rascunho'].includes(r.situacao));

  // J/K andam pelos cartões, Enter abre, U atualiza o número, F busca.
  useEffect(() => {
    if (!atalhos) return undefined;
    const aoTeclar = (e) => {
      if (pilha.length || e.ctrlKey || e.metaKey || e.altKey || digitando() || new URLSearchParams(location.hash.split('?')[1] ?? '').get('m')) return;
      const k = e.key.toLowerCase();
      if (k === 'j' || k === 'k') {
        e.preventDefault();
        const novo = Math.max(0, Math.min(lista.length - 1, foco + (k === 'j' ? 1 : -1)));
        setFoco(novo);
        document.querySelector(`[data-meta="${lista[novo]?.id}"]`)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && lista[foco]) {
        e.preventDefault();
        abrirMeta(lista[foco].id);
      } else if (k === 'u' && lista[foco]) {
        const meta = acharMeta(lista[foco].id);
        if (meta && meta.formato !== 'okr' && !meta.fonte) { e.preventDefault(); abrirModal('atualizar-meta', { metaId: meta.id }); }
      } else if (k === 'f' || k === '/') {
        e.preventDefault();
        busca.current?.focus();
      }
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  });

  const mudar = campos => { setFiltro(f => ({ ...f, ...campos })); setFoco(-1); };

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] text-texto sm:text-[30px]">Metas</h1>
          <p className="mt-1 text-sm text-texto-2 max-sm:hidden">O que você quer alcançar, com número e prazo. Sem pressa e sem cobrança.</p>
        </div>
        <button type="button" className={cx(btn('marca'), 'rounded-xl max-sm:h-10 max-sm:px-3.5 lg:hidden')} onClick={() => abrirModal('nova-meta', { padrao })}>
          <Icone nome="mais" /><span className="max-sm:hidden!">Nova meta</span><span className="sm:hidden!">Nova</span>
        </button>
      </header>

      {daVez && <AvisoRevisao revisao={daVez} />}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-borda bg-superficie-2 p-0.75" role="tablist" aria-label="Situação">
          {[['ativa', 'Ativas'], ['pausada', 'Pausadas']].map(([v, r]) => (
            <button key={v} type="button" role="tab" aria-selected={situacao === v} onClick={() => { setSituacao(v); setFoco(-1); }}
                    className={cx('flex h-7.5 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors',
                      situacao === v ? 'bg-superficie text-texto shadow-opcao' : 'text-texto-2 hover:text-texto')}>
              {r}<span className="text-texto-3">{contagem[v]}</span>
            </button>
          ))}
        </div>
        <label className="relative min-w-40 flex-1 sm:max-w-64">
          <Icone nome="busca" className="pointer-events-none absolute top-1/2 left-2.75 size-4 -translate-y-1/2 text-texto-3" />
          <input ref={busca} value={filtro.busca} onChange={e => mudar({ busca: e.target.value })} placeholder="Buscar metas" aria-label="Buscar metas"
                 onKeyDown={e => { if (e.key === 'Escape') { mudar({ busca: '' }); e.currentTarget.blur(); } }}
                 className="h-8.5 w-full rounded-lg border border-borda bg-superficie pr-3 pl-8.5 text-sm placeholder:text-texto-3 focus:border-marca-600 focus:outline-none sem-hover:text-[16px]" />
        </label>
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] max-sm:w-[calc(100%+1.5rem)] sm:mx-0 sm:overflow-visible sm:px-0">
          {ctx !== 'trabalho' && (
            <Filtro rotulo="Área" valor={filtro.area} aoMudar={v => mudar({ area: v })}
                    opcoes={areasDaRoda().map(a => ({ valor: a.chave, rotulo: a.nome }))} />
          )}
          <Filtro rotulo="Horizonte" valor={filtro.horizonte} aoMudar={v => mudar({ horizonte: v })}
                  opcoes={Object.entries(HORIZONTES).map(([v, r]) => ({ valor: v, rotulo: r }))} />
          <Filtro rotulo="Origem" valor={filtro.origem} aoMudar={v => mudar({ origem: v })}
                  opcoes={ORIGENS.map(([v, r]) => ({ valor: v, rotulo: r }))} />
          {filtrando && (
            <button type="button" onClick={() => mudar({ area: null, horizonte: null, origem: null, busca: '' })}
                    className="h-8.5 shrink-0 cursor-pointer rounded-lg px-2 text-xs font-semibold text-texto-2 hover:text-texto">Limpar</button>
          )}
        </div>
      </div>

      {lista.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">
          {lista.map((meta, i) => <CartaoMeta key={meta.id} meta={meta} focada={i === foco} aoFocar={() => setFoco(i)} />)}
        </div>
      ) : (
        <SemMetas filtrando={filtrando} situacao={situacao} vazio={!doCtx.length} padrao={padrao} />
      )}
    </div>
  );
}

function SemMetas({ filtrando, situacao, vazio, padrao }) {
  if (filtrando) return <p className="rounded-2xl border border-dashed border-borda px-4 py-10 text-center text-sm text-texto-2">Nenhuma meta com esses filtros.</p>;
  if (situacao === 'pausada') return <p className="rounded-2xl border border-dashed border-borda px-4 py-10 text-center text-sm text-texto-2">Nenhuma meta pausada. Pausar é para quando a vida pede uma pausa: o prazo fica, a cobrança não.</p>;
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-borda px-5 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-700 [&_svg]:size-6"><Icone nome="alvo" /></span>
      <strong className="text-lg">{vazio ? 'Sua primeira meta' : 'Tudo concluído por aqui'}</strong>
      <p className="max-w-[46ch] text-sm text-texto-2">
        {vazio
          ? 'Um alvo, um número e, se quiser, um prazo. O progresso pode vir sozinho das suas tarefas, treinos, estudos ou lançamentos.'
          : 'Nenhuma meta ativa agora. Que tal escolher a próxima?'}
      </p>
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        {EXEMPLOS.map(x => (
          <button key={x.titulo} type="button" onClick={() => abrirModal('nova-meta', { padrao: { ...padrao, ...x } })}
                  className="cursor-pointer rounded-full border border-borda bg-superficie px-3 py-1.5 text-xs font-semibold text-texto-2 hover:border-marca-600/40 hover:text-marca-800">
            {x.titulo}
          </button>
        ))}
      </div>
      <button type="button" className={cx(btn('marca'), 'mt-1 rounded-xl')} onClick={() => abrirModal('nova-meta', { padrao })}>
        <Icone nome="mais" />Nova meta
      </button>
    </div>
  );
}

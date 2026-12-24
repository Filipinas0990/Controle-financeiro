import { useEffect, useLayoutEffect, useRef } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { useRota } from '../../hooks/useRota.js';
import { pilhaModais, abrirModal } from '../../lib/modais.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Vazio, textoVazio } from '../../componentes/EstadoVazio.jsx';
import { LIMITES_METAS, CONTEXTOS_META, abertas, metasDoContexto, revisoesPendentes, periodoDe } from '../../lib/metas.js';
import { hojeIso } from '../../lib/datas.js';
import { partesDaRota, digitando, Tecla, BarraProgresso, ComMenu, Opcoes } from '../tarefas/pecas.jsx';
import { useContextoMetas, EscolhaContexto } from './pecas.jsx';
import { ListaMetas } from './ListaMetas.jsx';
import { GavetaMeta } from './GavetaMeta.jsx';
import { RodaDaVida } from './RodaDaVida.jsx';
import { Horizontes } from './Horizontes.jsx';
import { Revisoes, FluxoRevisao } from './Revisoes.jsx';
import { Arquivadas } from './Arquivadas.jsx';

/* ------------------------------------------------------------------ *
 *  Metas (#/metas/<aba>/…?m=<meta>)
 *
 *  Ativas · Roda da vida · Horizontes · Revisões · Arquivadas, com o
 *  filtro Vida / Trabalho / Tudo. A meta aberta fica no endereço (?m=),
 *  em gaveta por cima da tela. Na demonstração fica desligado: os dados
 *  moram na conta.
 * ------------------------------------------------------------------ */

const ITENS = [
  ['ativas', 'Ativas', 'alvo', 'A'],
  ['roda', 'Roda da vida', 'roda', 'R'],
  ['horizontes', 'Horizontes', 'horizonte', 'H'],
  ['revisoes', 'Revisões', 'repetir', 'V'],
  ['arquivadas', 'Arquivadas', 'arquivo', 'Q'],
];
const IR_PARA = Object.fromEntries(ITENS.map(([chave, , , tecla]) => [tecla.toLowerCase(), chave]));

export const ATALHOS_METAS = [
  ['C', 'Nova meta'], ['J / K', 'Descer / subir nas metas'], ['Enter', 'Abrir a meta'], ['U', 'Atualizar o número da meta marcada'],
  ['F', 'Buscar'], ['G A', 'Ativas'], ['G R', 'Roda da vida'], ['G H', 'Horizontes'], ['G V', 'Revisões'], ['G Q', 'Arquivadas'],
  ['Ctrl Enter', 'Na revisão: próximo passo'], ['?', 'Esta lista'], ['Esc', 'Fechar'],
];

/** O que uma meta nova já traz, conforme a tela aberta. */
function padraoDaTela(aba, sub, ctx) {
  const padrao = ctx === 'tudo' ? {} : { contexto: ctx };
  if (aba === 'horizontes' && sub && sub !== 'personalizado') return { ...padrao, horizonte: sub, periodo: periodoDe(sub, hojeIso()) };
  return padrao;
}

export function Metas() {
  const estado = useEstado();
  const pilha = useLoja(pilhaModais);
  const rota = useRota();
  const { partes, caminho } = partesDaRota(rota);
  const m = new URLSearchParams(rota.split('?')[1] ?? '').get('m');
  const [, aba = '', sub, extra] = partes;
  const [ctx, setCtx] = useContextoMetas();

  useEffect(() => { if (!aba && !estado.demo) location.replace('#/metas/ativas'); }, [aba, estado.demo]);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [caminho]);

  // Atalhos: C nova meta, G + letra para ir, ? lista. Desligáveis em Ajustes → Finanças.
  const esperandoG = useRef(0);
  const atalhos = estado.prefsMetas?.atalhos !== false;
  useEffect(() => {
    if (estado.demo || !atalhos) return undefined;
    const aoTeclar = (e) => {
      if (pilha.length || e.ctrlKey || e.metaKey || e.altKey || digitando()) return;
      const k = e.key.toLowerCase();
      if (Date.now() - esperandoG.current < 1200 && IR_PARA[k]) {
        e.preventDefault();
        esperandoG.current = 0;
        location.hash = `#/metas/${IR_PARA[k]}`;
        return;
      }
      if (k === 'g') { esperandoG.current = Date.now(); return; }
      if (e.key === '?') { e.preventDefault(); abrirModal('atalhos-metas', { lista: ATALHOS_METAS }); return; }
      if (k === 'c' && !m) { e.preventDefault(); abrirModal('nova-meta', { padrao: padraoDaTela(aba, sub, ctx) }); }
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  });

  if (estado.demo) {
    return (
      <Vazio icone="alvo" titulo="Metas ficam na sua conta" pagina>
        <p className={textoVazio}>Metas com número e prazo, roda da vida e revisões precisam de uma conta. Entre para usar.</p>
      </Vazio>
    );
  }

  let conteudo;
  if (!estado.metasCarregadas) conteudo = <p className="py-16 text-center text-md text-texto-2">Carregando metas…</p>;
  else if (aba === 'roda') conteudo = <RodaDaVida ctx={ctx} />;
  else if (aba === 'horizontes') conteudo = <Horizontes ctx={ctx} horizonte={sub} periodo={extra} />;
  else if (aba === 'revisoes') conteudo = sub && extra ? <FluxoRevisao tipo={sub} periodo={extra} /> : <Revisoes />;
  else if (aba === 'arquivadas') conteudo = <Arquivadas ctx={ctx} />;
  else conteudo = <ListaMetas ctx={ctx} padrao={padraoDaTela(aba, sub, ctx)} atalhos={atalhos} />;

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row lg:items-start lg:gap-7">
      {/* No passo a passo da revisão, o celular mostra só a revisão. */}
      <Navegacao aba={aba || 'ativas'} ctx={ctx} setCtx={setCtx} padrao={padraoDaTela(aba, sub, ctx)}
                 className={aba === 'revisoes' && sub && extra ? 'max-lg:hidden' : ''} />
      <div className="min-w-0 flex-1">{conteudo}</div>
      {m && <GavetaMeta id={m} />}
    </section>
  );
}

/* ---------- Segunda coluna ---------- */

function ItemNav({ href, ativo, icone, rotulo, conta, destaque, tecla }) {
  return (
    <a
      href={href}
      aria-current={ativo ? 'page' : undefined}
      className={cx(
        'group flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-sm no-underline transition-colors duration-150 max-lg:h-8.5 max-lg:rounded-full max-lg:border max-lg:px-3',
        ativo ? 'bg-marca-50 font-semibold text-marca-800 max-lg:border-marca-600/40' : 'text-texto-2 hover:bg-superficie-2 hover:text-texto max-lg:border-borda max-lg:bg-superficie',
      )}
    >
      <Icone nome={icone} className="size-4.25 shrink-0" />
      <span className="truncate">{rotulo}</span>
      {destaque > 0 && <span className="grid size-4.5 place-items-center rounded-full bg-amarelo-600 text-[10px] font-bold text-superficie lg:ml-auto" title="Revisões para fazer">{destaque}</span>}
      {!destaque && conta > 0 && <span className="text-2xs font-semibold text-texto-3 lg:ml-auto">{conta}</span>}
      {tecla && !destaque && !conta && <span className="ml-auto hidden opacity-0 group-hover:opacity-100 lg:inline"><Tecla>G {tecla}</Tecla></span>}
    </a>
  );
}

const NOMES_CONTEXTO = [['vida', CONTEXTOS_META.vida], ['trabalho', CONTEXTOS_META.trabalho], ['tudo', 'Tudo']];

/** Vida / Trabalho / Tudo no celular: um botão que abre a escolha embaixo da tela. */
function ContextoCompacto({ valor, aoMudar }) {
  const nome = NOMES_CONTEXTO.find(([v]) => v === valor)?.[1] ?? 'Tudo';
  return (
    <ComMenu largura={200} alinhar="fim" titulo="Mostrar metas de" botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={alternar} {...a} aria-label={`Mostrar metas de: ${nome}`}
              className="inline-flex h-8.5 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-borda bg-superficie pr-2.5 pl-3 text-sm font-semibold text-texto lg:hidden">
        {nome}<Icone nome="chev-baixo" className="size-3.5 text-texto-3" />
      </button>
    )}>
      {fechar => (
        <Opcoes opcoes={NOMES_CONTEXTO.map(([v, r]) => ({ valor: v, rotulo: r }))} valor={valor}
                aoEscolher={(v) => { aoMudar(v); fechar(); }} />
      )}
    </ComMenu>
  );
}

function Navegacao({ aba, ctx, setCtx, padrao, className = '' }) {
  const estado = useEstado();
  const emAberto = abertas(estado.metas);
  const doCtx = abertas(metasDoContexto(estado.metas, ctx));
  const pendentes = revisoesPendentes().length;
  const pct = Math.min(100, Math.round((emAberto.length / LIMITES_METAS.abertas) * 100));

  return (
    <nav aria-label="Metas" className={cx('flex shrink-0 flex-col gap-3 lg:sticky lg:top-4 lg:w-56', className)}>
      <button type="button" className={cx(btn('marca'), 'rounded-xl max-lg:hidden')} onClick={() => abrirModal('nova-meta', { padrao })}>
        <Icone nome="mais" />Nova meta<span className="ml-auto rounded bg-sobre-marca/15 px-1.5 font-mono text-[10px]">C</span>
      </button>

      <EscolhaContexto valor={ctx} aoMudar={setCtx} className="w-full max-lg:hidden" />

      {/* No celular: as seções rolam de lado e Vida / Trabalho / Tudo vira um botão no fim da mesma linha. */}
      <div className="flex items-center gap-2 lg:block">
        <div className="-ml-3 flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-0.5 pl-3 [scrollbar-width:none] max-lg:[mask-image:linear-gradient(to_right,#000_88%,transparent)] max-lg:pr-6 sm:ml-0 sm:pl-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:py-0">
          {ITENS.map(([chave, rotulo, icone, tecla]) => (
            <ItemNav key={chave} href={`#/metas/${chave}`} ativo={aba === chave} icone={icone} rotulo={rotulo} tecla={tecla}
                     conta={chave === 'ativas' ? doCtx.length : null} destaque={chave === 'revisoes' ? pendentes : 0} />
          ))}
        </div>
        <ContextoCompacto valor={ctx} aoMudar={setCtx} />
      </div>

      <div className="flex flex-col gap-1.5 rounded-xl border border-borda px-3 py-2.5 max-lg:hidden">
        <div className="flex items-center justify-between text-2xs text-texto-2">
          <span><b className="text-texto">{emAberto.length}</b> de {LIMITES_METAS.abertas} metas abertas</span>
          <button type="button" onClick={() => abrirModal('atalhos-metas', { lista: ATALHOS_METAS })} className="cursor-pointer font-semibold text-texto-3 hover:text-texto">Atalhos</button>
        </div>
        <BarraProgresso pct={pct} cor={pct > 90 ? 'var(--color-vermelho-600)' : 'var(--color-marca-600)'} />
      </div>
    </nav>
  );
}

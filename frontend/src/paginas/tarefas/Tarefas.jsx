import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { useRota } from '../../hooks/useRota.js';
import { pilhaModais, abrirModal } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Vazio, textoVazio } from '../../componentes/EstadoVazio.jsx';
import {
  LIMITES_TAREFAS, CONJUNTOS, CONTEXTOS, listasDaConta, visoesDaConta, acharLista, acharProjeto, tarefasEmUso, garantirListaInicial,
} from '../../lib/tarefas.js';
import { partesDaRota, digitando, Tecla, BarraProgresso, ComMenu } from './pecas.jsx';
import { VisaoTarefas } from './VisaoTarefas.jsx';
import { GavetaTarefa } from './GavetaTarefa.jsx';
import { Projetos, ProjetoDetalhe } from './Projetos.jsx';
import { Visoes, baseDeChave } from './Visoes.jsx';
import { Roteiro } from './Roteiro.jsx';
import { Lixeira } from './Lixeira.jsx';

/* ------------------------------------------------------------------ *
 *  Tarefas (#/tarefas/<aba>/<id>?t=<tarefa>)
 *
 *  Minhas tarefas · Projetos · Visões · Roteiro · cada lista ·
 *  Arquivadas · Lixeira. A tarefa aberta fica no endereço (?t=), em
 *  gaveta por cima da tela. Na demonstração fica desligado: os dados
 *  moram na conta. Primeira visita cria a lista "Pessoal" (PES).
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');

const ITENS = [
  ['minhas', 'Minhas tarefas', 'tarefas', 'M'],
  ['projetos', 'Projetos', 'camadas', 'P'],
  ['visoes', 'Visões', 'filtro', 'V'],
  ['roteiro', 'Roteiro', 'roteiro', 'R'],
];
const SISTEMA = [['arquivadas', 'Arquivadas', 'arquivo', 'A'], ['lixeira', 'Lixeira', 'lixeira', 'X']];
const IR_PARA = { m: 'minhas', p: 'projetos', v: 'visoes', r: 'roteiro', a: 'arquivadas', x: 'lixeira' };

export function Tarefas() {
  const estado = useEstado();
  const pilha = useLoja(pilhaModais);
  const { partes, t } = partesDaRota(useRota());
  const [, aba = '', id, sub] = partes;
  const conferiu = useRef(false);

  // #/tarefas → Minhas tarefas
  useEffect(() => { if (!aba && !estado.demo) location.replace('#/tarefas/minhas'); }, [aba, estado.demo]);
  // Outra tela começa do topo; abrir a gaveta não mexe na rolagem.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [aba, id, sub]);

  useEffect(() => {
    if (estado.demo || !estado.tarefasCarregadas || conferiu.current) return;
    conferiu.current = true;
    if (!estado.listasTarefas.length) garantirListaInicial().catch(avisar);
  }, [estado.demo, estado.tarefasCarregadas, estado.listasTarefas.length]);

  // Atalhos: C nova tarefa, Shift+C com todos os campos, G + letra para ir.
  const padraoDaTela = () => {
    if (aba === 'listas' && id) return { lista_id: id };
    if (aba === 'projetos' && id) return { projeto_id: id, lista_id: acharProjeto(id)?.lista_id ?? undefined };
    return {};
  };
  const esperandoG = useRef(0);
  useEffect(() => {
    if (estado.demo) return undefined;
    const aoTeclar = (e) => {
      if (pilha.length || e.ctrlKey || e.metaKey || e.altKey || digitando()) return;
      const k = e.key.toLowerCase();
      if (Date.now() - esperandoG.current < 1200 && IR_PARA[k]) {
        e.preventDefault();
        esperandoG.current = 0;
        location.hash = `#/tarefas/${IR_PARA[k]}`;
        return;
      }
      if (k === 'g') { esperandoG.current = Date.now(); return; }
      if (k === 'c' && !t) {
        e.preventDefault();
        abrirModal('nova-tarefa', { padrao: padraoDaTela(), completo: e.shiftKey });
      }
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  });

  if (estado.demo) {
    return (
      <Vazio icone="tarefas" titulo="Tarefas ficam na sua conta" pagina>
        <p className={textoVazio}>Listas, projetos, roteiro e o histórico das tarefas precisam de uma conta. Entre para usar.</p>
      </Vazio>
    );
  }

  let conteudo;
  if (!estado.tarefasCarregadas) {
    conteudo = <p className="py-16 text-center text-md text-texto-2">Carregando tarefas…</p>;
  } else if (aba === 'listas' && id) {
    const lista = acharLista(id);
    conteudo = lista ? (
      <VisaoTarefas
        chave={`lista:${id}`}
        titulo={lista.nome}
        subtitulo={`${lista.chave} · ${CONTEXTOS[lista.contexto]} · estados ${CONJUNTOS[lista.estados].rotulo.toLowerCase()}`}
        base={x => x.lista_id === id}
        novaPadrao={{ lista_id: id }}
        estadosQuadro={CONJUNTOS[lista.estados].estados}
        cabecalho={(
          <button type="button" className={btn('secundario')} onClick={() => abrirModal('lista-tarefas', { listaId: id })}>
            <Icone nome="editar" />Editar lista
          </button>
        )}
      />
    ) : <NaoAchou texto="Esta lista não existe mais." />;
  } else if (aba === 'projetos') {
    conteudo = id ? <ProjetoDetalhe id={id} sub={sub} /> : <Projetos />;
  } else if (aba === 'visoes') {
    const visao = id ? estado.visoesTarefas.find(v => v.id === id) : null;
    const baseVisao = String(visao?.config?.base ?? '');
    const listaDaVisao = baseVisao.startsWith('lista:') ? acharLista(baseVisao.slice(6)) : null;
    conteudo = !id ? <Visoes /> : visao ? (
      <VisaoTarefas
        key={visao.id} chave={`visao:${visao.id}`} visao={visao} titulo={visao.nome} subtitulo="Visão salva"
        base={baseDeChave(visao.config?.base)}
        estadosQuadro={listaDaVisao ? CONJUNTOS[listaDaVisao.estados].estados : undefined}
        novaPadrao={listaDaVisao ? { lista_id: listaDaVisao.id } : {}}
      />
    ) : <NaoAchou texto="Esta visão não existe mais." />;
  } else if (aba === 'roteiro') {
    conteudo = <Roteiro />;
  } else if (aba === 'arquivadas') {
    conteudo = <VisaoTarefas chave="arquivadas" modo="arquivadas" titulo="Arquivadas" subtitulo="Fora das listas, mas guardadas. Contam no total da conta." />;
  } else if (aba === 'lixeira') {
    conteudo = <Lixeira />;
  } else {
    conteudo = (
      <VisaoTarefas chave="minhas" titulo="Minhas tarefas" subtitulo="Tudo o que está nas suas listas." />
    );
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row lg:items-start lg:gap-7">
      <Navegacao aba={aba} id={id} />
      <div className="min-w-0 flex-1">{conteudo}</div>
      {t && <GavetaTarefa id={t} />}
    </section>
  );
}

function NaoAchou({ texto }) {
  return (
    <Vazio icone="busca" titulo="Não encontrado">
      <p className={textoVazio}>{texto}</p>
      <a href="#/tarefas/minhas" className={cx(btn('secundario'), 'mt-2')}>Ir para Minhas tarefas</a>
    </Vazio>
  );
}

/* ---------- Segunda coluna ---------- */

function ItemNav({ href, ativo, icone, rotulo, conta, tecla, extra }) {
  return (
    <a
      href={href}
      aria-current={ativo ? 'page' : undefined}
      className={cx(
        'group flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-sm no-underline transition-colors duration-150 max-lg:h-8.5 max-lg:rounded-full max-lg:border max-lg:px-3',
        ativo ? 'bg-marca-50 font-semibold text-marca-800 max-lg:border-marca-600/40' : 'text-texto-2 hover:bg-superficie-2 hover:text-texto max-lg:border-borda max-lg:bg-superficie',
      )}
    >
      {extra ?? <Icone nome={icone} className="size-4.25 shrink-0" />}
      <span className="truncate">{rotulo}</span>
      {conta != null && conta > 0 && <span className="ml-auto text-2xs font-semibold text-texto-3">{conta}</span>}
      {tecla && <span className="ml-auto hidden opacity-0 group-hover:opacity-100 lg:inline"><Tecla>G {tecla}</Tecla></span>}
    </a>
  );
}

function Navegacao({ aba, id }) {
  const estado = useEstado();
  const listas = listasDaConta();
  const visoes = visoesDaConta();
  const emUso = tarefasEmUso();
  const pct = Math.min(100, Math.round((emUso / LIMITES_TAREFAS.tarefas) * 100));
  const naLixeira = estado.tarefas.filter(x => x.excluida_em).length;
  const [abrirListas, setAbrirListas] = useState(true);

  return (
    <nav aria-label="Tarefas" className="flex shrink-0 flex-col gap-3 lg:sticky lg:top-4 lg:w-56">
      <button type="button" className={cx(btn('marca'), 'rounded-xl max-lg:hidden')} onClick={() => abrirModal('nova-tarefa', { padrao: aba === 'listas' && id ? { lista_id: id } : {} })}>
        <Icone nome="mais" />Nova tarefa<span className="ml-auto rounded bg-sobre-marca/15 px-1.5 font-mono text-[10px]">C</span>
      </button>

      <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0">
        {ITENS.map(([chave, rotulo, icone, tecla]) => (
          <ItemNav key={chave} href={`#/tarefas/${chave}`} ativo={aba === chave || (!aba && chave === 'minhas')} icone={icone} rotulo={rotulo} tecla={tecla} />
        ))}
        {/* No celular, as listas e as de sistema vêm na mesma faixa. */}
        {listas.map(l => (
          <span key={l.id} className="lg:hidden">
            <ItemNav href={`#/tarefas/listas/${l.id}`} ativo={aba === 'listas' && id === l.id} rotulo={l.nome}
                     extra={<span className="font-mono text-[10px] font-bold text-texto-3">{l.chave}</span>} />
          </span>
        ))}
        <button type="button" onClick={() => abrirModal('lista-tarefas', {})} aria-label="Nova lista"
                className="flex h-8.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-borda-forte px-3 text-sm text-texto-2 hover:text-texto lg:hidden">
          <Icone nome="mais" className="size-3.5" />Lista
        </button>
        {SISTEMA.map(([chave, rotulo, icone]) => (
          <span key={chave} className="lg:hidden"><ItemNav href={`#/tarefas/${chave}`} ativo={aba === chave} icone={icone} rotulo={rotulo} /></span>
        ))}
      </div>

      {visoes.length > 0 && (
        <div className="flex flex-col gap-0.5 max-lg:hidden">
          <p className="px-2.5 pb-1 text-2xs font-bold uppercase tracking-wider text-texto-3">Visões salvas</p>
          {visoes.slice(0, 6).map(v => (
            <ItemNav key={v.id} href={`#/tarefas/visoes/${v.id}`} ativo={aba === 'visoes' && id === v.id} icone="estrela" rotulo={v.nome} />
          ))}
        </div>
      )}

      <div className="flex flex-col gap-0.5 max-lg:hidden">
        <div className="flex items-center px-2.5 pb-1">
          <button type="button" onClick={() => setAbrirListas(a => !a)} className="flex flex-1 cursor-pointer items-center gap-1 text-2xs font-bold uppercase tracking-wider text-texto-3 hover:text-texto-2">
            Listas<Icone nome="chev-baixo" className={cx('size-3 transition-transform', !abrirListas && '-rotate-90')} />
          </button>
          <button type="button" onClick={() => abrirModal('lista-tarefas', {})} className="grid size-6 cursor-pointer place-items-center rounded-md text-texto-3 hover:bg-superficie-2 hover:text-texto" aria-label="Nova lista" title="Nova lista">
            <Icone nome="mais" className="size-3.75" />
          </button>
        </div>
        {abrirListas && listas.map(l => (
          <ItemNav key={l.id} href={`#/tarefas/listas/${l.id}`} ativo={aba === 'listas' && id === l.id} rotulo={l.nome}
                   conta={estado.tarefas.filter(x => x.lista_id === l.id && !x.arquivada_em && !x.excluida_em && !['feita', 'cancelada', 'duplicada'].includes(x.estado)).length}
                   extra={<span className="grid h-5 min-w-8 shrink-0 place-items-center rounded bg-superficie-2 font-mono text-[10px] font-bold text-texto-2">{l.chave}</span>} />
        ))}
      </div>

      <div className="flex flex-col gap-0.5 max-lg:hidden">
        {SISTEMA.map(([chave, rotulo, icone, tecla]) => (
          <ItemNav key={chave} href={`#/tarefas/${chave}`} ativo={aba === chave} icone={icone} rotulo={rotulo} tecla={tecla} conta={chave === 'lixeira' ? naLixeira : null} />
        ))}
      </div>

      <div className="flex flex-col gap-1.5 rounded-xl border border-borda px-3 py-2.5 max-lg:hidden">
        <div className="flex items-center justify-between text-2xs text-texto-2">
          <span><b className="text-texto">{emUso}</b> de {LIMITES_TAREFAS.tarefas} tarefas</span>
          <Atalhos />
        </div>
        <BarraProgresso pct={pct} cor={pct > 90 ? 'var(--color-vermelho-600)' : 'var(--color-marca-600)'} />
      </div>
    </nav>
  );
}

const LISTA_ATALHOS = [
  ['C', 'Nova tarefa'], ['Shift C', 'Nova tarefa com todos os campos'], ['G M', 'Minhas tarefas'], ['G P', 'Projetos'],
  ['G V', 'Visões'], ['G R', 'Roteiro'], ['J / K', 'Descer / subir na lista'], ['Enter', 'Abrir tarefa'], ['X', 'Selecionar'],
  ['S P D L M', 'Na tarefa: estado, prioridade, prazo, rótulos, projeto'], ['Esc', 'Fechar'],
];

function Atalhos() {
  return (
    <ComMenu largura={300} alinhar="fim" titulo="Atalhos de teclado" botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={alternar} {...a} className="cursor-pointer font-semibold text-texto-3 hover:text-texto">Atalhos</button>
    )}>
      {() => (
        <ul className="flex flex-col gap-1 p-1">
          {LISTA_ATALHOS.map(([k, r]) => (
            <li key={k} className="flex items-center justify-between gap-3 text-xs text-texto-2">{r}<Tecla>{k}</Tecla></li>
          ))}
        </ul>
      )}
    </ComMenu>
  );
}

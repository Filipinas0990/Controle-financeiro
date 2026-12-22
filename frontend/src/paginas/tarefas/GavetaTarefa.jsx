import { useEffect, useRef, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { pilhaModais, abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Markdown, alternarCaixa } from '../../componentes/Markdown.jsx';
import {
  ESTADOS, PRIORIDADES, REPETICOES, TIPOS_RELACAO, PAPEIS_RELACAO, DIAS_NA_LIXEIRA, codigo, acharTarefa, acharLista, acharProjeto, acharMarco,
  subtarefasDe, relacoesDe, estaFechada, ativa, salvarTarefa, criarTarefa, arquivarTarefa, excluirTarefa, restaurarTarefa, apagarDeVez,
  criarRelacao, apagarRelacao, lerComentarios, comentar, editarComentario, apagarComentario, lerAtividades, estadoNoConjuntoDaLista,
} from '../../lib/tarefas.js';
import {
  Flutuante, ComMenu, Opcoes, EscolhaData, IconeEstado, IconePrioridade, PontoProjeto, Rotulo, Tecla, fmtData, digitando,
  opcoesEstado, opcoesPrioridade, opcoesLista, opcoesProjeto, opcoesMarco, opcoesRotulo, abrirTarefa, fecharTarefa,
} from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Gaveta da tarefa (#/tarefas/…?t=id): presa à direita no computador,
 *  tela cheia no celular. Campos ao lado (no celular, em cima), título,
 *  descrição em Markdown, subtarefas, relações, links, comentários e o
 *  histórico dos últimos 30 dias. Atalhos: S estado, P prioridade,
 *  D prazo, L rótulos, M projeto, Esc fecha.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');

export function GavetaTarefa({ id }) {
  const estado = useEstado();
  const pilha = useLoja(pilhaModais);
  const t = acharTarefa(id);
  const [menu, setMenu] = useState(null);

  // Atalhos (sem janela por cima, sem estar digitando).
  useEffect(() => {
    const aoTeclar = (e) => {
      if (pilha.length || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { if (!digitando()) { e.preventDefault(); fecharTarefa(); } return; }
      if (digitando() || !t) return;
      const mapa = { s: 'estado', p: 'prioridade', d: 'prazo', l: 'rotulos', m: 'projeto' };
      const alvo = mapa[e.key.toLowerCase()];
      if (alvo) { e.preventDefault(); setMenu(alvo); }
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [pilha.length, t]);

  return (
    <div className="fixed inset-0 z-90 flex justify-end bg-veu/25 backdrop-blur-[1px]" onMouseDown={e => { if (e.target === e.currentTarget) fecharTarefa(); }}>
      <aside
        role="dialog" aria-modal="true" aria-label={t ? `${codigo(t)} ${t.titulo}` : 'Tarefa'}
        className="flex h-full w-full flex-col bg-superficie shadow-alta sm:max-w-190 sm:rounded-l-3xl"
      >
        {!t ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <p className="text-lg font-bold text-texto">{estado.tarefasCarregadas ? 'Tarefa não encontrada' : 'Carregando…'}</p>
            {estado.tarefasCarregadas && <p className="max-w-xs text-sm text-texto-2">Ela pode ter sido apagada de vez. Itens na lixeira somem depois de {DIAS_NA_LIXEIRA} dias.</p>}
            <button type="button" className={btn('secundario')} onClick={fecharTarefa}>Fechar</button>
          </div>
        ) : (
          <Detalhe t={t} menu={menu} setMenu={setMenu} />
        )}
      </aside>
    </div>
  );
}

function Detalhe({ t, menu, setMenu }) {
  const lista = acharLista(t.lista_id);
  const projeto = t.projeto_id ? acharProjeto(t.projeto_id) : null;
  const pai = t.pai_id ? acharTarefa(t.pai_id) : null;
  const naLixeira = !!t.excluida_em;
  const salvar = campos => salvarTarefa(t.id, campos).catch(avisar);

  async function copiar(texto, aviso) {
    try { await navigator.clipboard.writeText(texto); toast(aviso); } catch { toast('Não deu para copiar.', 'erro'); }
  }

  return (
    <>
      <header className="flex shrink-0 items-center gap-2 border-b border-borda px-4 py-3 sm:px-6">
        <button type="button" onClick={() => copiar(codigo(t), 'Código copiado.')} title="Copiar código"
                className="cursor-pointer rounded-md bg-superficie-2 px-2 py-0.5 font-mono text-xs font-bold text-texto-2 hover:text-texto">
          {codigo(t)}
        </button>
        <nav className="flex min-w-0 flex-1 items-center gap-1 truncate text-xs text-texto-3">
          <a href={`#/tarefas/listas/${t.lista_id}`} className="truncate hover:text-texto">{lista?.nome}</a>
          {projeto && <><Icone nome="chev-dir" className="size-3 shrink-0" /><a href={`#/tarefas/projetos/${projeto.id}`} className="truncate hover:text-texto">{projeto.nome}</a></>}
        </nav>
        <MenuAcoes t={t} copiar={copiar} />
        <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={fecharTarefa} aria-label="Fechar" title="Fechar (Esc)">
          <Icone nome="fechar" />
        </button>
      </header>

      {naLixeira && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 bg-vermelho-100/70 px-4 py-2 text-sm text-vermelho-700 sm:px-6">
          <Icone nome="lixeira" className="size-4" />Na lixeira: some de vez em até {DIAS_NA_LIXEIRA} dias.
          <button type="button" className="ml-auto cursor-pointer font-bold underline" onClick={() => restaurarTarefa(t.id).catch(avisar)}>Restaurar</button>
        </div>
      )}
      {!naLixeira && t.arquivada_em && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 bg-superficie-2 px-4 py-2 text-sm text-texto-2 sm:px-6">
          <Icone nome="arquivo" className="size-4" />Arquivada.
          <button type="button" className="ml-auto cursor-pointer font-bold text-marca-700 underline" onClick={() => arquivarTarefa(t.id, false).catch(avisar)}>Desarquivar</button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex flex-col gap-6 px-4 py-5 sm:px-6 lg:flex-row-reverse lg:items-start">
          <Campos t={t} menu={menu} setMenu={setMenu} salvar={salvar} />

          {/* Abaixo de lg a coluna "some" (contents) para o título subir acima dos campos. */}
          <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-6">
            <div className="flex flex-col gap-6 max-lg:-order-1">
              {pai && (
                <button type="button" onClick={() => abrirTarefa(pai.id)} className="-mb-3 flex cursor-pointer items-center gap-1.5 self-start text-xs font-semibold text-texto-2 hover:text-marca-700">
                  <Icone nome="subtarefa" className="size-3.5" />Subtarefa de {codigo(pai)} · <span className="max-w-60 truncate">{pai.titulo}</span>
                </button>
              )}
              <Titulo t={t} salvar={salvar} />
            </div>
            <Descricao t={t} salvar={salvar} />
            {!t.pai_id && <Subtarefas t={t} />}
            <Relacoes t={t} />
            <Links t={t} salvar={salvar} />
            <Conversa t={t} />
          </div>
        </div>
      </div>
    </>
  );
}

/* ---------- Título e descrição ---------- */

function Titulo({ t, salvar }) {
  const [texto, setTexto] = useState(t.titulo);
  const campo = useRef(null);
  useEffect(() => { setTexto(t.titulo); }, [t.titulo]);
  useEffect(() => {
    const el = campo.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }
  }, [texto]);
  const gravar = () => {
    const limpo = texto.replace(/\s+/g, ' ').trim();
    if (!limpo) { setTexto(t.titulo); return; }
    if (limpo !== t.titulo) salvar({ titulo: limpo.slice(0, 200) });
  };
  return (
    <textarea
      ref={campo}
      rows={1}
      className="w-full resize-none overflow-hidden border-0 bg-transparent p-0 font-titulo text-[24px] leading-tight tracking-[-0.01em] text-texto focus:outline-none sm:text-[28px]"
      value={texto}
      maxLength={200}
      onChange={e => setTexto(e.target.value.replace(/\n/g, ' '))}
      onBlur={gravar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === 'Escape') { e.stopPropagation(); setTexto(t.titulo); setTimeout(() => campo.current?.blur()); }
      }}
      aria-label="Título"
    />
  );
}

function Descricao({ t, salvar }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(t.descricao ?? '');
  useEffect(() => { if (!editando) setTexto(t.descricao ?? ''); }, [t.descricao, editando]);
  const gravar = () => {
    setEditando(false);
    const novo = texto.trim() ? texto : null;
    if ((novo ?? '') !== (t.descricao ?? '')) salvar({ descricao: novo });
  };
  if (editando) {
    return (
      <section className="flex flex-col gap-2">
        <textarea
          autoFocus
          className="min-h-40 w-full resize-y rounded-xl border border-marca-600 bg-superficie px-3 py-2.5 text-md leading-relaxed text-texto focus:outline-none focus:ring-3 focus:ring-marca-600/15 sem-hover:text-[16px]"
          value={texto}
          maxLength={10000}
          placeholder="Detalhes, passos, links… Aceita Markdown: # título, **negrito**, - [ ] caixinha"
          onChange={e => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); gravar(); }
            if (e.key === 'Escape') { e.stopPropagation(); setEditando(false); setTexto(t.descricao ?? ''); }
          }}
        />
        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto text-2xs text-texto-3"><Tecla>Ctrl</Tecla> + <Tecla>Enter</Tecla> salva</span>
          <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => { setEditando(false); setTexto(t.descricao ?? ''); }}>Cancelar</button>
          <button type="button" className={btn('marca', { tamanho: 'sm' })} onClick={gravar}>Salvar</button>
        </div>
      </section>
    );
  }
  return (
    <section className="group relative">
      {t.descricao ? (
        <>
          <Markdown texto={t.descricao} aoMarcar={i => salvar({ descricao: alternarCaixa(t.descricao, i) })} />
          <button type="button" onClick={() => setEditando(true)}
                  className={cx(btn('secundario', { tamanho: 'sm' }), 'absolute -top-1 right-0 opacity-0 group-hover:opacity-100 focus:opacity-100 max-sm:opacity-100')}>
            <Icone nome="editar" />Editar
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setEditando(true)} className="w-full cursor-text rounded-xl border border-dashed border-borda-forte px-3 py-3 text-left text-md text-texto-3 hover:border-marca-600/50 hover:text-texto-2">
          Adicionar descrição…
        </button>
      )}
    </section>
  );
}

/* ---------- Campos ---------- */

function Campo({ rotulo, tecla, aberto, alternar, fechar, botao, largura = 240, children }) {
  const ancora = useRef(null);
  return (
    <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2 lg:flex-col lg:items-stretch lg:gap-1">
      <span className="flex shrink-0 items-center gap-1.5 px-2 text-xs font-semibold text-texto-3 sm:w-24 sm:px-0 lg:w-auto">
        {rotulo}{tecla && <span className="max-lg:hidden"><Tecla>{tecla}</Tecla></span>}
      </span>
      <button ref={ancora} type="button" onClick={alternar} aria-expanded={aberto}
              className="flex min-h-8.5 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-left text-sm text-texto hover:bg-superficie-2 aria-expanded:bg-superficie-2">
        {botao}
      </button>
      <Flutuante aberto={aberto} ancora={ancora} aoFechar={fechar} largura={largura}>{aberto && children}</Flutuante>
    </div>
  );
}

function Campos({ t, menu, setMenu, salvar }) {
  const projeto = t.projeto_id ? acharProjeto(t.projeto_id) : null;
  const marco = t.marco_id ? acharMarco(t.marco_id) : null;
  const lista = acharLista(t.lista_id);
  const prop = nome => ({ aberto: menu === nome, alternar: () => setMenu(m => (m === nome ? null : nome)), fechar: () => setMenu(null) });
  const escolher = (campos) => { setMenu(null); salvar(campos); };
  const vazio = texto => <span className="text-texto-3">{texto}</span>;

  return (
    <aside className="grid shrink-0 grid-cols-2 gap-x-1.5 gap-y-2 rounded-2xl border border-borda bg-superficie-2/40 p-2.5 sm:flex sm:flex-col sm:gap-1.5 sm:p-3 lg:sticky lg:top-0 lg:w-60 lg:gap-3">
      <Campo rotulo="Estado" tecla="S" {...prop('estado')}
             botao={<><IconeEstado estado={t.estado} />{ESTADOS[t.estado].rotulo}</>}>
        <Opcoes opcoes={opcoesEstado(t.lista_id)} valor={t.estado} aoEscolher={v => escolher({ estado: v })} />
      </Campo>
      <Campo rotulo="Prioridade" tecla="P" {...prop('prioridade')}
             botao={<><IconePrioridade prioridade={t.prioridade} />{t.prioridade === 'nenhuma' ? vazio('Sem prioridade') : PRIORIDADES[t.prioridade].rotulo}</>}>
        <Opcoes opcoes={opcoesPrioridade()} valor={t.prioridade} aoEscolher={v => escolher({ prioridade: v })} />
      </Campo>
      <Campo rotulo="Prazo" tecla="D" largura={260} {...prop('prazo')}
             botao={<><Icone nome="calendario" className="size-4 text-texto-3" />{t.prazo ? fmtData(t.prazo) : vazio('Sem prazo')}</>}>
        <EscolhaData valor={t.prazo} aoEscolher={v => escolher({ prazo: v, ...(v && t.inicio && t.inicio > v ? { inicio: v } : {}) })} />
      </Campo>
      <Campo rotulo="Início" largura={260} {...prop('inicio')}
             botao={<><Icone nome="relogio" className="size-4 text-texto-3" />{t.inicio ? fmtData(t.inicio) : vazio('Sem início')}</>}>
        <EscolhaData valor={t.inicio} rotuloVazio="Sem início" aoEscolher={v => escolher({ inicio: v, ...(v && t.prazo && v > t.prazo ? { prazo: v } : {}) })} />
      </Campo>
      <Campo rotulo="Rótulos" tecla="L" largura={260} {...prop('rotulos')}
             botao={t.rotulos.length ? <span className="flex flex-wrap gap-1">{t.rotulos.map(r => <Rotulo key={r} nome={r} />)}</span> : vazio('Sem rótulos')}>
        <Opcoes
          multi buscaSempre opcoes={opcoesRotulo(t.rotulos)} valor={t.rotulos} rotuloCriar="Criar rótulo"
          aoEscolher={v => salvar({ rotulos: t.rotulos.includes(v) ? t.rotulos.filter(r => r !== v) : [...t.rotulos, v].slice(0, 10) })}
          criar={nome => salvar({ rotulos: [...t.rotulos, nome.slice(0, 30)].slice(0, 10) })}
        />
      </Campo>
      <Campo rotulo="Projeto" tecla="M" largura={260} {...prop('projeto')}
             botao={projeto ? <><PontoProjeto cor={projeto.cor} /><span className="truncate">{projeto.nome}</span></> : vazio('Sem projeto')}>
        <Opcoes buscaSempre opcoes={opcoesProjeto()} valor={t.projeto_id} aoEscolher={v => escolher({ projeto_id: v })} />
      </Campo>
      {projeto && (
        <Campo rotulo="Marco" {...prop('marco')}
               botao={marco ? <><Icone nome="losango" className="size-3.75 text-violeta-600" /><span className="truncate">{marco.nome}</span></> : vazio('Sem marco')}>
          <Opcoes opcoes={opcoesMarco(projeto.id)} valor={t.marco_id} aoEscolher={v => escolher({ marco_id: v })} />
        </Campo>
      )}
      <Campo rotulo="Lista" {...prop('lista')}
             botao={<><span className="font-mono text-2xs font-bold text-texto-3">{lista?.chave}</span><span className="truncate">{lista?.nome}</span></>}>
        <p className="px-2.5 pt-1 pb-1.5 text-2xs text-texto-3">Em outra lista, a tarefa ganha um código novo.</p>
        <Opcoes opcoes={opcoesLista()} valor={t.lista_id} aoEscolher={v => { if (v !== t.lista_id) escolher({ lista_id: v, estado: estadoNoConjuntoDaLista(t.estado, v) }); else setMenu(null); }} />
      </Campo>
      <Campo rotulo="Repetir" {...prop('repetir')}
             botao={<><Icone nome="repetir" className="size-4 text-texto-3" />{t.repetir === 'nao' ? vazio('Não repete') : REPETICOES[t.repetir]}</>}>
        <Opcoes opcoes={Object.entries(REPETICOES).map(([v, r]) => ({ valor: v, rotulo: r }))} valor={t.repetir} aoEscolher={v => escolher({ repetir: v })} />
        {!t.prazo && <p className="px-2.5 pt-1.5 pb-1 text-2xs text-amarelo-700">Precisa de prazo: a próxima nasce ao concluir esta.</p>}
      </Campo>
      <p className="mt-1 px-2 text-2xs leading-relaxed text-texto-3 max-lg:hidden">
        Criada em {new Date(t.criado_em).toLocaleDateString('pt-BR')}
        {t.concluida_em && estaFechada(t.estado) && <><br />Fechada em {new Date(t.concluida_em).toLocaleDateString('pt-BR')}</>}
      </p>
    </aside>
  );
}

/* ---------- Menu ··· ---------- */

function MenuAcoes({ t, copiar }) {
  const naLixeira = !!t.excluida_em;
  const item = 'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-texto hover:bg-superficie-2';
  return (
    <ComMenu largura={240} alinhar="fim" titulo="Mais ações" botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={alternar} {...a} className={iconeBtn('padrao', { tamanho: 'sm' })} aria-label="Mais ações">
        <Icone nome="reticencias" />
      </button>
    )}>
      {fechar => {
        const fazer = fn => () => { fechar(); fn(); };
        return (
          <div className="flex flex-col">
            <button type="button" className={item} onClick={fazer(() => copiar(`${location.origin}/#/tarefas/minhas?t=${t.id}`, 'Link copiado.'))}><Icone nome="link" className="size-4" />Copiar link</button>
            <button type="button" className={item} onClick={fazer(() => copiar(`${codigo(t)} ${t.titulo}`, 'Código e título copiados.'))}><Icone nome="documento" className="size-4" />Copiar código e título</button>
            {!t.pai_id && !naLixeira && (
              <button type="button" className={item} onClick={fazer(() => abrirModal('nova-tarefa', { padrao: { lista_id: t.lista_id, projeto_id: t.projeto_id, pai_id: t.id } }))}>
                <Icone nome="subtarefa" className="size-4" />Nova subtarefa
              </button>
            )}
            <div className="my-1 border-t border-borda/70" />
            {!naLixeira && !['cancelada', 'feita'].includes(t.estado) && (
              <button type="button" className={item} onClick={fazer(() => salvarTarefa(t.id, { estado: 'cancelada' }).catch(avisar))}><IconeEstado estado="cancelada" />Cancelar tarefa</button>
            )}
            {!naLixeira && (
              <button type="button" className={item} onClick={fazer(() => arquivarTarefa(t.id, !t.arquivada_em).then(() => toast(t.arquivada_em ? 'Tarefa desarquivada.' : 'Tarefa arquivada.')).catch(avisar))}>
                <Icone nome="arquivo" className="size-4" />{t.arquivada_em ? 'Desarquivar' : 'Arquivar'}
              </button>
            )}
            {naLixeira ? (
              <>
                <button type="button" className={item} onClick={fazer(() => restaurarTarefa(t.id).catch(avisar))}><Icone nome="historico" className="size-4" />Restaurar</button>
                <button type="button" className={cx(item, 'text-vermelho-600')} onClick={fazer(async () => {
                  if (await confirmar({ titulo: `Apagar ${codigo(t)} de vez?`, mensagem: 'Some com subtarefas, comentários e histórico. Não dá para desfazer.', botao: 'Apagar de vez' })) {
                    fecharTarefa();
                    apagarDeVez(t.id).catch(avisar);
                  }
                })}><Icone nome="lixeira" className="size-4" />Apagar de vez</button>
              </>
            ) : (
              <button type="button" className={cx(item, 'text-vermelho-600')} onClick={fazer(() => excluirTarefa(t.id).then(() => toast('Foi para a lixeira.')).catch(avisar))}>
                <Icone nome="lixeira" className="size-4" />Mandar para a lixeira
              </button>
            )}
          </div>
        );
      }}
    </ComMenu>
  );
}

/* ---------- Subtarefas ---------- */

function Secao({ titulo, conta, acao, children }) {
  return (
    <section className="flex flex-col gap-2">
      <header className="flex items-center gap-2">
        <h3 className="text-sm font-bold text-texto">{titulo}</h3>
        {conta != null && <span className="text-xs font-semibold text-texto-3">{conta}</span>}
        <span className="ml-auto">{acao}</span>
      </header>
      {children}
    </section>
  );
}

function Subtarefas({ t }) {
  const subs = subtarefasDe(t.id);
  const [novo, setNovo] = useState('');
  const [criando, setCriando] = useState(false);
  const feitas = subs.filter(s => estaFechada(s.estado)).length;

  async function criar(e) {
    e.preventDefault();
    const titulo = novo.replace(/\s+/g, ' ').trim();
    if (!titulo || criando) return;
    setCriando(true);
    try {
      await criarTarefa({ lista_id: t.lista_id, titulo: titulo.slice(0, 200), pai_id: t.id, projeto_id: t.projeto_id, estado: estadoNoConjuntoDaLista('a_fazer', t.lista_id) });
      setNovo('');
    } catch (falha) { avisar(falha); } finally { setCriando(false); }
  }

  return (
    <Secao titulo="Subtarefas" conta={subs.length ? `${feitas}/${subs.length}` : null}>
      {subs.length > 0 && (
        <ul className="flex flex-col divide-y divide-borda/70 rounded-xl border border-borda">
          {subs.map(s => (
            <li key={s.id} className="flex items-center gap-2 px-2.5 py-1.5">
              <button type="button" className="grid size-6 cursor-pointer place-items-center rounded-md hover:bg-superficie-2"
                      aria-label={estaFechada(s.estado) ? 'Reabrir' : 'Concluir'}
                      onClick={() => salvarTarefa(s.id, { estado: estaFechada(s.estado) ? estadoNoConjuntoDaLista('a_fazer', s.lista_id) : 'feita' }).catch(avisar)}>
                <IconeEstado estado={s.estado} />
              </button>
              <span className="font-mono text-2xs text-texto-3">{codigo(s)}</span>
              <button type="button" onClick={() => abrirTarefa(s.id)} className={cx('min-w-0 flex-1 cursor-pointer truncate text-left text-sm', estaFechada(s.estado) ? 'text-texto-3 line-through' : 'text-texto')}>{s.titulo}</button>
              {s.prazo && <span className="text-2xs text-texto-3">{fmtData(s.prazo)}</span>}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={criar} className="flex items-center gap-2">
        <Icone nome="mais" className="size-4 text-texto-3" />
        <input className="h-8.5 min-w-0 flex-1 border-0 border-b border-transparent bg-transparent text-sm placeholder:text-texto-3 focus:border-marca-600 focus:outline-none sem-hover:text-[16px]"
               placeholder="Adicionar subtarefa e Enter" value={novo} maxLength={200} onChange={e => setNovo(e.target.value)} disabled={criando} />
      </form>
    </Secao>
  );
}

/* ---------- Relações ---------- */

const PAPEL_PARA_CRIAR = [
  ['bloqueia', 'Bloqueia…'], ['bloqueada_por', 'É bloqueada por…'], ['duplica', 'Duplica…'], ['relacionada', 'Relacionada a…'],
];

function Relacoes({ t }) {
  const estado = useEstado();
  const rels = relacoesDe(t.id, estado.relacoesTarefas);
  const ancora = useRef(null);
  const [passo, setPasso] = useState(null);     // null | 'tipo' | papel escolhido

  async function ligar(outraId) {
    const papel = passo;
    setPasso(null);
    try {
      if (papel === 'bloqueada_por') await criarRelacao(outraId, t.id, 'bloqueia');
      else await criarRelacao(t.id, outraId, papel);
    } catch (falha) { avisar(falha); }
  }

  const candidatas = estado.tarefas
    .filter(x => x.id !== t.id && ativa(x))
    .map(x => ({ valor: x.id, rotulo: `${codigo(x)} ${x.titulo}`, icone: <IconeEstado estado={x.estado} /> }));

  return (
    <Secao titulo="Relações" conta={rels.length || null} acao={(
      <button ref={ancora} type="button" onClick={() => setPasso(p => (p ? null : 'tipo'))} className={btn('fantasma', { tamanho: 'sm' })}>
        <Icone nome="mais" />Relação
      </button>
    )}>
      <Flutuante aberto={!!passo} ancora={ancora} aoFechar={() => setPasso(null)} largura={320} alinhar="fim">
        {passo === 'tipo' ? (
          <Opcoes opcoes={PAPEL_PARA_CRIAR.map(([v, r]) => ({ valor: v, rotulo: r }))} valor={null} aoEscolher={setPasso} />
        ) : passo && (
          <>
            <p className="px-2.5 pt-1 pb-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3">{PAPEIS_RELACAO[passo]}</p>
            <Opcoes buscaSempre opcoes={candidatas} valor={null} aoEscolher={ligar} />
          </>
        )}
      </Flutuante>
      {rels.length > 0 && (
        <ul className="flex flex-col gap-1">
          {rels.map((r) => {
            const outra = acharTarefa(r.outra);
            if (!outra) return null;
            return (
              <li key={r.id} className="group flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-superficie-2">
                <span className={cx('w-28 shrink-0 text-xs font-semibold', r.papel === 'bloqueada_por' && !estaFechada(outra.estado) ? 'text-vermelho-600' : 'text-texto-3')}>{PAPEIS_RELACAO[r.papel]}</span>
                <IconeEstado estado={outra.estado} className="size-3.75" />
                <span className="font-mono text-2xs text-texto-3">{codigo(outra)}</span>
                <button type="button" onClick={() => abrirTarefa(outra.id)} className="min-w-0 flex-1 cursor-pointer truncate text-left text-sm text-texto">{outra.titulo}</button>
                <button type="button" onClick={() => apagarRelacao(r.id).catch(avisar)} aria-label={`Tirar relação com ${codigo(outra)}`}
                        className="grid size-6 cursor-pointer place-items-center rounded text-texto-3 opacity-0 hover:bg-superficie hover:text-vermelho-600 group-hover:opacity-100 max-sm:opacity-100">
                  <Icone nome="fechar" className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Secao>
  );
}

/* ---------- Links ---------- */

function Links({ t, salvar }) {
  const [abrindo, setAbrindo] = useState(false);
  const [url, setUrl] = useState('');
  const [titulo, setTitulo] = useState('');
  const [falha, setFalha] = useState('');

  function adicionar(e) {
    e.preventDefault();
    let endereco = url.trim();
    if (endereco && !/^https?:\/\//i.test(endereco)) endereco = `https://${endereco}`;
    if (!/^https?:\/\/\S+\.\S+/.test(endereco)) { setFalha('Endereço inválido.'); return; }
    if (t.links.length >= 20) { setFalha('Até 20 links por tarefa.'); return; }
    salvar({ links: [...t.links, { url: endereco.slice(0, 2000), titulo: titulo.trim().slice(0, 120) || null }] });
    setUrl(''); setTitulo(''); setFalha(''); setAbrindo(false);
  }

  const dominio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

  return (
    <Secao titulo="Links" conta={t.links.length || null} acao={!abrindo && (
      <button type="button" onClick={() => setAbrindo(true)} className={btn('fantasma', { tamanho: 'sm' })}><Icone nome="mais" />Link</button>
    )}>
      {t.links.length > 0 && (
        <ul className="flex flex-col gap-1">
          {t.links.map((l, i) => (
            <li key={`${l.url}-${i}`} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-superficie-2">
              <Icone nome="link" className="size-4 shrink-0 text-texto-3" />
              <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 flex-1 truncate text-sm font-semibold text-marca-700 hover:underline">
                {l.titulo || dominio(l.url)}
              </a>
              {l.titulo && <span className="max-w-40 truncate text-2xs text-texto-3 max-sm:hidden">{dominio(l.url)}</span>}
              <button type="button" onClick={() => salvar({ links: t.links.filter((_, j) => j !== i) })} aria-label="Tirar link"
                      className="grid size-6 cursor-pointer place-items-center rounded text-texto-3 opacity-0 hover:bg-superficie hover:text-vermelho-600 group-hover:opacity-100 max-sm:opacity-100">
                <Icone nome="fechar" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {abrindo && (
        <form onSubmit={adicionar} className="flex flex-col gap-2 rounded-xl border border-borda p-2.5 sm:flex-row sm:items-center">
          <input autoFocus className="h-9 min-w-0 flex-1 rounded-lg border border-borda px-2.5 text-sm focus:border-marca-600 focus:outline-none sem-hover:text-[16px]"
                 placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} inputMode="url" />
          <input className="h-9 min-w-0 rounded-lg border border-borda px-2.5 text-sm focus:border-marca-600 focus:outline-none sm:w-40 sem-hover:text-[16px]"
                 placeholder="Nome (opcional)" value={titulo} onChange={e => setTitulo(e.target.value)} />
          <div className="flex gap-1.5">
            <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => { setAbrindo(false); setFalha(''); }}>Cancelar</button>
            <button type="submit" className={btn('marca', { tamanho: 'sm' })}>Adicionar</button>
          </div>
          {falha && <p className="text-xs text-vermelho-600 sm:basis-full">{falha}</p>}
        </form>
      )}
    </Secao>
  );
}

/* ---------- Comentários e histórico ---------- */

function quando(iso) {
  const d = new Date(iso);
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + ` ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

function textoDaAtividade(a) {
  const d = a.dados ?? {};
  const nomeLista = id => acharLista(id)?.nome ?? 'uma lista apagada';
  const nomeProjeto = id => acharProjeto(id)?.nome ?? 'um projeto apagado';
  const nomeTarefa = (id) => { const x = acharTarefa(id); return x ? codigo(x) : 'outra tarefa'; };
  switch (a.tipo) {
    case 'criou': return d.de ? `Nasceu da repetição de ${nomeTarefa(d.de)}` : 'Criou a tarefa';
    case 'descricao': return 'Editou a descrição';
    case 'arquivou': return 'Arquivou';
    case 'desarquivou': return 'Desarquivou';
    case 'excluiu': return 'Mandou para a lixeira';
    case 'restaurou': return 'Tirou da lixeira';
    case 'repetiu': return `Concluída: a próxima ficou para ${d.prazo ? fmtData(d.prazo) : 'depois'}`;
    case 'relacionou': return `Ligou a ${nomeTarefa(d.com)} (${d.sentido === 'destino' && d.tipo === 'bloqueia' ? 'é bloqueada por' : (TIPOS_RELACAO[d.tipo] ?? d.tipo).toLowerCase()})`;
    case 'mudou':
      switch (d.campo) {
        case 'estado': return `Estado: ${ESTADOS[d.de]?.rotulo ?? '—'} → ${ESTADOS[d.para]?.rotulo ?? '—'}`;
        case 'prioridade': return `Prioridade: ${PRIORIDADES[d.de]?.rotulo ?? '—'} → ${PRIORIDADES[d.para]?.rotulo ?? '—'}`;
        case 'prazo': return d.para ? `Prazo para ${fmtData(d.para)}` : 'Tirou o prazo';
        case 'inicio': return d.para ? `Início em ${fmtData(d.para)}` : 'Tirou o início';
        case 'projeto_id': return d.para ? `Pôs no projeto ${nomeProjeto(d.para)}` : 'Tirou do projeto';
        case 'marco_id': return d.para ? `Marco: ${acharMarco(d.para)?.nome ?? 'apagado'}` : 'Tirou o marco';
        case 'lista_id': return `Mudou para a lista ${nomeLista(d.para)}`;
        case 'titulo': return `Renomeou para “${d.para}”`;
        case 'pai_id': return d.para ? `Virou subtarefa de ${nomeTarefa(d.para)}` : 'Deixou de ser subtarefa';
        case 'rotulos': return (d.para ?? []).length ? `Rótulos: ${(d.para ?? []).join(', ')}` : 'Tirou os rótulos';
        case 'repetir': return `Repetição: ${REPETICOES[d.para] ?? d.para}`;
        default: return 'Mudou a tarefa';
      }
    default: return 'Mudou a tarefa';
  }
}

function Conversa({ t }) {
  const [aba, setAba] = useState('comentarios');
  const [comentarios, setComentarios] = useState(null);
  const [atividades, setAtividades] = useState(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [editando, setEditando] = useState(null);     // { id, texto }

  useEffect(() => {
    let vivo = true;
    setComentarios(null);
    lerComentarios(t.id).then(c => vivo && setComentarios(c)).catch(() => vivo && setComentarios([]));
    return () => { vivo = false; };
  }, [t.id]);

  useEffect(() => {
    let vivo = true;
    const espera = setTimeout(() => {
      lerAtividades(t.id).then(a => vivo && setAtividades(a)).catch(() => vivo && setAtividades([]));
    }, 350);
    return () => { vivo = false; clearTimeout(espera); };
  }, [t.id, t.atualizado_em]);

  async function enviar() {
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    setEnviando(true);
    try {
      const novo = await comentar(t.id, limpo);
      setComentarios(c => [...(c ?? []), novo]);
      setTexto('');
    } catch (falha) { avisar(falha); } finally { setEnviando(false); }
  }

  async function gravarEdicao() {
    const { id, texto: novo } = editando;
    setEditando(null);
    if (!novo.trim()) return;
    try {
      const linha = await editarComentario(t.id, id, novo.trim());
      setComentarios(c => c.map(x => (x.id === id ? linha : x)));
    } catch (falha) { avisar(falha); }
  }

  async function apagar(id) {
    if (!await confirmar({ titulo: 'Apagar comentário?', mensagem: 'Não dá para desfazer.', botao: 'Apagar' })) return;
    try {
      await apagarComentario(t.id, id);
      setComentarios(c => c.filter(x => x.id !== id));
    } catch (falha) { avisar(falha); }
  }

  return (
    <section className="flex flex-col gap-3 border-t border-borda pt-5">
      <div className="flex gap-1" role="tablist">
        {[['comentarios', `Comentários${comentarios?.length ? ` · ${comentarios.length}` : ''}`], ['atividade', 'Histórico']].map(([v, r]) => (
          <button key={v} type="button" role="tab" aria-selected={aba === v} onClick={() => setAba(v)}
                  className={cx('h-8 cursor-pointer rounded-lg px-3 text-sm font-semibold', aba === v ? 'bg-superficie-2 text-texto' : 'text-texto-2 hover:text-texto')}>{r}</button>
        ))}
      </div>

      {aba === 'comentarios' ? (
        <>
          {comentarios == null ? <p className="text-sm text-texto-3">Carregando…</p> : (
            <ul className="flex flex-col gap-3">
              {comentarios.map(c => (
                <li key={c.id} className="group flex flex-col gap-1 rounded-xl bg-superficie-2/60 px-3 py-2.5">
                  <div className="flex items-center gap-2 text-2xs text-texto-3">
                    <span>{quando(c.criado_em)}{c.editado_em && ' · editado'}</span>
                    <span className="ml-auto flex gap-1 opacity-0 group-hover:opacity-100 max-sm:opacity-100">
                      <button type="button" className="cursor-pointer hover:text-texto" onClick={() => setEditando({ id: c.id, texto: c.texto })}>Editar</button>
                      <button type="button" className="cursor-pointer hover:text-vermelho-600" onClick={() => apagar(c.id)}>Apagar</button>
                    </span>
                  </div>
                  {editando?.id === c.id ? (
                    <div className="flex flex-col gap-1.5">
                      <textarea autoFocus className="min-h-20 rounded-lg border border-marca-600 bg-superficie px-2.5 py-2 text-sm focus:outline-none sem-hover:text-[16px]"
                                value={editando.texto} maxLength={5000} onChange={e => setEditando({ ...editando, texto: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); gravarEdicao(); }
                                  if (e.key === 'Escape') { e.stopPropagation(); setEditando(null); }
                                }} />
                      <div className="flex justify-end gap-1.5">
                        <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => setEditando(null)}>Cancelar</button>
                        <button type="button" className={btn('marca', { tamanho: 'sm' })} onClick={gravarEdicao}>Salvar</button>
                      </div>
                    </div>
                  ) : <Markdown texto={c.texto} className="text-sm" />}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-col gap-2 rounded-xl border border-borda p-2 focus-within:border-marca-600">
            <textarea
              className="min-h-16 resize-y border-0 bg-transparent px-1 text-sm placeholder:text-texto-3 focus:outline-none sem-hover:text-[16px]"
              placeholder="Escreva um comentário… (aceita Markdown)"
              value={texto} maxLength={5000}
              onChange={e => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); enviar(); } }}
            />
            <div className="flex items-center justify-end gap-2">
              <span className="mr-auto text-2xs text-texto-3 max-sm:hidden"><Tecla>Ctrl</Tecla> + <Tecla>Enter</Tecla> envia</span>
              <button type="button" className={btn('marca', { tamanho: 'sm' })} onClick={enviar} disabled={!texto.trim() || enviando}>
                <Icone nome="enviar" />Comentar
              </button>
            </div>
          </div>
        </>
      ) : atividades == null ? <p className="text-sm text-texto-3">Carregando…</p> : (
        <ol className="relative flex flex-col gap-2.5 border-l border-borda pl-4">
          {atividades.map(a => (
            <li key={a.id} className="relative text-sm text-texto-2">
              <span className="absolute top-1.5 -left-[21px] size-2 rounded-full border-2 border-superficie bg-borda-forte" />
              {textoDaAtividade(a)} <span className="text-2xs text-texto-3">· {quando(a.criado_em)}</span>
            </li>
          ))}
          {!atividades.length && <li className="text-sm text-texto-3">Nada nos últimos 30 dias.</li>}
        </ol>
      )}
    </section>
  );
}

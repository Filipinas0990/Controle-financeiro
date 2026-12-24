import { useRef, useState } from 'react';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, cx, erro as classeErro } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal } from './Modal.jsx';
import {
  ESTADOS, PRIORIDADES, REPETICOES, listasDaConta, acharLista, acharProjeto, acharMarco, codigo, criarTarefa,
  acharTarefa, estadoNoConjuntoDaLista,
} from '../lib/tarefas.js';
import {
  ComMenu, Opcoes, EscolhaData, IconeEstado, IconePrioridade, PontoProjeto, Rotulo, pilula, fmtData, Tecla,
  opcoesEstado, opcoesPrioridade, opcoesLista, opcoesProjeto, opcoesMarco, opcoesRotulo,
} from '../paginas/tarefas/pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Nova tarefa: título e, em pílulas, lista, estado, prioridade, prazo,
 *  projeto e rótulos. Enter cria, Esc cancela; "Criar outra" mantém a
 *  janela aberta com as mesmas escolhas. Com `completo` (Shift+C),
 *  abre também descrição, início e repetição.
 * ------------------------------------------------------------------ */

const CHAVE_ULTIMA = 'cf_tarefas_ultima_lista';
const lerUltima = () => { try { return localStorage.getItem(CHAVE_ULTIMA); } catch { return null; } };
const guardarUltima = (id) => { try { localStorage.setItem(CHAVE_ULTIMA, id); } catch { /* sem armazenamento */ } };

export function ModalNovaTarefa({ id, padrao = {}, completo = false }) {
  const listas = listasDaConta();
  const listaInicial = [padrao.lista_id, acharProjeto(padrao.projeto_id)?.lista_id, lerUltima()].find(x => x && acharLista(x)) ?? listas[0]?.id ?? null;
  const [campos, setCampos] = useState(() => ({
    lista_id: listaInicial,
    titulo: '',
    descricao: '',
    estado: estadoNoConjuntoDaLista(padrao.estado ?? 'a_fazer', listaInicial),
    prioridade: padrao.prioridade ?? 'nenhuma',
    prazo: padrao.prazo ?? null,
    inicio: padrao.inicio ?? null,
    projeto_id: padrao.projeto_id ?? null,
    marco_id: padrao.marco_id ?? null,
    pai_id: padrao.pai_id ?? null,
    rotulos: padrao.rotulos ?? [],
    repetir: 'nao',
  }));
  const [maisCampos, setMaisCampos] = useState(completo);
  const [outra, setOutra] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState('');
  const titulo = useRef(null);
  const mudar = novos => setCampos(c => ({ ...c, ...novos }));

  const lista = acharLista(campos.lista_id);
  const projeto = acharProjeto(campos.projeto_id);
  const marco = acharMarco(campos.marco_id);
  const pai = campos.pai_id ? acharTarefa(campos.pai_id) : null;

  async function enviar() {
    const texto = campos.titulo.replace(/\s+/g, ' ').trim();
    if (!texto) { setFalha('Escreva o que precisa ser feito.'); titulo.current?.focus(); return; }
    if (!campos.lista_id) { setFalha('Escolha uma lista.'); return; }
    setEnviando(true);
    setFalha('');
    try {
      const corpo = { ...campos, titulo: texto.slice(0, 200), descricao: campos.descricao.trim() || null };
      if (!corpo.pai_id) delete corpo.pai_id;
      // Criada pelo "+" de uma coluna do quadro: fica nela, se o estado não mudou.
      if (padrao.coluna_id && corpo.estado === padrao.estado) corpo.coluna_id = padrao.coluna_id;
      const nova = await criarTarefa(corpo);
      guardarUltima(campos.lista_id);
      toast(`${codigo(nova)} criada.`);
      if (outra) {
        mudar({ titulo: '', descricao: '' });
        titulo.current?.focus();
      } else {
        fecharModal(id);
      }
    } catch (erro) {
      setFalha(traduzirErro(erro));
    } finally {
      setEnviando(false);
    }
  }

  const menu = (rotulo, conteudo, largura = 240) => (
    <ComMenu largura={largura} titulo={rotulo.title} botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={alternar} {...a} className={pilula(rotulo.ativo)}>{rotulo.corpo}</button>
    )}>
      {conteudo}
    </ComMenu>
  );

  return (
    <Modal
      id={id}
      titulo={pai ? 'Nova subtarefa' : 'Nova tarefa'}
      subtitulo={pai ? `Dentro de ${codigo(pai)} · ${pai.titulo}` : lista ? `${lista.nome} · vai ganhar o código ${lista.chave}-${lista.proximo_numero}` : undefined}
      tamanho="larga"
      aoEnviar={enviar}
      rodape={(
        <div className="flex w-full flex-wrap items-center gap-3">
          <label className="mr-auto flex cursor-pointer items-center gap-2 text-sm text-texto-2">
            <input type="checkbox" className="size-3.75 accent-marca-600" checked={outra} onChange={e => setOutra(e.target.checked)} />
            Criar e adicionar outra
          </label>
          <span className="flex items-center gap-1 text-2xs text-texto-3 max-sm:hidden"><Tecla>Enter</Tecla> cria · <Tecla>Esc</Tecla> cancela</span>
          <button type="submit" className={btn('marca')} disabled={enviando}>{enviando ? 'Criando…' : 'Criar tarefa'}</button>
        </div>
      )}
    >
      <input
        ref={titulo}
        data-foco
        className="w-full border-0 bg-transparent px-0 text-[19px] font-semibold text-texto placeholder:text-texto-3 focus:outline-none"
        placeholder="O que precisa ser feito?"
        maxLength={200}
        value={campos.titulo}
        onChange={e => mudar({ titulo: e.target.value })}
        aria-label="Título da tarefa"
      />
      {maisCampos ? (
        <textarea
          className="min-h-24 w-full resize-y rounded-xl border border-borda bg-superficie-2/50 px-3 py-2 text-md leading-relaxed text-texto placeholder:text-texto-3 focus:border-marca-600 focus:bg-superficie focus:outline-none sem-hover:text-[16px]"
          placeholder="Detalhes, passos, links… (aceita Markdown: **negrito**, - [ ] caixinhas)"
          maxLength={10000}
          value={campos.descricao}
          onChange={e => mudar({ descricao: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); enviar(); } }}
        />
      ) : (
        <button type="button" onClick={() => setMaisCampos(true)} className="-mt-1 self-start cursor-pointer text-xs font-semibold text-texto-3 hover:text-texto">
          + Descrição, início e repetição
        </button>
      )}

      <div className="flex flex-wrap gap-1.5">
        {!pai && menu(
          { title: 'Lista', ativo: true, corpo: <><span className="font-mono text-[10px] text-texto-3">{lista?.chave ?? '—'}</span>{lista?.nome ?? 'Lista'}</> },
          fechar => <Opcoes opcoes={opcoesLista()} valor={campos.lista_id} aoEscolher={(v) => { fechar(); mudar({ lista_id: v, estado: estadoNoConjuntoDaLista(campos.estado, v) }); }} />,
        )}
        {menu(
          { title: 'Estado', ativo: true, corpo: <><IconeEstado estado={campos.estado} className="size-3.75" />{ESTADOS[campos.estado].rotulo}</> },
          fechar => <Opcoes opcoes={opcoesEstado(campos.lista_id)} valor={campos.estado} aoEscolher={(v) => { fechar(); mudar({ estado: v }); }} />,
        )}
        {menu(
          { title: 'Prioridade', ativo: campos.prioridade !== 'nenhuma', corpo: <><IconePrioridade prioridade={campos.prioridade} className="size-3.75" />{campos.prioridade === 'nenhuma' ? 'Prioridade' : PRIORIDADES[campos.prioridade].rotulo}</> },
          fechar => <Opcoes opcoes={opcoesPrioridade()} valor={campos.prioridade} aoEscolher={(v) => { fechar(); mudar({ prioridade: v }); }} />,
        )}
        {menu(
          { title: 'Prazo', ativo: !!campos.prazo, corpo: <><Icone nome="calendario" className="size-3.75" />{campos.prazo ? fmtData(campos.prazo) : 'Prazo'}</> },
          fechar => <EscolhaData valor={campos.prazo} aoEscolher={(v) => { fechar(); mudar({ prazo: v, ...(v && campos.inicio > v ? { inicio: v } : {}) }); }} />,
          260,
        )}
        {menu(
          { title: 'Projeto', ativo: !!projeto, corpo: <>{projeto ? <PontoProjeto cor={projeto.cor} /> : <Icone nome="camadas" className="size-3.75" />}<span className="truncate">{projeto?.nome ?? 'Projeto'}</span></> },
          fechar => <Opcoes buscaSempre opcoes={opcoesProjeto()} valor={campos.projeto_id} aoEscolher={(v) => { fechar(); mudar({ projeto_id: v, marco_id: null }); }} />,
          260,
        )}
        {projeto && menu(
          { title: 'Marco', ativo: !!marco, corpo: <><Icone nome="losango" className="size-3.5" /><span className="truncate">{marco?.nome ?? 'Marco'}</span></> },
          fechar => <Opcoes opcoes={opcoesMarco(projeto.id)} valor={campos.marco_id} aoEscolher={(v) => { fechar(); mudar({ marco_id: v }); }} />,
        )}
        {menu(
          { title: 'Rótulos', ativo: campos.rotulos.length > 0, corpo: <><Icone nome="etiqueta" className="size-3.75" />{campos.rotulos.length ? `${campos.rotulos.length} ${campos.rotulos.length === 1 ? 'rótulo' : 'rótulos'}` : 'Rótulos'}</> },
          () => (
            <Opcoes
              multi buscaSempre opcoes={opcoesRotulo(campos.rotulos)} valor={campos.rotulos} rotuloCriar="Criar rótulo"
              aoEscolher={v => mudar({ rotulos: campos.rotulos.includes(v) ? campos.rotulos.filter(r => r !== v) : [...campos.rotulos, v].slice(0, 10) })}
              criar={nome => mudar({ rotulos: [...campos.rotulos, nome.slice(0, 30)].slice(0, 10) })}
            />
          ),
          260,
        )}
        {maisCampos && menu(
          { title: 'Início', ativo: !!campos.inicio, corpo: <><Icone nome="relogio" className="size-3.75" />{campos.inicio ? `Início ${fmtData(campos.inicio)}` : 'Início'}</> },
          fechar => <EscolhaData valor={campos.inicio} rotuloVazio="Sem início" aoEscolher={(v) => { fechar(); mudar({ inicio: v, ...(v && campos.prazo && v > campos.prazo ? { prazo: v } : {}) }); }} />,
          260,
        )}
        {maisCampos && menu(
          { title: 'Repetir', ativo: campos.repetir !== 'nao', corpo: <><Icone nome="repetir" className="size-3.75" />{campos.repetir === 'nao' ? 'Repetir' : REPETICOES[campos.repetir]}</> },
          fechar => <Opcoes opcoes={Object.entries(REPETICOES).map(([v, r]) => ({ valor: v, rotulo: r }))} valor={campos.repetir} aoEscolher={(v) => { fechar(); mudar({ repetir: v }); }} />,
        )}
      </div>

      {campos.rotulos.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {campos.rotulos.map(r => <Rotulo key={r} nome={r} aoTirar={() => mudar({ rotulos: campos.rotulos.filter(x => x !== r) })} />)}
        </div>
      )}
      {campos.repetir !== 'nao' && !campos.prazo && (
        <p className="text-xs text-amarelo-700">Para repetir, a tarefa precisa de um prazo: a próxima nasce quando esta for concluída.</p>
      )}
      <p className={cx(classeErro)} role="alert">{falha}</p>
    </Modal>
  );
}

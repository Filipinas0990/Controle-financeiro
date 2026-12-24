import { useState } from 'react';
import { fecharModal, confirmar } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoRotulo, campoInput, campos2, cx, erro as classeErro } from '../estilos/classes.js';
import { Seletor } from '../componentes/Seletor.jsx';
import { Icone } from '../componentes/Icone.jsx';
import { Modal, modalInfo } from './Modal.jsx';
import {
  CONJUNTOS, CONTEXTOS, ESTADOS, ESTADOS_PROJETO, ESTADOS_INICIATIVA, sugerirChave, listasDaConta, iniciativasDaConta,
  acharLista, acharProjeto, acharIniciativa, criarLista, salvarLista, apagarLista, criarProjeto, salvarProjeto,
  criarIniciativa, salvarIniciativa, apagarIniciativa,
} from '../lib/tarefas.js';
import { estado } from '../lib/estado.js';

/* ------------------------------------------------------------------ *
 *  Janelas de Tarefas: lista, projeto, iniciativa e "salvar visão".
 * ------------------------------------------------------------------ */

const CORES = ['#0047ba', '#0ea5e9', 'var(--color-verde-600)', '#7a5ce6', '#e0609a', '#ec7a3c', '#e0a100', '#9f1239', 'var(--color-texto-3)'];

function EscolhaCor({ valor, aoMudar }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor">
      {CORES.map(c => (
        <button key={c} type="button" role="radio" aria-checked={valor === c} aria-label={c} onClick={() => aoMudar(c)}
                className={cx('grid size-8 cursor-pointer place-items-center rounded-full ring-offset-2 transition-shadow', valor === c && 'ring-2 ring-texto')}
                style={{ background: c }}>
          {valor === c && <Icone nome="check" className="size-4 text-white" />}
        </button>
      ))}
    </div>
  );
}

function Opcoes2({ valor, aoMudar, opcoes }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl border border-borda bg-superficie-2 p-1" role="radiogroup">
      {opcoes.map(([v, rotulo, dica]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => aoMudar(v)}
                className={cx('flex cursor-pointer flex-col items-start rounded-lg px-3 py-2 text-left transition-colors', valor === v ? 'bg-superficie shadow-opcao' : 'hover:bg-superficie/60')}>
          <span className="text-sm font-bold text-texto">{rotulo}</span>
          {dica && <span className="text-2xs leading-snug text-texto-2">{dica}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Lista ---------- */

export function ModalListaTarefas({ id, listaId }) {
  const atual = listaId ? acharLista(listaId) : null;
  const [nome, setNome] = useState(atual?.nome ?? '');
  const [chave, setChave] = useState(atual?.chave ?? '');
  const [chaveMexida, setChaveMexida] = useState(!!atual);
  const [contexto, setContexto] = useState(atual?.contexto ?? 'vida');
  const [conjunto, setConjunto] = useState(atual?.estados ?? 'completo');
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const chaveFinal = chaveMexida ? chave : sugerirChave(nome);
  const tarefasDela = atual ? estado.tarefas.filter(t => t.lista_id === atual.id && !t.excluida_em).length : 0;

  async function enviar() {
    const limpo = nome.replace(/\s+/g, ' ').trim();
    if (!limpo) { setFalha('Dê um nome para a lista.'); return; }
    if (!/^[A-Z]{2,5}$/.test(chaveFinal)) { setFalha('A chave precisa ter de 2 a 5 letras, sem acento.'); return; }
    setEnviando(true);
    setFalha('');
    try {
      const dados = { nome: limpo.slice(0, 40), chave: chaveFinal, contexto, estados: conjunto };
      if (atual) {
        await salvarLista(atual.id, dados);
        fecharModal(id);
      } else {
        const nova = await criarLista(dados);
        fecharModal(id);
        location.hash = `#/tarefas/listas/${nova.id}`;
      }
    } catch (erro) {
      setFalha(traduzirErro(erro));
    } finally {
      setEnviando(false);
    }
  }

  async function apagar() {
    const ok = await confirmar({
      titulo: `Apagar a lista "${atual.nome}"?`,
      mensagem: tarefasDela ? `As ${tarefasDela === 1 ? 'tarefa dela some' : `${tarefasDela} tarefas dela somem`} junto, de vez (sem passar pela lixeira).` : 'Ela está vazia.',
      botao: 'Apagar lista',
    });
    if (!ok) return;
    fecharModal(id);
    location.hash = '#/tarefas/minhas';
    apagarLista(atual.id).catch(e => toast(traduzirErro(e), 'erro'));
  }

  return (
    <Modal
      id={id} titulo={atual ? 'Editar lista' : 'Nova lista'} aoEnviar={enviar}
      rodape={<>
        {atual && listasDaConta().length > 1 && <button type="button" className={cx(btn('fantasma'), 'mr-auto text-vermelho-600')} onClick={apagar}>Apagar</button>}
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
        <button type="submit" className={btn('marca')} disabled={enviando}>{atual ? 'Salvar' : 'Criar lista'}</button>
      </>}
    >
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Nome</span>
          <input className={campoInput()} value={nome} maxLength={40} placeholder="Ex.: Casa, Trabalho, Faculdade" onChange={e => setNome(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Chave <small>(2 a 5 letras)</small></span>
          <input className={cx(campoInput(), 'font-mono uppercase')} value={chaveFinal} maxLength={5}
                 onChange={(e) => { setChaveMexida(true); setChave(e.target.value.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 5)); }} />
        </label>
      </div>
      <p className={modalInfo}>
        <span>As tarefas desta lista vão se chamar <b className="font-mono">{chaveFinal || 'ABC'}-1</b>, <b className="font-mono">{chaveFinal || 'ABC'}-2</b>…
          {atual && atual.chave !== chaveFinal && ' Trocar a chave muda o código de todas as tarefas dela.'}</span>
      </p>
      <div className={campo}>
        <span className={campoRotulo}>Contexto</span>
        <Opcoes2 valor={contexto} aoMudar={setContexto} opcoes={Object.entries(CONTEXTOS).map(([v, r]) => [v, r, v === 'vida' ? 'Casa, saúde, pessoal' : 'Clientes, empresa, carreira'])} />
      </div>
      <div className={campo}>
        <span className={campoRotulo}>Estados</span>
        <Opcoes2 valor={conjunto} aoMudar={setConjunto} opcoes={Object.entries(CONJUNTOS).map(([v, c]) => [
          v, c.rotulo, c.estados.filter(e => e !== 'triagem').map(e => ESTADOS[e].rotulo).join(' · '),
        ])} />
        {atual?.estados === 'completo' && conjunto === 'enxuto' && (
          <p className="text-xs text-amarelo-700">Tarefas em Backlog vão para A fazer, Em revisão para Em andamento e Duplicadas para Canceladas.</p>
        )}
      </div>
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

/* ---------- Projeto ---------- */

export function ModalProjeto({ id, projetoId }) {
  const atual = projetoId ? acharProjeto(projetoId) : null;
  const [d, setD] = useState({
    nome: atual?.nome ?? '',
    lista_id: atual?.lista_id ?? listasDaConta()[0]?.id ?? null,
    estado: atual?.estado ?? 'planejado',
    inicio: atual?.inicio ?? '',
    entrega: atual?.entrega ?? '',
    cor: atual?.cor ?? CORES[0],
    iniciativa_id: atual?.iniciativa_id ?? null,
  });
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const mudar = novos => setD(x => ({ ...x, ...novos }));

  async function enviar() {
    const nome = d.nome.replace(/\s+/g, ' ').trim();
    if (!nome) { setFalha('Dê um nome para o projeto.'); return; }
    if (d.inicio && d.entrega && d.inicio > d.entrega) { setFalha('A entrega precisa ser depois do início.'); return; }
    setEnviando(true);
    setFalha('');
    try {
      const dados = { ...d, nome: nome.slice(0, 80), inicio: d.inicio || null, entrega: d.entrega || null };
      if (atual) {
        await salvarProjeto(atual.id, dados);
        fecharModal(id);
      } else {
        const novo = await criarProjeto(dados);
        fecharModal(id);
        location.hash = `#/tarefas/projetos/${novo.id}`;
      }
    } catch (erro) {
      setFalha(traduzirErro(erro));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      id={id} titulo={atual ? 'Editar projeto' : 'Novo projeto'} aoEnviar={enviar}
      rodape={<>
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
        <button type="submit" className={btn('marca')} disabled={enviando}>{atual ? 'Salvar' : 'Criar projeto'}</button>
      </>}
    >
      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={d.nome} maxLength={80} placeholder="Ex.: Mudança de apartamento" onChange={e => mudar({ nome: e.target.value })} />
      </label>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Onde fica</span>
          <Seletor tamanho="campo" value={d.lista_id ?? ''} onChange={e => mudar({ lista_id: e.target.value || null })}>
            <option value="">Em nenhuma lista</option>
            {listasDaConta().map(l => <option key={l.id} value={l.id}>{l.nome} ({l.chave})</option>)}
          </Seletor>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Estado</span>
          <Seletor tamanho="campo" value={d.estado} onChange={e => mudar({ estado: e.target.value })}>
            {Object.entries(ESTADOS_PROJETO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </Seletor>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Início <small>(opcional)</small></span>
          <input type="date" className={campoInput()} value={d.inicio ?? ''} onChange={e => mudar({ inicio: e.target.value })} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Entrega <small>(opcional)</small></span>
          <input type="date" className={campoInput()} value={d.entrega ?? ''} onChange={e => mudar({ entrega: e.target.value })} />
        </label>
      </div>
      {iniciativasDaConta().length > 0 && (
        <label className={campo}>
          <span className={campoRotulo}>Iniciativa <small>(agrupa projetos no roteiro)</small></span>
          <Seletor tamanho="campo" value={d.iniciativa_id ?? ''} onChange={e => mudar({ iniciativa_id: e.target.value || null })}>
            <option value="">Nenhuma</option>
            {iniciativasDaConta().map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
          </Seletor>
        </label>
      )}
      <div className={campo}>
        <span className={campoRotulo}>Cor</span>
        <EscolhaCor valor={d.cor} aoMudar={cor => mudar({ cor })} />
      </div>
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

/* ---------- Iniciativa ---------- */

export function ModalIniciativa({ id, iniciativaId }) {
  const atual = iniciativaId ? acharIniciativa(iniciativaId) : null;
  const [d, setD] = useState({
    nome: atual?.nome ?? '', estado: atual?.estado ?? 'planejada', inicio: atual?.inicio ?? '', fim: atual?.fim ?? '',
    cor: atual?.cor ?? '#7a5ce6', descricao: atual?.descricao ?? '',
  });
  const [falha, setFalha] = useState('');
  const mudar = novos => setD(x => ({ ...x, ...novos }));

  async function enviar() {
    const nome = d.nome.replace(/\s+/g, ' ').trim();
    if (!nome) { setFalha('Dê um nome para a iniciativa.'); return; }
    if (d.inicio && d.fim && d.inicio > d.fim) { setFalha('O fim precisa ser depois do início.'); return; }
    try {
      const dados = { ...d, nome: nome.slice(0, 80), inicio: d.inicio || null, fim: d.fim || null, descricao: d.descricao.trim() || null };
      if (atual) await salvarIniciativa(atual.id, dados); else await criarIniciativa(dados);
      fecharModal(id);
    } catch (erro) { setFalha(traduzirErro(erro)); }
  }

  async function apagar() {
    if (!await confirmar({ titulo: `Apagar a iniciativa "${atual.nome}"?`, mensagem: 'Os projetos dela continuam, sem iniciativa.', botao: 'Apagar' })) return;
    fecharModal(id);
    apagarIniciativa(atual.id).catch(e => toast(traduzirErro(e), 'erro'));
  }

  return (
    <Modal
      id={id} titulo={atual ? 'Editar iniciativa' : 'Nova iniciativa'} subtitulo="Agrupa projetos com o mesmo objetivo no roteiro." aoEnviar={enviar}
      rodape={<>
        {atual && <button type="button" className={cx(btn('fantasma'), 'mr-auto text-vermelho-600')} onClick={apagar}>Apagar</button>}
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
        <button type="submit" className={btn('marca')}>{atual ? 'Salvar' : 'Criar'}</button>
      </>}
    >
      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={d.nome} maxLength={80} placeholder="Ex.: Casa nova em 2027" onChange={e => mudar({ nome: e.target.value })} />
      </label>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Estado</span>
          <Seletor tamanho="campo" value={d.estado} onChange={e => mudar({ estado: e.target.value })}>
            {Object.entries(ESTADOS_INICIATIVA).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </Seletor>
        </label>
        <span />
        <label className={campo}>
          <span className={campoRotulo}>Início</span>
          <input type="date" className={campoInput()} value={d.inicio ?? ''} onChange={e => mudar({ inicio: e.target.value })} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Fim</span>
          <input type="date" className={campoInput()} value={d.fim ?? ''} onChange={e => mudar({ fim: e.target.value })} />
        </label>
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Descrição <small>(opcional)</small></span>
        <textarea className={cx(campoInput(), 'h-auto min-h-20 py-2.5')} value={d.descricao} maxLength={5000} onChange={e => mudar({ descricao: e.target.value })} />
      </label>
      <div className={campo}>
        <span className={campoRotulo}>Cor</span>
        <EscolhaCor valor={d.cor} aoMudar={cor => mudar({ cor })} />
      </div>
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

/* ---------- Salvar visão ---------- */

export function ModalSalvarVisao({ id, aoSalvar }) {
  const [nome, setNome] = useState('');
  const [falha, setFalha] = useState('');
  async function enviar() {
    const limpo = nome.replace(/\s+/g, ' ').trim();
    if (!limpo) { setFalha('Dê um nome para a visão.'); return; }
    try {
      await aoSalvar(limpo.slice(0, 60));
      fecharModal(id);
      toast('Visão salva.');
    } catch (erro) { setFalha(traduzirErro(erro)); }
  }
  return (
    <Modal
      id={id} titulo="Salvar visão" tamanho="estreita" aoEnviar={enviar}
      rodape={<>
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
        <button type="submit" className={btn('marca')}>Salvar</button>
      </>}
    >
      <p className="text-sm text-texto-2">Guarda o formato, os filtros e a exibição de agora, para abrir de novo com um clique.</p>
      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={nome} maxLength={60} placeholder="Ex.: Urgentes do trabalho" onChange={e => setNome(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

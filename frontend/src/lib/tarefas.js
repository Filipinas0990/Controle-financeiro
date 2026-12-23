import { estado, avisarMudanca } from './estado.js';
import { api } from './api.js';
import { recarregar } from './carga.js';
import { estaFechada, ativa, colunasDaConta, colunaDaTarefa, estadoNoConjuntoDaLista } from './tarefas-dados.js';

export * from './tarefas-dados.js';

/* ------------------------------------------------------------------ *
 *  Tarefas: ações
 *
 *  Mudam a tela na hora (otimista) e gravam em seguida; se a gravação
 *  falhar, a tela volta ao que era, relê do servidor e o erro sobe para
 *  quem chamou (a tela mostra o aviso). O tempo real (SSE) recarrega
 *  tudo logo depois, então o que o servidor calculou (número, histórico,
 *  próxima repetição) chega sozinho.
 *
 *  Ordem: double. Tarefa nova vai para o fim (o servidor calcula); ao
 *  arrastar, fica no meio das vizinhas. Vizinhas coladas demais: renumera
 *  tudo no servidor antes (POST /tarefas/renumeracao).
 * ------------------------------------------------------------------ */

const TABELAS = ['listasTarefas', 'tarefas', 'projetos', 'marcos', 'iniciativas', 'relacoesTarefas', 'visoesTarefas', 'colunasTarefas'];

async function otimista(mudar, gravar) {
  const antes = Object.fromEntries(TABELAS.map(t => [t, estado[t]]));
  mudar();
  avisarMudanca();
  try {
    return await gravar();
  } catch (falha) {
    Object.assign(estado, antes);
    avisarMudanca();
    recarregar().catch(() => {});
    throw falha;
  }
}

const trocar = (tabela, id, novo) => { estado[tabela] = estado[tabela].map(x => (x.id === id ? { ...x, ...novo } : x)); };
const juntar = (tabela, linha) => {
  estado[tabela] = [...estado[tabela].filter(x => x.id !== linha.id), linha];
  avisarMudanca();
  return linha;
};
const agora = () => new Date().toISOString();

/* ---------- Listas ---------- */

let criandoInicial = null;

/** Primeira visita: cria a lista "Pessoal" (PES), uma vez só, mesmo com duas abas. */
export function garantirListaInicial() {
  if (estado.listasTarefas.length) return Promise.resolve();
  criandoInicial ??= (async () => {
    try {
      await criarLista({ nome: 'Pessoal', chave: 'PES', contexto: 'vida', estados: 'completo', inicial: true });
    } catch (falha) {
      if (falha?.codigo === 'lista_existente') await recarregar();
      else throw falha;
    } finally {
      criandoInicial = null;
    }
  })();
  return criandoInicial;
}

export async function criarLista(dados) {
  return juntar('listasTarefas', await api('/listas-tarefas', { metodo: 'POST', corpo: dados }));
}

export async function salvarLista(id, campos) {
  await otimista(() => trocar('listasTarefas', id, campos), () => api(`/listas-tarefas/${id}`, { metodo: 'PATCH', corpo: campos }));
  // Lista que ficou enxuta: o servidor trocou estados de tarefas.
  if (campos.estados === 'enxuto') await recarregar();
}

export function apagarLista(id) {
  return otimista(
    () => {
      const saem = new Set(estado.tarefas.filter(t => t.lista_id === id).map(t => t.id));
      estado.listasTarefas = estado.listasTarefas.filter(l => l.id !== id);
      estado.tarefas = estado.tarefas.filter(t => !saem.has(t.id));
      estado.relacoesTarefas = estado.relacoesTarefas.filter(r => !saem.has(r.origem_id) && !saem.has(r.destino_id));
      estado.projetos = estado.projetos.map(p => (p.lista_id === id ? { ...p, lista_id: null } : p));
    },
    () => api(`/listas-tarefas/${id}`, { metodo: 'DELETE' }),
  );
}

/* ---------- Tarefas ---------- */

export async function criarTarefa(dados) {
  return juntar('tarefas', await api('/tarefas', { metodo: 'POST', corpo: dados }));
}

/** Como a tarefa fica na tela, antes da resposta (arquivada/excluida viram datas). */
function previa(t, campos) {
  const { arquivada, excluida, ...resto } = campos;
  const nova = { ...t, ...resto, atualizado_em: agora() };
  if (arquivada !== undefined) nova.arquivada_em = arquivada ? (t.arquivada_em ?? agora()) : null;
  if (excluida !== undefined) nova.excluida_em = excluida ? (t.excluida_em ?? agora()) : null;
  // Mudou de estado sem dizer a coluna: vai para a primeira do estado novo (como no servidor).
  if (resto.estado && resto.estado !== t.estado && !('coluna_id' in resto)) nova.coluna_id = null;
  if (resto.estado && resto.estado !== t.estado) {
    nova.concluida_em = estaFechada(resto.estado) ? (estaFechada(t.estado) ? t.concluida_em : agora()) : null;
  }
  if ('projeto_id' in resto && resto.projeto_id !== t.projeto_id && !('marco_id' in resto)) nova.marco_id = null;
  return nova;
}

/** campos: qualquer coluna editável + { arquivada?, excluida? }. */
export function salvarTarefa(id, campos) {
  return otimista(
    () => {
      estado.tarefas = estado.tarefas.map((t) => {
        if (t.id === id) return previa(t, campos);
        // Subtarefas acompanham a mãe na lixeira e no arquivo.
        if (t.pai_id === id && (campos.arquivada !== undefined || campos.excluida !== undefined)) {
          return previa(t, { arquivada: campos.arquivada, excluida: campos.excluida });
        }
        return t;
      });
    },
    async () => {
      const { proxima, ...linha } = await api(`/tarefas/${id}`, { metodo: 'PATCH', corpo: campos });
      trocar('tarefas', id, linha);
      if (proxima) estado.tarefas = [...estado.tarefas.filter(t => t.id !== proxima.id), proxima];
      avisarMudanca();
      return { ...linha, proxima };
    },
  );
}

/** Ordem para ficar entre `antes` e `depois` (null = ponta). */
export function ordemEntre(antes, depois) {
  if (antes == null && depois == null) return 1;
  if (antes == null) return depois - 1;
  if (depois == null) return antes + 1;
  return (antes + depois) / 2;
}

/** Duas ordens vizinhas coladas demais (depois de muitos arrastos no mesmo lugar)? */
export function precisaRenumerar(ordens) {
  for (let i = 1; i < ordens.length; i++) if (ordens[i] - ordens[i - 1] < 1e-6) return true;
  return false;
}

/**
 * Solta a tarefa entre as vizinhas `antesId` e `depoisId` (null = ponta),
 * mudando também os `campos` do grupo de destino (estado, prioridade…).
 */
export async function moverTarefa(id, campos, antesId, depoisId) {
  const ordemDe = x => (x ? estado.tarefas.find(t => t.id === x)?.ordem ?? null : null);
  let [a, b] = [ordemDe(antesId), ordemDe(depoisId)];
  if (a != null && b != null && precisaRenumerar([Math.min(a, b), Math.max(a, b)])) {
    await api('/tarefas/renumeracao', { metodo: 'POST' });
    await recarregar();
    [a, b] = [ordemDe(antesId), ordemDe(depoisId)];
  }
  return salvarTarefa(id, { ...campos, ordem: ordemEntre(a, b) });
}

export const arquivarTarefa = (id, sim = true) => salvarTarefa(id, { arquivada: sim });
export const excluirTarefa = id => salvarTarefa(id, { excluida: true });
export const restaurarTarefa = id => salvarTarefa(id, { excluida: false });

export function apagarDeVez(id) {
  return otimista(
    () => {
      estado.tarefas = estado.tarefas.filter(t => t.id !== id && t.pai_id !== id);
      estado.relacoesTarefas = estado.relacoesTarefas.filter(r => r.origem_id !== id && r.destino_id !== id);
    },
    () => api(`/tarefas/${id}`, { metodo: 'DELETE' }),
  );
}

export function esvaziarLixeira() {
  return otimista(
    () => {
      const saem = new Set(estado.tarefas.filter(t => t.excluida_em).map(t => t.id));
      estado.tarefas = estado.tarefas.filter(t => !saem.has(t.id));
      estado.relacoesTarefas = estado.relacoesTarefas.filter(r => !saem.has(r.origem_id) && !saem.has(r.destino_id));
    },
    () => api('/tarefas/lixeira', { metodo: 'DELETE' }),
  );
}

/* ---------- Relações, comentários e histórico ---------- */

export async function criarRelacao(origemId, destinoId, tipo) {
  return juntar('relacoesTarefas', await api('/relacoes-tarefas', { metodo: 'POST', corpo: { origem_id: origemId, destino_id: destinoId, tipo } }));
}

export function apagarRelacao(id) {
  return otimista(
    () => { estado.relacoesTarefas = estado.relacoesTarefas.filter(r => r.id !== id); },
    () => api(`/relacoes-tarefas/${id}`, { metodo: 'DELETE' }),
  );
}

export const lerComentarios = tarefaId => api(`/tarefas/${tarefaId}/comentarios`);
export const comentar = (tarefaId, texto) => api(`/tarefas/${tarefaId}/comentarios`, { metodo: 'POST', corpo: { texto } });
export const editarComentario = (tarefaId, id, texto) => api(`/tarefas/${tarefaId}/comentarios/${id}`, { metodo: 'PATCH', corpo: { texto } });
export const apagarComentario = (tarefaId, id) => api(`/tarefas/${tarefaId}/comentarios/${id}`, { metodo: 'DELETE' });
export const lerAtividades = tarefaId => api(`/tarefas/${tarefaId}/atividades`);
export const lerAtividadesDoProjeto = projetoId => api(`/projetos/${projetoId}/atividades`);

/* ---------- Projetos e marcos ---------- */

export async function criarProjeto(dados) {
  return juntar('projetos', await api('/projetos', { metodo: 'POST', corpo: dados }));
}

export function salvarProjeto(id, campos) {
  return otimista(() => trocar('projetos', id, campos), async () => {
    const linha = await api(`/projetos/${id}`, { metodo: 'PATCH', corpo: campos });
    trocar('projetos', id, linha);
    avisarMudanca();
    return linha;
  });
}

/** As tarefas ficam, sem projeto e sem marco. */
export function apagarProjeto(id) {
  return otimista(
    () => {
      estado.projetos = estado.projetos.filter(p => p.id !== id);
      estado.marcos = estado.marcos.filter(m => m.projeto_id !== id);
      estado.tarefas = estado.tarefas.map(t => (t.projeto_id === id ? { ...t, projeto_id: null, marco_id: null } : t));
    },
    () => api(`/projetos/${id}`, { metodo: 'DELETE' }),
  );
}

export async function criarMarco(dados) {
  return juntar('marcos', await api('/marcos', { metodo: 'POST', corpo: dados }));
}

export function salvarMarco(id, campos) {
  return otimista(() => trocar('marcos', id, campos), () => api(`/marcos/${id}`, { metodo: 'PATCH', corpo: campos }));
}

export function apagarMarco(id) {
  return otimista(
    () => {
      estado.marcos = estado.marcos.filter(m => m.id !== id);
      estado.tarefas = estado.tarefas.map(t => (t.marco_id === id ? { ...t, marco_id: null } : t));
    },
    () => api(`/marcos/${id}`, { metodo: 'DELETE' }),
  );
}

/* ---------- Iniciativas e visões ---------- */

export async function criarIniciativa(dados) {
  return juntar('iniciativas', await api('/iniciativas', { metodo: 'POST', corpo: dados }));
}

export function salvarIniciativa(id, campos) {
  return otimista(() => trocar('iniciativas', id, campos), () => api(`/iniciativas/${id}`, { metodo: 'PATCH', corpo: campos }));
}

export function apagarIniciativa(id) {
  return otimista(
    () => {
      estado.iniciativas = estado.iniciativas.filter(i => i.id !== id);
      estado.projetos = estado.projetos.map(p => (p.iniciativa_id === id ? { ...p, iniciativa_id: null } : p));
    },
    () => api(`/iniciativas/${id}`, { metodo: 'DELETE' }),
  );
}

export async function criarVisao(nome, config) {
  return juntar('visoesTarefas', await api('/visoes-tarefas', { metodo: 'POST', corpo: { nome, config } }));
}

export function salvarVisao(id, campos) {
  return otimista(() => trocar('visoesTarefas', id, campos), () => api(`/visoes-tarefas/${id}`, { metodo: 'PATCH', corpo: campos }));
}

export function apagarVisao(id) {
  return otimista(
    () => { estado.visoesTarefas = estado.visoesTarefas.filter(v => v.id !== id); },
    () => api(`/visoes-tarefas/${id}`, { metodo: 'DELETE' }),
  );
}

/* ---------- Colunas do quadro ---------- */

export async function criarColuna(dados) {
  return juntar('colunasTarefas', await api('/colunas-tarefas', { metodo: 'POST', corpo: dados }));
}

export function salvarColuna(id, campos) {
  return otimista(() => trocar('colunasTarefas', id, campos), () => api(`/colunas-tarefas/${id}`, { metodo: 'PATCH', corpo: campos }));
}

/** Troca a coluna de lugar com a vizinha que se vê no quadro. */
export async function moverColuna(id, vizinhaId) {
  const colunas = colunasDaConta();
  const col = colunas.find(c => c.id === id);
  const vizinha = colunas.find(c => c.id === vizinhaId);
  if (!col || !vizinha) return;
  const [a, b] = [col.ordem, vizinha.ordem];
  // Ordens iguais (não deveria): afasta um pouco para não ficarem empatadas.
  const desempate = colunas.indexOf(vizinha) > colunas.indexOf(col) ? 0.5 : -0.5;
  await salvarColuna(id, { ordem: a === b ? b + desempate : b });
  if (a !== b) await salvarColuna(vizinha.id, { ordem: a });
}

/** Tarefas (fora do arquivo e da lixeira) que aparecem na coluna. */
export function tarefasDaColuna(id, colunas = colunasDaConta()) {
  return estado.tarefas.filter(t => ativa(t) && colunaDaTarefa(t, colunas)?.id === id);
}

/**
 * Apaga a coluna. Antes, as tarefas dela vão para `destinoId`, uma por vez
 * pelo caminho de sempre (histórico, repetição). Numa lista que não tem o
 * estado da coluna de destino, a tarefa fica no equivalente.
 */
export async function apagarColuna(id, destinoId = null) {
  const destino = colunasDaConta().find(c => c.id === destinoId);
  if (destino) {
    for (const t of tarefasDaColuna(id)) {
      const novo = estadoNoConjuntoDaLista(destino.estado, t.lista_id);
      await salvarTarefa(t.id, { estado: novo, coluna_id: novo === destino.estado ? destino.id : null });
    }
  }
  return otimista(
    () => {
      estado.colunasTarefas = estado.colunasTarefas.filter(c => c.id !== id);
      estado.tarefas = estado.tarefas.map(t => (t.coluna_id === id ? { ...t, coluna_id: null } : t));
    },
    () => api(`/colunas-tarefas/${id}`, { metodo: 'DELETE' }),
  );
}

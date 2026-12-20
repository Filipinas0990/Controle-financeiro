import { estado, avisarMudanca } from './estado.js';
import { backend } from './armazenamento.js';
import { recarregar } from './carga.js';

/* ------------------------------------------------------------------ *
 *  Tarefas (quadros estilo Trello): seletores e ações
 *
 *  As ações mudam a tela na hora (otimista) e gravam em seguida; se a
 *  gravação falhar, a tela volta ao estado anterior, relê do servidor e o
 *  erro sobe para quem chamou (a tela mostra o aviso).
 *
 *  Ordem: double. Item novo vai para o fim; ao arrastar, fica no meio dos
 *  vizinhos (ordemEntre). Quando as ordens ficam coladas demais, a coluna
 *  é renumerada (1, 2, 3…) num pedido só.
 * ------------------------------------------------------------------ */

const NOME_INICIAL = 'Minhas tarefas';

const porOrdem = (a, b) => (a.ordem - b.ordem) || String(a.criado_em ?? '').localeCompare(String(b.criado_em ?? ''));

export const quadrosDaConta = () => [...estado.quadros].sort(porOrdem);
export const colunasDe = quadroId => estado.colunas.filter(c => c.quadro_id === quadroId).sort(porOrdem);
export const cartoesDe = colunaId => estado.cartoes.filter(c => c.coluna_id === colunaId).sort(porOrdem);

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

const proximaOrdem = lista => (lista.length ? lista.at(-1).ordem + 1 : 1);
const umaLinha = r => (Array.isArray(r) ? r[0] : r);

/** Muda a tela, grava; se falhar, desfaz, relê do servidor e repassa o erro. */
async function otimista(mudar, gravar) {
  const antes = { quadros: estado.quadros, colunas: estado.colunas, cartoes: estado.cartoes };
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

/* ---------- Quadros ---------- */

let criandoInicial = null;

/** Primeira visita: cria "Minhas tarefas" (uma vez só, mesmo com chamadas juntas ou duas abas). */
export function garantirQuadroInicial() {
  if (estado.quadros.length) return Promise.resolve();
  criandoInicial ??= (async () => {
    try {
      await criarQuadro(NOME_INICIAL, { inicial: true });
    } catch (falha) {
      if (falha?.codigo === 'quadro_existente') await recarregar();   // outra aba criou antes
      else throw falha;
    } finally {
      criandoInicial = null;
    }
  })();
  return criandoInicial;
}

/** Cria o quadro (com as 3 colunas padrão) e devolve o id. */
export async function criarQuadro(nome, { inicial = false } = {}) {
  const { quadro, colunas } = await backend().criarQuadro(nome.trim(), { inicial });
  estado.quadros = [...estado.quadros, quadro];
  estado.colunas = [...estado.colunas, ...colunas];
  avisarMudanca();
  return quadro.id;
}

export function renomearQuadro(id, nome) {
  return otimista(
    () => { estado.quadros = estado.quadros.map(q => (q.id === id ? { ...q, nome } : q)); },
    () => backend().atualizar('quadros', id, { nome }),
  );
}

export function apagarQuadro(id) {
  const colunas = new Set(colunasDe(id).map(c => c.id));
  return otimista(
    () => {
      estado.quadros = estado.quadros.filter(q => q.id !== id);
      estado.colunas = estado.colunas.filter(c => c.quadro_id !== id);
      estado.cartoes = estado.cartoes.filter(c => !colunas.has(c.coluna_id));
    },
    () => backend().remover('quadros', id),
  );
}

/* ---------- Colunas ---------- */

export async function criarColuna(quadroId, nome) {
  const linha = umaLinha(await backend().inserir('colunas', { quadro_id: quadroId, nome: nome.trim(), ordem: proximaOrdem(colunasDe(quadroId)) }));
  estado.colunas = [...estado.colunas, linha];
  avisarMudanca();
  return linha.id;
}

export function renomearColuna(id, nome) {
  return otimista(
    () => { estado.colunas = estado.colunas.map(c => (c.id === id ? { ...c, nome } : c)); },
    () => backend().atualizar('colunas', id, { nome }),
  );
}

export function apagarColuna(id) {
  return otimista(
    () => {
      estado.colunas = estado.colunas.filter(c => c.id !== id);
      estado.cartoes = estado.cartoes.filter(c => c.coluna_id !== id);
    },
    () => backend().remover('colunas', id),
  );
}

/** Move a coluna para a posição `indice` do quadro. */
export function moverColuna(colunaId, indice) {
  const coluna = estado.colunas.find(c => c.id === colunaId);
  if (!coluna) return Promise.resolve();
  const outras = colunasDe(coluna.quadro_id).filter(c => c.id !== colunaId);
  const ordem = ordemEntre(outras[indice - 1]?.ordem ?? null, outras[indice]?.ordem ?? null);
  return otimista(
    () => { estado.colunas = estado.colunas.map(c => (c.id === colunaId ? { ...c, ordem } : c)); },
    () => backend().atualizar('colunas', colunaId, { ordem }),
  );
}

/* ---------- Cartões ---------- */

export async function criarCartao(colunaId, titulo) {
  const linha = umaLinha(await backend().inserir('cartoes', {
    coluna_id: colunaId, titulo: titulo.trim(), ordem: proximaOrdem(cartoesDe(colunaId)),
  }));
  estado.cartoes = [...estado.cartoes, linha];
  avisarMudanca();
  return linha.id;
}

/** campos: { titulo?, descricao?, prazo?, etiqueta? } */
export function salvarCartao(id, campos) {
  return otimista(
    () => { estado.cartoes = estado.cartoes.map(c => (c.id === id ? { ...c, ...campos } : c)); },
    () => backend().atualizar('cartoes', id, campos),
  );
}

export function apagarCartao(id) {
  return otimista(
    () => { estado.cartoes = estado.cartoes.filter(c => c.id !== id); },
    () => backend().remover('cartoes', id),
  );
}

/** Move o cartão para a posição `indice` da coluna de destino (pode ser a mesma). */
export async function moverCartao(cartaoId, colunaDestinoId, indice) {
  const outros = cartoesDe(colunaDestinoId).filter(c => c.id !== cartaoId);
  const ordem = ordemEntre(outros[indice - 1]?.ordem ?? null, outros[indice]?.ordem ?? null);
  await otimista(
    () => { estado.cartoes = estado.cartoes.map(c => (c.id === cartaoId ? { ...c, coluna_id: colunaDestinoId, ordem } : c)); },
    () => backend().atualizar('cartoes', cartaoId, { coluna_id: colunaDestinoId, ordem }),
  );
  // Muitos arrastos no mesmo lugar deixam as ordens coladas: renumera a coluna (1, 2, 3…).
  const lista = cartoesDe(colunaDestinoId);
  if (precisaRenumerar(lista.map(c => c.ordem))) {
    const novas = new Map(lista.map((c, i) => [c.id, i + 1]));
    estado.cartoes = estado.cartoes.map(c => (novas.has(c.id) ? { ...c, ordem: novas.get(c.id) } : c));
    avisarMudanca();
    await backend().renumerarCartoes([...novas].map(([id, o]) => ({ id, ordem: o })));
  }
}

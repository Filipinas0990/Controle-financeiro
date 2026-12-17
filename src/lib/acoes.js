import { estado, avisarMudanca } from './estado.js';
import { db } from './db.js';
import { recarregar } from './carga.js';
import { valorEfetivo } from './calculos.js';
import { fmt } from './formato.js';
import { infoCategoria } from './categorias.js';
import { chaveHoje, rotuloMes } from './datas.js';
import { traduzirErro } from './erros.js';
import { confirmar } from './modais.js';
import { toast } from './toasts.js';

/* ------------------------------------------------------------------ *
 *  Ações usadas por mais de uma tela
 * ------------------------------------------------------------------ */

const SEM_FILTROS = { tipo: 'todas', busca: '', categoria: '' };

/** Troca de página pela URL (#/pagina). Na mesma página, só redesenha. */
export function navegar(pagina) {
  const alvo = `#/${pagina}`;
  if (location.hash === alvo) avisarMudanca();
  else location.hash = alvo;
}

/** Rola até o elemento assim que ele existir (a página pode estar sendo trocada). */
export function rolarAte(id, tentativas = 30) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  else if (tentativas > 0) requestAnimationFrame(() => rolarAte(id, tentativas - 1));
}

/* ---------- Mês e filtros ---------- */

export function mudarMes(passo) {
  estado.mesSel += passo;
  avisarMudanca();
}

export function irParaMesAtual() {
  estado.mesSel = chaveHoje();
  avisarMudanca();
}

export function mudarFiltros(campos) {
  estado.filtros = { ...estado.filtros, ...campos };
  avisarMudanca();
}

export function limparFiltros() {
  mudarFiltros(SEM_FILTROS);
}

export function verPendentes() {
  estado.filtros = { ...SEM_FILTROS, tipo: 'pendentes' };
  navegar('transacoes');
}

export function verCategoria(categoria = '') {
  estado.filtros = { ...SEM_FILTROS, tipo: 'saida', categoria };
  navegar('transacoes');
}

/* ---------- Escolhas de tela ---------- */

export function mudarModoFluxo(modo) {
  estado.modoFluxo = modo;
  avisarMudanca();
}

export function mudarPeriodoRelatorio(meses) {
  estado.periodoRel = meses;
  avisarMudanca();
}

export function alternarTabela(id) {
  estado.tabelasAbertas = { ...estado.tabelasAbertas, [id]: !estado.tabelasAbertas[id] };
  avisarMudanca();
}

/* ---------- Limite de gastos ---------- */

export function alternarPrevistosLimites() {
  estado.previstosLimites = !estado.previstosLimites;
  avisarMudanca();
}

/** Mostra a categoria no gráfico de ritmo ('' = todas com limite). */
export function verRitmoDaCategoria(categoria = '', rolar = true) {
  estado.categoriaRitmo = categoria;
  avisarMudanca();
  if (rolar) rolarAte('card-ritmo-limites');
}

/** Tira o limite da categoria do mês aberto em diante (os meses anteriores ficam como estão). */
export async function removerLimite(categoria) {
  const nome = infoCategoria(categoria, estado.contexto, 'saida').rotulo;
  const mes  = rotuloMes(estado.mesSel).toLowerCase();
  const ok = await confirmar({
    titulo:   'Remover limite?',
    mensagem: `${nome} fica sem limite de ${mes} em diante. Os meses anteriores continuam como estão.`,
  });
  if (!ok) return;
  try {
    await db.removerLimite(categoria, estado.mesSel);
    await recarregar();
    toast(`Limite de ${nome} removido de ${mes} em diante.`);
  } catch (falha) {
    toast(traduzirErro(falha), 'erro');
  }
}

/* ---------- Lançamentos ---------- */

/** Pago ⇄ pendente. Devolve true se deu certo. */
export async function alternarStatus(t) {
  const novo = t.status === 'pendente' ? 'pago' : 'pendente';
  try {
    await db.definirStatus(t, novo);
    await recarregar();
    toast(novo === 'pendente' ? 'Voltou para pendente.' : t.tipo === 'entrada' ? 'Marcado como recebido.' : 'Marcado como pago.');
    return true;
  } catch (falha) {
    toast(traduzirErro(falha), 'erro');
    return false;
  }
}

export async function removerTransacao(t) {
  const ok = await confirmar({
    titulo:   'Remover transação?',
    mensagem: `"${t.descricao}" (${fmt(valorEfetivo(t))}) será apagada, junto com os abatimentos dela. Não dá para desfazer.`,
  });
  if (!ok) return;
  try {
    await db.removerTransacao(t);
    await recarregar();
    toast('Transação removida.');
  } catch (falha) {
    toast(traduzirErro(falha), 'erro');
  }
}

import { estado, avisarMudanca } from './estado.js';
import { db } from './db.js';
import { recarregar } from './carga.js';
import { interpretarTexto, quandoTexto, concluido } from './agenda.js';
import { chaveDoIso } from './datas.js';
import { traduzirErro } from './erros.js';
import { abrirModal } from './modais.js';
import { toast } from './toasts.js';

/* ------------------------------------------------------------------ *
 *  Ações da agenda
 * ------------------------------------------------------------------ */

/** Liga ou desliga um grupo (compromissos, contas, receitas, concluídos) no calendário. */
export function alternarFiltroAgenda(grupo) {
  estado.filtrosAgenda = { ...estado.filtrosAgenda, [grupo]: !estado.filtrosAgenda[grupo] };
  avisarMudanca();
}

/** Abre o item: compromisso na janela dele, lançamento na janela de transação. */
export function abrirItem(item) {
  if (item.origem === 'compromisso') abrirModal('compromisso', { c: item.compromisso, ocorrencia: item.data });
  else abrirModal('transacao', { t: item.transacao });
}

/** Concluído ⇄ pendente, só naquela data (nas repetições, cada data é uma). */
export async function alternarConcluido(c, data) {
  const novo = !concluido(c, data);
  try {
    await db.concluirCompromisso(c.id, data, novo);
    await recarregar();
    toast(novo ? 'Compromisso concluído.' : 'Compromisso reaberto.');
    return true;
  } catch (falha) {
    toast(traduzirErro(falha), 'erro');
    return false;
  }
}

/** "Dentista sexta 14h" vira um compromisso. Devolve a mensagem de erro, ou null quando deu certo. */
export async function adicionarRapido(texto) {
  const { titulo, data, hora } = interpretarTexto(texto);
  if (!titulo) return 'Escreva o que é, por exemplo: "Dentista sexta 14h".';
  try {
    await db.criarCompromisso({ titulo, local: null, data, hora, repetir: 'nao', lembrete: null });
    estado.mesSel = chaveDoIso(data);   // mostra o mês em que ele caiu
    await recarregar();
  } catch (falha) {
    return traduzirErro(falha);
  }
  toast(`${titulo}: ${quandoTexto(data, hora)}.`);
  return null;
}

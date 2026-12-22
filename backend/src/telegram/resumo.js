import { ACOES, ehAcao, descreverAcao, resumoDosItens } from '../compartilhado/acoes.js';

/* ------------------------------------------------------------------ *
 *  Resumo de uma resposta do assistente para o Telegram (HTML + botões)
 *
 *  O cartão pode misturar lançamentos com tarefas, compromissos, treinos,
 *  estudos e metas (itens com acao): aí o botão vira ✅ Confirmar.
 *
 *  Sem proposta: só o texto. Com proposta: quantidade, totais, período,
 *  até 5 itens, "… e mais N", repetidos, aviso e, com mais de uma conta
 *  na conversa, onde vai lançar. Botões: ✅ Lançar, ❌ Descartar,
 *  ✏️ Revisar no app e (várias contas) ↔️ Trocar.
 *  callback_data: l:<id> | d:<id> | t:<id> (≤ 64 bytes).
 * ------------------------------------------------------------------ */

const MAX_ITENS = 5;

/** A conta seguinte à de userId, na ordem da conversa (a mesma para o botão "Trocar" e para o robô). */
export function proximaConta(contas, userId) {
  if (contas.length < 2) return null;
  return contas[(contas.findIndex(c => c.userId === userId) + 1) % contas.length];
}

/** Escapa texto de fora para o HTML do Telegram. */
export const escapar = texto => String(texto ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const fmtValor = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = iso => `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}`;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/**
 * mensagem: { id, texto, proposta }. opcoes: rotuloCategoria(id, tipo),
 * urlApp (botão Revisar no app), contas: [{ userId, rotulo, ativa }].
 */
export function montarResumo(mensagem, { rotuloCategoria = () => '', urlApp = null, contas = [] } = {}) {
  const texto = escapar(mensagem.texto).trim();
  const p = mensagem.proposta;
  if (!p?.itens?.length || p.estado !== 'aberta') return { html: texto || '…', botoes: [] };

  const itens = p.itens;
  const marcados = itens.filter(i => i.marcado !== false);
  const lancamentos = itens.filter(i => !ehAcao(i));
  const soLancamentos = lancamentos.length === itens.length;
  const soma = tipo => marcados.filter(i => !ehAcao(i) && i.tipo === tipo).reduce((a, i) => a + Number(i.valor), 0);
  const linhas = [];
  if (texto) linhas.push(texto, '');

  const totais = [`<b>${soLancamentos ? plural(itens.length, 'lançamento', 'lançamentos') : resumoDosItens(itens)}</b>`];
  if (soma('saida')) totais.push(`− ${fmtValor(soma('saida'))}`);
  if (soma('entrada')) totais.push(`+ ${fmtValor(soma('entrada'))}`);
  linhas.push(totais.join(' · '));
  if (soLancamentos && itens.length > 1) {
    const datas = itens.map(i => i.data).sort();
    linhas.push(datas[0] === datas.at(-1) ? fmtData(datas[0]) : `${fmtData(datas[0])} a ${fmtData(datas.at(-1))}`);
  }

  for (const i of itens.slice(0, MAX_ITENS)) {
    let linha;
    if (ehAcao(i)) {
      const { titulo, detalhes } = descreverAcao(i);
      linha = `${ACOES[i.acao].emoji} ${[`<b>${escapar(titulo)}</b>`, ...detalhes.map(escapar)].join(' · ')}`;
    } else {
      const valor = i.tipo === 'entrada' ? `+ ${fmtValor(i.valor)}` : fmtValor(i.valor);
      const partes = [escapar(i.descricao), valor, escapar(rotuloCategoria(i.categoria, i.tipo) || 'Sem categoria'), fmtData(i.data)];
      if (i.status === 'pendente') partes.push('pendente');
      linha = `• ${partes.join(' · ')}`;
    }
    linhas.push(i.marcado === false ? `<s>${linha}</s>` : linha);
  }
  if (itens.length > MAX_ITENS) linhas.push(`… e mais ${itens.length - MAX_ITENS}`);

  const repetidosFora = itens.filter(i => i.duplicado && i.marcado === false).length;
  if (repetidosFora === 1) linhas.push('⚠️ 1 parece já lançado e ficou de fora.');
  else if (repetidosFora > 1) linhas.push(`⚠️ ${repetidosFora} parecem já lançados e ficaram de fora.`);
  else if (itens.length === 1 && itens[0].duplicado) linhas.push('⚠️ Parece que este já foi lançado.');
  if (p.aviso) linhas.push(`⚠️ ${escapar(p.aviso)}`);
  if (!marcados.length) linhas.push(soLancamentos ? 'Nenhum item novo para lançar.' : 'Nenhum item novo para salvar.');

  const ativa = contas.find(c => c.ativa);
  const outra = ativa ? proximaConta(contas, ativa.userId) : null;
  if (contas.length > 1 && ativa) linhas.push(`${soLancamentos ? 'Lançar' : 'Salvar'} em: <b>${escapar(ativa.rotulo)}</b>`);

  const primeira = [];
  if (marcados.length) {
    const verbo = soLancamentos ? 'Lançar' : 'Confirmar';
    primeira.push({ text: itens.length === 1 ? `✅ ${verbo}` : `✅ ${verbo} ${marcados.length}`, callback_data: `l:${mensagem.id}` });
  }
  primeira.push({ text: '❌ Descartar', callback_data: `d:${mensagem.id}` });
  const segunda = [];
  if (urlApp) segunda.push({ text: '✏️ Revisar no app', url: urlApp });
  if (contas.length > 1 && outra) segunda.push({ text: `↔️ Trocar para ${outra.rotulo}`, callback_data: `t:${mensagem.id}` });

  return { html: linhas.join('\n'), botoes: [primeira, segunda].filter(linha => linha.length) };
}

/* ---------- Confirmações depois do toque (frases sorteadas, sem IA) ---------- */

const sortear = (lista, sorte) => lista[Math.min(lista.length - 1, Math.floor(sorte() * lista.length))];

// Gasto: o bolso sente, mas o controle agradece.
const LANCOU_SAIDA = [
  (d, v) => `✅ Anotado! <b>${d}</b> · ${v}. Seu bolso sentiu, mas o controle agradece. 😅`,
  (d, v) => `✅ Lá se foi <b>${d}</b> · ${v}. Pelo menos agora está registrado! 💸`,
  (d, v) => `✅ <b>${d}</b> · ${v} anotado. O dinheiro foi embora, mas deixou recibo. 🧾`,
  (d, v) => `✅ Feito! <b>${d}</b> · ${v}. Contei pro seu extrato antes que ele descobrisse sozinho. 🤫`,
  (d, v) => `✅ <b>${d}</b> · ${v} lançado. Respira fundo e segue o baile. 🕺`,
  (d, v) => `✅ Registrado: <b>${d}</b> · ${v}. Prometo não contar pra ninguém. 🤐`,
];
// Entrada: hoje tem!
const LANCOU_ENTRADA = [
  (d, v) => `✅ Opa! <b>${d}</b> · ${v} entrando. Hoje tem! 🤑`,
  (d, v) => `✅ Dinheiro na área: <b>${d}</b> · ${v}. Já pode fazer a dancinha. 💃`,
  (d, v) => `✅ <b>${d}</b> · ${v} anotado. Que venham muitos desses! 🙌`,
  (d, v) => `✅ Caiu na conta: <b>${d}</b> · ${v}. O cofrinho agradece. 🐷`,
];
const LANCOU_VARIOS = [
  (n, t) => `✅ Prontinho! <b>${n} lançamentos</b>${t} registrados. Faxina financeira feita! 🧹`,
  (n, t) => `✅ <b>${n} lançamentos</b>${t} no lugar. Seu contador ficaria orgulhoso. 🤓`,
  (n, t) => `✅ Feito! <b>${n} lançamentos</b>${t}. Se a fatura doeu, pelo menos está organizada. 😅`,
  (n, t) => `✅ <b>${n} lançamentos</b>${t} anotados. Mais rápido que abrir o app do banco! ⚡`,
  (n, t) => `✅ Tudo dentro: <b>${n} lançamentos</b>${t}. Planilha? Nunca mais. 😎`,
];
const DESCARTOU = [
  "❌ Descartado! Esse aí nunca existiu. 🫥",
  "❌ Ok, joguei no lixo. Ninguém viu nada. 🗑️",
  "❌ Descartado. Finge que foi um sonho. 💭",
  "❌ Feito, apaguei da memória. Igual a gente faz com a fatura do mês passado. 😬",
];

// Uma ação só: a frase diz o que entrou.
const FEZ_ACAO = {
  tarefa:      t => `✅ Tarefa anotada: <b>${t}</b>. Uma coisa a menos pra guardar de cabeça! 📝`,
  compromisso: (t, d) => `✅ Na agenda: <b>${t}</b>${d ? ` · ${d}` : ''}. Agora não tem como esquecer! 📅`,
  treino:      (t, d) => `✅ Treino registrado: <b>${t}</b>${d ? ` · ${d}` : ''}. Mandou bem! 💪`,
  estudo:      (t, d) => `✅ Estudo registrado: <b>${t}</b>${d ? ` · ${d}` : ''}. Cabeça agradece! 📚`,
  meta:        (t, d) => `✅ Meta atualizada: <b>${t}</b>${d ? ` · ${d}` : ''}. Pra cima! 🎯`,
};

/**
 * Frase que substitui o cartão depois do ✅: sorteada de uma lista (zero tokens) e com o que
 * entrou — descrição e valor (um item) ou quantidade e total (vários). Sem os itens, só a contagem.
 */
export function confirmacaoLancado(itens = [], sorte = Math.random, quantidade = null) {
  const lancados = itens.filter(i => i.marcado !== false);
  if (lancados.some(ehAcao)) {
    if (lancados.length === 1) {
      const { titulo, detalhes } = descreverAcao(lancados[0]);
      return FEZ_ACAO[lancados[0].acao](escapar(titulo), escapar(detalhes[0] ?? ''));
    }
    return `✅ Prontinho! <b>${escapar(resumoDosItens(lancados))}</b> no lugar. 🙌`;
  }
  if (lancados.length === 1) {
    const i = lancados[0];
    const lista = i.tipo === 'entrada' ? LANCOU_ENTRADA : LANCOU_SAIDA;
    return sortear(lista, sorte)(escapar(i.descricao), fmtValor(i.valor));
  }
  const n = lancados.length || quantidade || 0;
  if (n === 1) return '✅ Prontinho! <b>1 lançamento</b> registrado. 👍';
  const soma = tipo => lancados.filter(i => i.tipo === tipo).reduce((a, i) => a + Number(i.valor), 0);
  const partes = [soma('saida') && `− ${fmtValor(soma('saida'))}`, soma('entrada') && `+ ${fmtValor(soma('entrada'))}`].filter(Boolean);
  return sortear(LANCOU_VARIOS, sorte)(n, partes.length ? ` (${partes.join(' · ')})` : '');
}

export const confirmacaoDescartado = (sorte = Math.random) => sortear(DESCARTOU, sorte);

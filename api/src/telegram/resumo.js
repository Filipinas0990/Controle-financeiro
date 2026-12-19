/* ------------------------------------------------------------------ *
 *  Resumo de uma resposta do assistente para o Telegram (HTML + botões)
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
  const soma = tipo => marcados.filter(i => i.tipo === tipo).reduce((a, i) => a + Number(i.valor), 0);
  const linhas = [];
  if (texto) linhas.push(texto, '');

  const totais = [`<b>${plural(itens.length, 'lançamento', 'lançamentos')}</b>`];
  if (soma('saida')) totais.push(`− ${fmtValor(soma('saida'))}`);
  if (soma('entrada')) totais.push(`+ ${fmtValor(soma('entrada'))}`);
  linhas.push(totais.join(' · '));
  if (itens.length > 1) {
    const datas = itens.map(i => i.data).sort();
    linhas.push(datas[0] === datas.at(-1) ? fmtData(datas[0]) : `${fmtData(datas[0])} a ${fmtData(datas.at(-1))}`);
  }

  for (const i of itens.slice(0, MAX_ITENS)) {
    const valor = i.tipo === 'entrada' ? `+ ${fmtValor(i.valor)}` : fmtValor(i.valor);
    const partes = [escapar(i.descricao), valor, escapar(rotuloCategoria(i.categoria, i.tipo) || 'Sem categoria'), fmtData(i.data)];
    if (i.status === 'pendente') partes.push('pendente');
    const linha = `• ${partes.join(' · ')}`;
    linhas.push(i.marcado === false ? `<s>${linha}</s>` : linha);
  }
  if (itens.length > MAX_ITENS) linhas.push(`… e mais ${itens.length - MAX_ITENS}`);

  const repetidosFora = itens.filter(i => i.duplicado && i.marcado === false).length;
  if (repetidosFora === 1) linhas.push('⚠️ 1 parece já lançado e ficou de fora.');
  else if (repetidosFora > 1) linhas.push(`⚠️ ${repetidosFora} parecem já lançados e ficaram de fora.`);
  else if (itens.length === 1 && itens[0].duplicado) linhas.push('⚠️ Parece que este já foi lançado.');
  if (p.aviso) linhas.push(`⚠️ ${escapar(p.aviso)}`);
  if (!marcados.length) linhas.push('Nenhum item novo para lançar.');

  const ativa = contas.find(c => c.ativa);
  const outra = ativa ? proximaConta(contas, ativa.userId) : null;
  if (contas.length > 1 && ativa) linhas.push(`Lançar em: <b>${escapar(ativa.rotulo)}</b>`);

  const primeira = [];
  if (marcados.length) {
    primeira.push({ text: itens.length === 1 ? '✅ Lançar' : `✅ Lançar ${marcados.length}`, callback_data: `l:${mensagem.id}` });
  }
  primeira.push({ text: '❌ Descartar', callback_data: `d:${mensagem.id}` });
  const segunda = [];
  if (urlApp) segunda.push({ text: '✏️ Revisar no app', url: urlApp });
  if (contas.length > 1 && outra) segunda.push({ text: `↔️ Trocar para ${outra.rotulo}`, callback_data: `t:${mensagem.id}` });

  return { html: linhas.join('\n'), botoes: [primeira, segunda].filter(linha => linha.length) };
}

/* ---------- Confirmações depois do toque (frases sorteadas, sem IA) ---------- */

const sortear = (lista, sorte) => lista[Math.min(lista.length - 1, Math.floor(sorte() * lista.length))];

const LANCOU_UM = [
  (d, v) => `✅ Prontinho! <b>${d}</b> · ${v} já está nas suas transações.`,
  (d, v) => `✅ Anotado: <b>${d}</b>, ${v}.`,
  (d, v) => `✅ Feito! Lancei <b>${d}</b> (${v}).`,
  (d, v) => `✅ Tudo certo, <b>${d}</b> de ${v} registrado.`,
  (d, v) => `✅ Lançado! <b>${d}</b> · ${v} 👍`,
];
const LANCOU_VARIOS = [
  (n, t) => `✅ Prontinho! <b>${n} lançamentos</b> registrados${t}.`,
  (n, t) => `✅ Feito! Os <b>${n} lançamentos</b> já estão no app${t}.`,
  (n, t) => `✅ Anotei tudo: <b>${n} lançamentos</b>${t}.`,
  (n, t) => `✅ Tudo certo! <b>${n} lançamentos</b> entraram nas suas transações${t}.`,
];
const DESCARTOU = ['❌ Ok, descartei. 👍', '❌ Descartado, sem problemas.', '❌ Tudo bem, deixei de lado.', '❌ Combinado, não lancei nada.'];

/**
 * Frase que substitui o cartão depois do ✅: sorteada de uma lista (zero tokens) e com o que
 * entrou — descrição e valor (um item) ou quantidade e total (vários). Sem os itens, só a contagem.
 */
export function confirmacaoLancado(itens = [], sorte = Math.random, quantidade = null) {
  const lancados = itens.filter(i => i.marcado !== false);
  if (lancados.length === 1) {
    const i = lancados[0];
    const valor = i.tipo === 'entrada' ? `+ ${fmtValor(i.valor)}` : fmtValor(i.valor);
    return sortear(LANCOU_UM, sorte)(escapar(i.descricao), valor);
  }
  const n = lancados.length || quantidade || 0;
  if (n === 1) return '✅ Prontinho! <b>1 lançamento</b> registrado.';
  const soma = tipo => lancados.filter(i => i.tipo === tipo).reduce((a, i) => a + Number(i.valor), 0);
  const partes = [soma('saida') && `− ${fmtValor(soma('saida'))}`, soma('entrada') && `+ ${fmtValor(soma('entrada'))}`].filter(Boolean);
  return sortear(LANCOU_VARIOS, sorte)(n, partes.length ? ` (${partes.join(' · ')})` : '');
}

export const confirmacaoDescartado = (sorte = Math.random) => sortear(DESCARTOU, sorte);

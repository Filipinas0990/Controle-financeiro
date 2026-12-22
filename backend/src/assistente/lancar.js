import { emTransacao } from '../banco.js';
import { erroHttp } from '../util.js';
import { hojeNoBrasil } from '../ia.js';
import { nomeContainer, chaveDoNome, chaveDoIso } from '../compartilhado/meses.js';
import { SAIDA } from './nucleo.js';
import { gravarAcoes } from './acoes.js';
import { ehAcao } from '../compartilhado/acoes.js';

/* ------------------------------------------------------------------ *
 *  Lançar uma proposta do assistente (o "✅ Lançar", no app e no Telegram)
 *
 *  Tudo numa transação, com a mensagem travada (for update): dois toques
 *  ao mesmo tempo (ou um no app e outro no Telegram) gravam uma vez só.
 *  Cada item vai para o mês da própria data, no espaço da conta; o mês que
 *  falta é criado com o mesmo nome que a tela usa ("Dezembro 2026"). Data
 *  futura entra como pendente. Uma linha de atividade por mês.
 *
 *  Itens com acao (tarefa, compromisso, treino, estudo, meta) vêm da
 *  proposta guardada: do app só vale o marcado/desmarcado de cada um.
 *  Vão na mesma transação (acoes.js): ou entra tudo, ou nada.
 * ------------------------------------------------------------------ */

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * itens: os do cartão (editados no app) ou null para usar os da proposta.
 * Só os marcados são gravados. Devolve { lancados, meses, mensagem }
 * (lancados conta tudo o que entrou: lançamentos e ações).
 */
export async function lancarProposta({ pool, userId, mensagemId, itens = null, origem = 'app' }) {
  return emTransacao(pool, async (cliente) => {
    const { rows: [linha] } = await cliente.query(
      `select proposta from mensagens
        where id = $1 and user_id = $2 and papel = 'assistente' and proposta is not null
        for update`, [mensagemId, userId]);
    if (!linha) throw erroHttp(404, 'Cartão não encontrado.', 'proposta_inexistente');
    if (linha.proposta.estado !== 'aberta') {
      throw erroHttp(409, 'Este cartão já foi lançado, descartado ou corrigido.', 'proposta_fechada');
    }

    const salvos = (linha.proposta.itens ?? []).map((item, i) => ({ chave: i, ...item }));
    const salvoPorChave = new Map(salvos.map(s => [s.chave, s]));
    const todos = (itens ?? salvos).map((item, i) => {
      const chave = item.chave ?? i;
      const salvo = salvoPorChave.get(chave);
      // Ação: o que vale é a guardada; do cartão vem só se ficou marcada.
      if (ehAcao(salvo)) return { ...salvo, chave, marcado: item.marcado !== false };
      return ehAcao(item) ? null : { chave, ...item };
    }).filter(Boolean);
    // Ação guardada que o cartão não mandou de volta fica no cartão, desmarcada.
    for (const salvo of salvos) {
      if (ehAcao(salvo) && !todos.some(i => i.chave === salvo.chave)) todos.push({ ...salvo, marcado: false });
    }
    todos.sort((a, b) => a.chave - b.chave);
    const marcados = todos.filter(i => !ehAcao(i) && i.marcado !== false
      && DATA_RE.test(String(i.data)) && Number(i.valor) > 0 && ['entrada', 'saida'].includes(i.tipo)
      && String(i.descricao ?? '').trim());
    const acoes = todos.filter(i => ehAcao(i) && i.marcado !== false);
    if (!marcados.length && !acoes.length) throw erroHttp(400, 'Nada marcado para gravar.', 'nada_marcado');

    const feitas = acoes.length ? await gravarAcoes(cliente, userId, acoes, { origem }) : [];
    const feitaPorChave = new Map(feitas.map(f => [f.chave, f]));
    const porMes = marcados.length ? await gravarLancamentos(cliente, userId, marcados, origem) : new Map();

    const final = todos.map(i => feitaPorChave.get(i.chave) ?? i);
    const { rows: [mensagem] } = await cliente.query(
      `update mensagens set proposta = proposta || $3::jsonb
        where id = $1 and user_id = $2 returning ${SAIDA}`,
      [mensagemId, userId, JSON.stringify({ estado: 'lancada', itens: final, lancados: marcados.length + acoes.length })]);
    return { lancados: marcados.length + acoes.length, meses: porMes.size, mensagem };
  });
}

/** Grava os lançamentos marcados, cada um no mês da própria data. Devolve Map(mesId → quantidade). */
async function gravarLancamentos(cliente, userId, marcados, origem) {
  const { rows: [usuario] } = await cliente.query('select tipo from usuarios where id = $1', [userId]);
  const contexto = usuario?.tipo === 'empresa' ? 'empresa' : 'pessoal';

  // Meses da conta por chave (o primeiro, se a versão antiga deixou nomes repetidos).
  const { rows: meses } = await cliente.query(
    'select id, nome from meses where user_id = $1 and contexto = $2 order by criado_em', [userId, contexto]);
  const porChave = new Map();
  for (const m of meses) {
    const chave = chaveDoNome(m.nome);
    if (chave != null && !porChave.has(chave)) porChave.set(chave, m.id);
  }
  for (const chave of new Set(marcados.map(i => chaveDoIso(i.data)))) {
    if (porChave.has(chave)) continue;
    const { rows: [novo] } = await cliente.query(
      'insert into meses (user_id, nome, contexto) values ($1, $2, $3) returning id',
      [userId, nomeContainer(chave), contexto]);
    porChave.set(chave, novo.id);
  }

  const hoje = hojeNoBrasil();
  const valores = [];
  const tuplas = marcados.map((i) => {
    const status = i.data > hoje ? 'pendente' : (i.status === 'pendente' ? 'pendente' : 'pago');
    const valor = Math.round(Number(i.valor) * 100) / 100;
    valores.push(userId, porChave.get(chaveDoIso(i.data)), String(i.descricao).trim().slice(0, 200),
      valor, valor, i.tipo, i.categoria || null, i.data, status);
    const n = valores.length;
    return `($${n - 8}, $${n - 7}, $${n - 6}, $${n - 5}, $${n - 4}, $${n - 3}, $${n - 2}, $${n - 1}, $${n})`;
  });
  await cliente.query(
    `insert into transacoes (user_id, mes_id, descricao, valor, valor_restante, tipo, categoria, data, status)
     values ${tuplas.join(', ')}`, valores);

  const porMes = new Map();
  for (const i of marcados) {
    const mesId = porChave.get(chaveDoIso(i.data));
    porMes.set(mesId, (porMes.get(mesId) || 0) + 1);
  }
  const descricao = origem === 'telegram' ? 'Lançado pelo assistente (Telegram)' : 'Lançado pelo assistente';
  for (const [mesId, n] of porMes) {
    await cliente.query(
      `insert into logs (mes_id, user_id, acao, descricao, extra) values ($1, $2, 'adicionou', $3, $4)`,
      [mesId, userId, descricao, n === 1 ? '1 lançamento' : `${n} lançamentos`]);
  }
  return porMes;
}

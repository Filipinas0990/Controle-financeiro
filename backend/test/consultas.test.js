import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumoPeriodo, buscarLancamentos, contasPendentes, limitesDoMes, saldoEProjecao } from '../src/assistente/consultas.js';

/* Consultas de leitura do consultor. Rode com: cd api && node --test "test/*.test.js" */

const rotulos = (id) => ({ alimentacao: 'Alimentação', transporte: 'Transporte', moradia: 'Moradia', salario: 'Salário', freelance: 'Freelance' }[id] ?? 'Sem categoria');

/** Pool falso: `responder(sql, params)` devolve as linhas; guarda tudo o que foi pedido. */
function poolFalso(responder) {
  const pedidos = [];
  return {
    pedidos,
    query: async (sql, p = []) => {
      const s = sql.replace(/\s+/g, ' ').trim();
      pedidos.push([s, p]);
      return { rows: responder(s, p) ?? [] };
    },
  };
}

const ATUAL = [
  { tipo: 'entrada', status: 'pago', categoria: 'salario', n: 1, total: 3000 },
  { tipo: 'saida', status: 'pago', categoria: 'alimentacao', n: 3, total: 600 },
  { tipo: 'saida', status: 'pago', categoria: 'transporte', n: 2, total: 150 },
  { tipo: 'saida', status: 'pendente', categoria: 'moradia', n: 1, total: 1500 },
  { tipo: 'entrada', status: 'pendente', categoria: 'freelance', n: 1, total: 500 },
];

test('resumo do período: os mesmos números da tela e comparação com o período anterior', async () => {
  const pool = poolFalso((s, p) => (s.includes('group by tipo, status, categoria')
    ? (p[1] === '2026-12-01' ? ATUAL : [{ tipo: 'saida', status: 'pago', categoria: 'alimentacao', n: 2, total: 400 }])
    : []));
  const r = await resumoPeriodo(pool, 'u', { de: '2026-12-01', ate: '2026-12-31' }, rotulos);
  assert.equal(r.entradas, 3000);
  assert.equal(r.saidas, 750);
  assert.equal(r.saldo, 2250);
  assert.equal(r.a_pagar, 1500);
  assert.equal(r.a_receber, 500);
  assert.equal(r.previsto, 1250);
  assert.deepEqual(r.saidas_por_categoria[0], { categoria: 'Alimentação', total: 600, qtd: 3 });
  assert.equal(r.periodo_anterior.saidas, 400);
  assert.equal(r.periodo_anterior.de, '2026-11-01');
  assert.equal(r.periodo_anterior.ate, '2026-11-30');
});

test('toda consulta usa a conta de quem pergunta, mesmo se a IA mandar outro user_id', async () => {
  const pool = poolFalso(() => []);
  const args = { de: '2026-12-01', ate: '2026-12-31', user_id: 'outro', mes: '2026-12' };
  await resumoPeriodo(pool, 'u', args, rotulos);
  await buscarLancamentos(pool, 'u', args, rotulos);
  await contasPendentes(pool, 'u', args, rotulos);
  await limitesDoMes(pool, 'u', args, rotulos);
  await saldoEProjecao(pool, 'u', args, rotulos);
  assert.ok(pool.pedidos.length >= 5);
  for (const [sql, p] of pool.pedidos) {
    assert.equal(p[0], 'u', sql);
    assert.match(sql, /user_id = \$1/);
    assert.ok(!p.includes('outro'));
  }
});

test('datas inválidas ou intervalo grande demais voltam como erro curto para a IA', async () => {
  const pool = poolFalso(() => []);
  assert.ok((await resumoPeriodo(pool, 'u', { de: '2026-13-01', ate: '2026-12-31' }, rotulos)).erro);
  assert.ok((await resumoPeriodo(pool, 'u', { de: '2023-01-01', ate: '2026-12-31' }, rotulos)).erro);
  assert.ok((await buscarLancamentos(pool, 'u', { de: 'ontem', ate: '2026-12-31' }, rotulos)).erro);
  assert.equal(pool.pedidos.length, 0);
});

test('busca por texto trata % como texto e limita a 30 itens', async () => {
  const pool = poolFalso((s) => (s.includes('count(*)') ? [{ quantidade: 2, soma_saidas: 70, soma_entradas: 0 }] : [
    { data: '2026-12-10', descricao: 'Desconto 50%', valor_restante: 50, tipo: 'saida', categoria: 'alimentacao', status: 'pago' },
  ]));
  const r = await buscarLancamentos(pool, 'u', { de: '2026-12-01', ate: '2026-12-31', texto: '50%', limite: 500 }, rotulos);
  const [sqlLista, params] = pool.pedidos.find(([s]) => s.includes('order by'));
  assert.ok(params.includes('%50\\%%'), JSON.stringify(params));
  assert.match(sqlLista, /ilike \$\d+ escape/);
  assert.ok(params.includes(30));
  assert.equal(r.quantidade, 2);
  assert.equal(r.soma_saidas, 70);
  assert.equal(r.soma_entradas, 0);
  assert.deepEqual(r.itens[0], { data: '2026-12-10', descricao: 'Desconto 50%', valor: 50, tipo: 'saida', categoria: 'Alimentação', status: 'pago' });
});

test('limites do mês: gasto, previsto e % usado', async () => {
  const pool = poolFalso((s) => {
    if (s.includes('from limites')) return [{ categoria: 'alimentacao', valor: 800 }];
    if (s.includes('from transacoes')) return [{ categoria: 'alimentacao', status: 'pago', total: 600 }, { categoria: 'alimentacao', status: 'pendente', total: 100 }];
    return [];
  });
  const r = await limitesDoMes(pool, 'u', { mes: '2026-12' }, rotulos);
  assert.deepEqual(r.categorias[0], { categoria: 'Alimentação', limite: 800, gasto: 600, previsto: 100, usado_pct: 88, usado_pct_pago: 75 });
  assert.equal(r.mes, '2026-12');
});

test('contas pendentes: totais e vencidas', async () => {
  const pool = poolFalso(() => [
    { data: '2000-01-05', descricao: 'Luz', valor_restante: 120, tipo: 'saida', categoria: 'moradia' },
    { data: '2099-01-10', descricao: 'Aluguel', valor_restante: 1500, tipo: 'saida', categoria: 'moradia' },
    { data: '2099-01-12', descricao: 'Cliente', valor_restante: 800, tipo: 'entrada', categoria: 'freelance' },
  ]);
  const r = await contasPendentes(pool, 'u', { ate: '2099-02-28' }, rotulos);
  assert.equal(r.a_pagar, 1620);
  assert.equal(r.a_receber, 800);
  assert.equal(r.vencidas, 1);
  assert.equal(r.itens[0].vencida, true);
});

test('busca: gastos e entradas (estornos) somados separados', async () => {
  const pool = poolFalso((s) => (s.includes('count(*)') ? [{ quantidade: 3, soma_saidas: 120, soma_entradas: 20 }] : []));
  const r = await buscarLancamentos(pool, 'u', { de: '2026-12-01', ate: '2026-12-31', texto: 'ifood' }, rotulos);
  assert.equal(r.soma_saidas, 120);
  assert.equal(r.soma_entradas, 20);
  assert.match(pool.pedidos[0][0], /filter \(where tipo = 'saida'\)/);
});

test('busca: categoria, tipo ou status desconhecidos viram erro (não somem do filtro)', async () => {
  const pool = poolFalso(() => [{ quantidade: 0, soma_saidas: 0, soma_entradas: 0 }]);
  const ids = new Set(['alimentacao', 'transporte']);
  const base = { de: '2026-12-01', ate: '2026-12-31' };
  assert.match((await buscarLancamentos(pool, 'u', { ...base, categoria: 'Alimentação' }, rotulos, ids)).erro, /alimentacao/);
  assert.ok((await buscarLancamentos(pool, 'u', { ...base, tipo: 'despesa' }, rotulos, ids)).erro);
  assert.ok((await buscarLancamentos(pool, 'u', { ...base, status: 'quitado' }, rotulos, ids)).erro);
  assert.equal(pool.pedidos.length, 0);
  const ok = await buscarLancamentos(pool, 'u', { ...base, categoria: 'alimentacao' }, rotulos, ids);
  assert.ok(!ok.erro);
  assert.ok(pool.pedidos.some(([, p]) => p.includes('alimentacao')));
});

test('mês anterior de março é fevereiro inteiro', async () => {
  const pool = poolFalso(() => []);
  const r = await resumoPeriodo(pool, 'u', { de: '2027-03-01', ate: '2027-03-31' }, rotulos);
  assert.deepEqual([r.periodo_anterior.de, r.periodo_anterior.ate], ['2027-02-01', '2027-02-28']);
  const s = await resumoPeriodo(pool, 'u', { de: '2026-12-05', ate: '2026-12-11' }, rotulos);
  assert.deepEqual([s.periodo_anterior.de, s.periodo_anterior.ate], ['2026-11-28', '2026-12-04']);   // período solto: mesma duração
});

test('média dos meses divide pelos meses que têm dados', async () => {
  const pool = poolFalso((s, p) => (s.includes("to_char(date_trunc('month'") && p[3] === 'pago'
    ? [{ mes: '2026-11', tipo: 'saida', total: 900 }, { mes: '2026-11', tipo: 'entrada', total: 3000 }] : []));
  const r = await saldoEProjecao(pool, 'u');
  assert.equal(r.media_3_meses.meses_com_dados, 1);
  assert.equal(r.media_3_meses.saidas, 900);
  assert.equal(r.media_3_meses.entradas, 3000);
});

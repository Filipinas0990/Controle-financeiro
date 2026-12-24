import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { COOKIE_TESTE, sessoesFalsas } from './apoio.js';
import {
  montarDre, pontoDeEquilibrio, resultadoPorLoja, mesesNoVermelho, diagnosticarLojas, projetar, preverMeses,
  pagamentoDoMes, mesesTrabalhados, decimoTerceiro, lerNumero, lerData, normalizarVenda, lerCsv,
} from '../src/compartilhado/empresa.js';

/* Contas da empresa (DRE, lojas, previsão, equipe), leitura de vendas de
   qualquer PDV e as portas das rotas. */

const C = 2026 * 12 + 11;   // dezembro de 2026
const l = (tipo, categoria, valor, loja_id = null, chave = C) => ({ tipo, categoria, valor, loja_id, chave });

test('DRE: cada categoria cai na linha certa sem classificar; aporte fica fora do resultado', () => {
  const d = montarDre([
    l('entrada', 'vendas', 1000), l('entrada', 'aportes', 5000), l('saida', 'impostos', 60), l('saida', 'fornecedores', 340),
    l('saida', 'folha', 200), l('saida', 'c-frete', 50), l('saida', null, 10), l('saida', 'taxas', 40),
  ]);
  assert.deepEqual([d.receita, d.receitaLiquida, d.lucroBruto, d.operacionais, d.resultadoOperacional, d.resultado, d.aportes],
    [1000, 940, 600, 260, 340, 300, 5000]);
  assert.equal(d.margem, 30);
});

test('ponto de equilíbrio: fixos ÷ margem; sem venda ou com margem negativa não existe', () => {
  const eq = pontoDeEquilibrio(montarDre([l('entrada', 'vendas', 1000), l('saida', 'fornecedores', 500), l('saida', 'folha', 600)]));
  assert.deepEqual([eq.indice, eq.ponto, eq.falta], [0.5, 1200, 200]);
  assert.equal(pontoDeEquilibrio(montarDre([l('saida', 'folha', 600)])).ponto, null);
  assert.equal(pontoDeEquilibrio(montarDre([l('entrada', 'vendas', 100), l('saida', 'fornecedores', 150)])).ponto, null);
});

test('lojas: rateio pelo faturamento ou igual, e nada se perde na divisão', () => {
  const lojas = [{ id: 'a', nome: 'A', ativa: true }, { id: 'b', nome: 'B', ativa: true }, { id: 'x', nome: 'X', ativa: false }];
  const lancs = [l('entrada', 'vendas', 750, 'a'), l('entrada', 'vendas', 250, 'b'), l('saida', 'folha', 100, 'a'), l('saida', 'estrutura', 400), l('entrada', 'vendas', 30)];
  const r = resultadoPorLoja(lancs, lojas, { rateio: 'faturamento' });
  assert.deepEqual(r.lojas.map(x => [x.rateado, x.dre.resultado]), [[300, 350], [100, 150], [0, 0]]);
  assert.equal(r.semLoja, 30);
  assert.deepEqual(resultadoPorLoja(lancs, lojas, { rateio: 'igual' }).lojas.map(x => x.rateado), [200, 200, 0]);
  // Mês sem venda nenhuma: divide por igual em vez de sumir com a despesa.
  assert.deepEqual(resultadoPorLoja([l('saida', 'estrutura', 100)], lojas).lojas.map(x => x.rateado), [50, 50, 0]);
});

test('diagnóstico: meses seguidos no vermelho, despesa acima das outras e sugestão', () => {
  const lojas = [{ id: 'a', nome: 'A', ativa: true }, { id: 'b', nome: 'B', ativa: true }];
  const lancs = [0, 1, 2, 3].flatMap(i => [
    l('entrada', 'vendas', 1000, 'a', C - i), l('saida', 'folha', 200, 'a', C - i),
    l('entrada', 'vendas', 1000, 'b', C - i), l('saida', 'folha', i === 3 ? 100 : 1200, 'b', C - i),
  ]);
  const { lojas: r } = resultadoPorLoja(lancs, lojas);
  assert.equal(mesesNoVermelho(r[1].porMes, C), 3);
  const [d, ...resto] = diagnosticarLojas(r, C);
  assert.equal(resto.length, 0);
  assert.deepEqual([d.loja.nome, d.meses, d.resultado, d.pesam[0].categoria, d.pesam[0].pct, d.pesam[0].pctOutras], ['B', 3, -200, 'folha', 120, 20]);
  assert.match(d.sugestoes[0], /escala/);
});

test('previsão: precisa de 2 meses, segue a tendência sem exagero e diz de onde vem a queda', () => {
  assert.equal(preverMeses([l('entrada', 'vendas', 10, null, C - 1)], C), null);
  assert.deepEqual(projetar([100, 100, 100]), [100, 100, 100, 100, 100, 100]);
  assert.ok(projetar([1, 1, 1, 1, 1, 1000]).at(-1) < 334 * 1.5);

  const caindo = [6, 5, 4, 3, 2, 1].flatMap(i => [l('entrada', 'vendas', 1000 + i * 100, null, C - i), l('saida', 'folha', 1000, null, C - i)]);
  const p = preverMeses(caindo, C);
  assert.equal(p.linhas.length, 6);
  assert.equal(p.linhas[0].chave, C + 1);
  assert.equal(p.tendencia, 'queda');
  assert.equal(p.efeitos[0].tipo, 'entrada');
  assert.ok(p.ajuste > 0 && p.disponivel === 0);

  const subindo = preverMeses([3, 2, 1].flatMap(i => [l('entrada', 'vendas', 3000 - i * 200, null, C - i), l('saida', 'folha', 500, null, C - i)]), C);
  assert.equal(subindo.tendencia, 'crescimento');
  assert.ok(Math.abs(subindo.disponivel - (subindo.total - 500)) < 0.01);
  // Despesa já lançada para um mês futuro é o piso.
  const comFutura = preverMeses([...caindo, l('saida', 'marketing', 700, null, C + 2)], C);
  assert.ok(Math.abs(comFutura.linhas[1].despesas - 1700) < 0.01);
});

test('equipe: comissão própria ou da loja, bônus só com a meta batida', () => {
  const resumo = [
    { mes: '2026-12', loja_id: 'a', vendedor_id: 'v', total: 1000 }, { mes: '2026-12', loja_id: 'a', vendedor_id: 'w', total: 500 },
    { mes: '2026-12', loja_id: 'b', vendedor_id: 'v', total: 100 }, { mes: '2026-11', loja_id: 'a', vendedor_id: 'v', total: 9999 },
  ];
  const v = pagamentoDoMes({ id: 'v', salario: 1500, comissao_pct: 5, comissao_de: 'proprias', meta: 1100, bonus: 200 }, resumo, '2026-12');
  assert.deepEqual([v.vendido, v.comissao, v.bonus, v.total], [1100, 55, 200, 1755]);
  const g = pagamentoDoMes({ id: 'g', loja_id: 'a', salario: 3000, comissao_pct: 1, comissao_de: 'loja', meta: 2000, bonus: 200 }, resumo, '2026-12');
  assert.deepEqual([g.vendido, g.comissao, g.bonus], [1500, 15, 0]);
});

test('13º: conta o mês com 15 dias ou mais e soma a média das comissões', () => {
  assert.equal(mesesTrabalhados('2026-03-17', 2026), 10);   // 17 a 31: 15 dias
  assert.equal(mesesTrabalhados('2026-03-18', 2026), 9);
  assert.equal(mesesTrabalhados('2025-05-01', 2026), 12);
  assert.equal(mesesTrabalhados('2027-01-01', 2026), 0);
  const p = { id: 'v', salario: 1200, comissao_pct: 10, comissao_de: 'proprias', admissao: '2026-07-01' };
  const d = decimoTerceiro(p, [{ mes: '2026-08', vendedor_id: 'v', total: 6000 }], 2026, 12);
  assert.deepEqual(d, { meses: 6, media: 100, valor: 650 });
});

test('PDV: números e datas em qualquer formato', () => {
  assert.deepEqual([1234.5, '1234.50', '1.234,50', 'R$ 1.234,50', '1,234.50', '89,9', '1.234'].map(lerNumero), [1234.5, 1234.5, 1234.5, 1234.5, 1234.5, 89.9, 1234]);
  assert.ok(Number.isNaN(lerNumero('abc')) && Number.isNaN(lerNumero('')));
  assert.equal(lerData('24/12/2026 18:30'), '2026-12-24');
  assert.equal(lerData('2026-12-24 23:59:00'), '2026-12-24');
  assert.equal(lerData('2026-12-25T01:00:00Z'), '2026-12-24');   // 22h do dia 24 no Brasil
  assert.equal(lerData('31/02/2026'), null);
  assert.equal(lerData('ontem'), null);
});

test('PDV: acha os campos pelos nomes que cada sistema usa', () => {
  const { venda } = normalizarVenda({ id: 7, 'Número da venda': '991', createdAt: '2026-12-24', 'Valor Total': '1.099,90', Filial: 'Centro', customer: { name: 'Ana', cpf: '111.222.333-44' }, status: 'Cancelada', forma_pagamento: 'Cartão de Crédito' });
  assert.deepEqual([venda.data, venda.valor, venda.loja, venda.cliente, venda.documento, venda.situacao, venda.pagamento],
    ['2026-12-24', 1099.9, 'Centro', 'Ana', '11122233344', 'cancelada', 'credito']);
  assert.ok(normalizarVenda({ data: '2026-12-24' }).erro && normalizarVenda(null).erro && normalizarVenda({ valor: 10 }).erro);
  assert.deepEqual(lerCsv('\uFEFFData;Total;Obs\r\n24/12/2026;"1.000,50";"a ""b""; c"\r\n'), [{ Data: '24/12/2026', Total: '1.000,50', Obs: 'a "b"; c' }]);
});

async function montar(tipo) {
  const sql = [];
  const query = async (texto, valores = []) => {
    sql.push(texto);
    if (texto.startsWith('select tipo from usuarios')) return { rows: [{ tipo }] };
    if (texto.startsWith('select origem from transacoes')) return { rows: [{ origem: 'vendas' }] };
    return { rows: [], rowCount: 0 };
  };
  const config = { duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0 };
  const app = await construirApp({ config, sessoes: sessoesFalsas(), pool: { query, connect: async () => ({ query, release() {} }) }, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  return { app, sql, cookies: { [COOKIE_SESSAO]: COOKIE_TESTE } };
}

test('rotas da empresa: pedem sessão e recusam conta pessoal; PDV pede o token', async () => {
  const { app, sql, cookies } = await montar('pessoal');
  for (const url of ['/empresa', '/clientes', '/vendas?de=2026-12-01&ate=2026-12-31']) {
    assert.equal((await app.inject({ url: `/api/v1${url}` })).statusCode, 401, url);
    const r = await app.inject({ url: `/api/v1${url}`, cookies });
    assert.deepEqual([r.statusCode, r.json().codigo], [403, 'so_empresa'], url);
  }
  for (const authorization of [undefined, 'Bearer x', `Bearer kpdv_${'a'.repeat(64)}`]) {
    const r = await app.inject({ method: 'POST', url: '/api/v1/pdv/vendas', cookies, headers: authorization ? { authorization } : {}, payload: { valor: 1 } });
    assert.deepEqual([r.statusCode, r.json().codigo], [401, 'token_invalido']);
  }
  assert.ok(!sql.some(t => /^insert/.test(t)));
  await app.close();
});

test('transações: o total do dia das vendas não se edita, apaga nem abate à mão', async () => {
  const { app, sql, cookies } = await montar('empresa');
  const url = '/api/v1/transacoes/00000000-0000-4000-8000-000000000001';
  for (const p of [{ method: 'PATCH', url, payload: { valor: 1 } }, { method: 'DELETE', url }, { method: 'POST', url: `${url}/abatimentos`, payload: { valor: 1 } }]) {
    assert.equal((await app.inject({ ...p, cookies })).json().codigo, 'lancamento_das_vendas', p.method);
  }
  assert.ok(!sql.some(t => /^(update|delete)/.test(t)));
  await app.close();
});

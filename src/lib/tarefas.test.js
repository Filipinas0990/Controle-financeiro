import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estado } from './estado.js';
import { iniciarDemo, backend } from './armazenamento.js';
import {
  ordemEntre, precisaRenumerar, colunasDe, cartoesDe, garantirQuadroInicial, criarCartao, moverCartao, moverColuna, apagarQuadro,
} from './tarefas.js';

/* Lógica das tarefas no modo demonstração. Rode com: node --test "src/lib/*.test.js" */

function limpo() {
  iniciarDemo();
  estado.quadros = [];
  estado.colunas = [];
  estado.cartoes = [];
}

test('ordemEntre: pontas e meio', () => {
  assert.equal(ordemEntre(null, null), 1);
  assert.equal(ordemEntre(null, 3), 2);
  assert.equal(ordemEntre(3, null), 4);
  assert.equal(ordemEntre(1, 2), 1.5);
});

test('precisaRenumerar quando as ordens ficam coladas', () => {
  assert.equal(precisaRenumerar([1, 2, 3]), false);
  assert.equal(precisaRenumerar([1, 1 + 1e-9, 2]), true);
});

test('primeira visita: duas chamadas juntas criam um quadro só, com as 3 colunas', async () => {
  limpo();
  await Promise.all([garantirQuadroInicial(), garantirQuadroInicial()]);
  assert.equal(estado.quadros.length, 1);
  assert.deepEqual(colunasDe(estado.quadros[0].id).map(c => c.nome), ['A fazer', 'Fazendo', 'Feito']);
});

test('mover cartão para outra coluna, entre os vizinhos', async () => {
  limpo();
  await garantirQuadroInicial();
  const [col1, col2] = colunasDe(estado.quadros[0].id);
  await criarCartao(col1.id, 'A');
  await criarCartao(col1.id, 'B');
  await criarCartao(col2.id, 'X');
  await criarCartao(col2.id, 'Y');
  const a = cartoesDe(col1.id)[0];
  await moverCartao(a.id, col2.id, 1);                 // entre X e Y
  assert.deepEqual(cartoesDe(col2.id).map(c => c.titulo), ['X', 'A', 'Y']);
  assert.deepEqual(cartoesDe(col1.id).map(c => c.titulo), ['B']);
  const guardado = (await backend().listarTudo('cartoes')).find(c => c.id === a.id);
  assert.equal(guardado.coluna_id, col2.id);           // gravado, não só na tela
});

test('se gravar o arrasto falhar, a tela volta como estava', async () => {
  limpo();
  await garantirQuadroInicial();
  const [col1, col2] = colunasDe(estado.quadros[0].id);
  await criarCartao(col1.id, 'A');
  const a = cartoesDe(col1.id)[0];
  const b = backend();
  const original = b.atualizar;
  b.atualizar = async () => { throw new Error('servidor fora'); };
  try {
    await assert.rejects(moverCartao(a.id, col2.id, 0));
  } finally {
    b.atualizar = original;
  }
  assert.deepEqual(cartoesDe(col1.id).map(c => c.titulo), ['A']);
  assert.equal(cartoesDe(col2.id).length, 0);
});

test('dois cartões criados juntos não ficam com a mesma ordem', async () => {
  limpo();
  await garantirQuadroInicial();
  const [col] = colunasDe(estado.quadros[0].id);
  await Promise.all([criarCartao(col.id, 'A'), criarCartao(col.id, 'B')]);
  const ordens = cartoesDe(col.id).map(c => c.ordem);
  assert.equal(new Set(ordens).size, 2);
});

// Deixa as ordens (e datas) de uma tabela como pedido, na tela e no banco da demonstração.
function forcar(tabela, valores) {
  for (const [id, campos] of valores) {
    estado[tabela] = estado[tabela].map(x => (x.id === id ? { ...x, ...campos } : x));
    Object.assign(backend().banco[tabela].find(x => x.id === id), campos);
  }
}

test('arrastar para entre dois vizinhos com a mesma ordem renumera antes e cai no meio', async () => {
  limpo();
  await garantirQuadroInicial();
  const [col1, col2] = colunasDe(estado.quadros[0].id);
  for (const t of ['A']) await criarCartao(col1.id, t);
  for (const t of ['B', 'C']) await criarCartao(col2.id, t);
  const [a] = cartoesDe(col1.id);
  const [b, c] = cartoesDe(col2.id);
  forcar('cartoes', [[a.id, { criado_em: '2026-01-01T00:00:00.000Z' }],
                     [b.id, { ordem: 5, criado_em: '2026-01-02T00:00:00.000Z' }],
                     [c.id, { ordem: 5, criado_em: '2026-01-03T00:00:00.000Z' }]]);
  await moverCartao(a.id, col2.id, 1);                 // entre B e C
  assert.deepEqual(cartoesDe(col2.id).map(x => x.titulo), ['B', 'A', 'C']);
  const banco = (await backend().listarTudo('cartoes')).filter(x => x.coluna_id === col2.id).sort((x, y) => x.ordem - y.ordem);
  assert.deepEqual(banco.map(x => x.titulo), ['B', 'A', 'C']);   // gravado igual
});

test('mover coluna para entre duas com ordens coladas renumera antes', async () => {
  limpo();
  await garantirQuadroInicial();
  const [afazer, fazendo, feito] = colunasDe(estado.quadros[0].id);
  forcar('colunas', [[afazer.id, { criado_em: '2026-01-01T00:00:00.000Z' }],
                     [fazendo.id, { ordem: 2, criado_em: '2026-01-02T00:00:00.000Z' }],
                     [feito.id, { ordem: 2, criado_em: '2026-01-03T00:00:00.000Z' }]]);
  await moverColuna(afazer.id, 1);                     // entre Fazendo e Feito
  assert.deepEqual(colunasDe(estado.quadros[0].id).map(x => x.nome), ['Fazendo', 'A fazer', 'Feito']);
});

test('apagar o quadro leva as colunas e os cartões junto, na tela e no banco', async () => {
  limpo();
  await garantirQuadroInicial();
  const q = estado.quadros[0];
  const [col] = colunasDe(q.id);
  await criarCartao(col.id, 'A');
  await apagarQuadro(q.id);
  assert.equal(estado.colunas.length + estado.cartoes.length, 0);
  assert.equal(backend().banco.colunas.length + backend().banco.cartoes.length, 0);
});

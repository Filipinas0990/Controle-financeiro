import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estado } from './estado.js';
import { iniciarDemo, backend } from './armazenamento.js';
import {
  ordemEntre, precisaRenumerar, colunasDe, cartoesDe, garantirQuadroInicial, criarCartao, moverCartao,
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

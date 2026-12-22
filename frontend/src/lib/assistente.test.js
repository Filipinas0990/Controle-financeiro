import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textoUso } from './assistente.js';

/* Rode com: node --test "src/lib/*.test.js" */

test('textoUso: gasto do mês contra o limite', () => {
  assert.equal(textoUso(0.42, 3), 'US$ 0,42 de US$ 3,00 este mês');
  assert.equal(textoUso(0.004, 3), 'US$ 0,00 de US$ 3,00 este mês');
  assert.equal(textoUso(1.5, 0), 'US$ 1,50 este mês');
});

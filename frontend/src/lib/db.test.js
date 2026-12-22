import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estado } from './estado.js';
import { iniciarDemo } from './armazenamento.js';
import { db } from './db.js';

/* Rode com: node --test "src/lib/*.test.js" */

test('apagar a categoria filtrada em Transações leva o filtro junto com os lançamentos', async () => {
  iniciarDemo();
  const pet = await db.criarCategoria({ tipo: 'saida', rotulo: 'Pet', cor: '#7a5ce6', icone: 'pata', palavras: [] });
  estado.filtros = { ...estado.filtros, categoria: pet.codigo };
  await db.apagarCategoria('saida', pet.codigo, 'outros');
  assert.equal(estado.filtros.categoria, 'outros');

  const gato = await db.criarCategoria({ tipo: 'saida', rotulo: 'Gato', cor: '#7a5ce6', icone: 'pata', palavras: [] });
  estado.filtros = { ...estado.filtros, categoria: gato.codigo };
  await db.apagarCategoria('saida', gato.codigo, '');
  assert.equal(estado.filtros.categoria, '__sem');
});

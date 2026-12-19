import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backend, iniciarDemo } from './armazenamento.js';

/* Categorias no modo demonstração (a "memoria" imita o servidor).
   Rode com: node --test "src/lib/*.test.js" */

test('apagar na demonstração move os lançamentos e tira o limite', async () => {
  iniciarDemo();
  const b = backend();
  const pet = await b.criarCategoria({ tipo: 'saida', rotulo: 'Pet', cor: '#7a5ce6', icone: 'pata', palavras: [] });
  assert.equal(pet.codigo, 'c-pet');
  await b.inserir('transacoes', [
    { mes_id: 'm', descricao: 'Ração', valor: 50, tipo: 'saida', categoria: 'c-pet', data: '2026-12-01' },
    { mes_id: 'm', descricao: 'Vet', valor: 90, tipo: 'saida', categoria: 'c-pet', data: '2026-11-03' },
  ]);
  await b.definirLimite('c-pet', '2026-12', 200, false);
  assert.deepEqual(await b.apagarCategoria('saida', 'c-pet', 'outros'), { movidos: 2 });
  assert.ok((await b.listarTudo('transacoes')).every(t => t.categoria !== 'c-pet'));
  assert.ok(!(await b.listarTudo('limites')).some(l => l.categoria === 'c-pet'));
  assert.ok(!(await b.listarTudo('categorias')).some(c => c.codigo === 'c-pet'));
});

test('ajuste de pronta na demonstração: esconder e voltar', async () => {
  iniciarDemo();
  const b = backend();
  await b.salvarCategoria('saida', 'educacao', { escondida: true });
  assert.equal((await b.listarTudo('categorias')).find(c => c.codigo === 'educacao').escondida, true);
  await b.salvarCategoria('saida', 'educacao', { escondida: false });
  assert.equal((await b.listarTudo('categorias')).find(c => c.codigo === 'educacao').escondida, false);
  await assert.rejects(b.salvarCategoria('saida', 'outros', { escondida: true }));
});

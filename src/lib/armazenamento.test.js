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

test('apagar não deixa órfão lançamento do outro tipo com o mesmo código', async () => {
  iniciarDemo();
  const b = backend();
  await b.criarCategoria({ tipo: 'saida', rotulo: 'Pet', cor: '#7a5ce6', icone: 'pata', palavras: [] });
  await b.inserir('transacoes', [
    { mes_id: 'm', descricao: 'Ração', valor: 50, tipo: 'saida', categoria: 'c-pet', data: '2026-12-01' },
    { mes_id: 'm', descricao: 'Reembolso petshop', valor: 20, tipo: 'entrada', categoria: 'c-pet', data: '2026-12-02' },
  ]);
  assert.deepEqual(await b.apagarCategoria('saida', 'c-pet', 'outros'), { movidos: 2 });
  const lista = await b.listarTudo('transacoes');
  assert.equal(lista.find(t => t.descricao === 'Ração').categoria, 'outros');
  assert.equal(lista.find(t => t.descricao === 'Reembolso petshop').categoria, null);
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

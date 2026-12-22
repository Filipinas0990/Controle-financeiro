import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITENS_MENU, AREAS, areasOcultas, areaVisivel, itensVisiveis, precisaEscolherAreas } from './areas.js';

/* Áreas do menu. Rode com: node --test "src/lib/*.test.js" */

const conta = areas_ocultas => ({ demo: false, usuario: { id: 'u', areas_ocultas } });

test('áreas: o menu tira só as desligadas; Visão geral fica sempre', () => {
  const ids = itensVisiveis(['treinos', 'projecoes']).map(i => i.id);
  assert.ok(!ids.includes('treinos') && !ids.includes('projecoes'));
  assert.equal(ids[0], 'visao-geral');
  assert.equal(ids.length, ITENS_MENU.length - 2);
  assert.equal(areaVisivel('visao-geral', Object.keys(AREAS)), true);
});

test('áreas: todo item desligável do menu existe na lista da API (e vice-versa)', () => {
  const doMenu = ITENS_MENU.map(i => i.id).filter(id => id !== 'visao-geral').sort();
  assert.deepEqual(doMenu, Object.keys(AREAS).sort());
});

test('áreas: primeiro acesso só quando a conta nunca escolheu; demonstração mostra tudo', () => {
  assert.equal(precisaEscolherAreas(conta(null)), true);
  assert.equal(precisaEscolherAreas(conta([])), false);
  assert.equal(precisaEscolherAreas({ demo: true, usuario: { id: 'demo' } }), false);
  assert.deepEqual(areasOcultas({ demo: true, usuario: { areas_ocultas: ['treinos'] } }), []);
  assert.deepEqual(areasOcultas(conta(null)), []);
  assert.deepEqual(areasOcultas(conta(['estudos'])), ['estudos']);
});

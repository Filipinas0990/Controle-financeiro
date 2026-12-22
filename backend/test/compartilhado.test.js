import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nomeContainer, chaveDoNome, chaveDoIso } from '../src/compartilhado/meses.js';
import { CATEGORIAS } from '../src/compartilhado/categorias-prontas.js';
import { categoriasParaIa } from '../src/categorias-conta.js';

/* Rode com: cd api && node --test "test/*.test.js" */

test('nomes de mês iguais aos do app', () => {
  assert.equal(nomeContainer(2026 * 12 + 11), 'Dezembro 2026');
  assert.equal(nomeContainer(2027 * 12 + 2), 'Março 2027');
  assert.equal(chaveDoNome('Dezembro 2026'), 2026 * 12 + 11);
  assert.equal(chaveDoNome('Dez/26'), 2026 * 12 + 11);
  assert.equal(chaveDoNome('março 2027'), 2027 * 12 + 2);
  assert.equal(chaveDoNome('sem data'), null);
  assert.equal(chaveDoIso('2026-12-19'), 2026 * 12 + 11);
});

test('prontas compartilhadas com a tela', () => {
  assert.deepEqual(CATEGORIAS.pessoal.saida.map(c => c.id),
    ['moradia', 'alimentacao', 'compras', 'saude', 'transporte', 'contas', 'lazer', 'educacao', 'outros']);
  assert.ok(CATEGORIAS.empresa.entrada.some(c => c.id === 'vendas'));
});

test('categoriasParaIa junta prontas, ajustes e criadas da conta', async () => {
  const linhas = [
    { tipo: 'saida', codigo: 'moradia', propria: false, rotulo: 'Casa', escondida: false, criado_em: '2026-12-01' },
    { tipo: 'saida', codigo: 'educacao', propria: false, rotulo: null, escondida: true, criado_em: '2026-12-01' },
    { tipo: 'saida', codigo: 'c-pet', propria: true, rotulo: 'Pet', escondida: false, criado_em: '2026-12-02' },
  ];
  const pool = {
    query: async (sql) => (sql.includes('from usuarios') ? { rows: [{ tipo: 'pessoal' }] } : { rows: linhas }),
  };
  const r = await categoriasParaIa(pool, 'u');
  assert.equal(r.contexto, 'pessoal');
  assert.deepEqual(r.saida.find(c => c.id === 'moradia'), { id: 'moradia', rotulo: 'Casa' });
  assert.ok(!r.saida.some(c => c.id === 'educacao'));
  assert.deepEqual(r.saida.slice(-2).map(c => c.id), ['c-pet', 'outros']);
  assert.ok(r.entrada.some(c => c.id === 'salario'));
});

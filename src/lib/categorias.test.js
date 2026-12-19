import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estado } from './estado.js';
import { categoriasDe, infoCategoria, sugerirCategoria, nomeRepetido, gerarCodigo, categoriaValida } from './categorias.js';

/* Junção das categorias prontas com as linhas do banco (estado.categorias).
   Rode com: node --test "src/lib/*.test.js" */

const ajuste = campos => ({ propria: false, rotulo: null, cor: null, icone: null, palavras: [], escondida: false, ...campos });

test('sem ajustes = prontas de hoje', () => {
  estado.categorias = [];
  assert.deepEqual(categoriasDe('pessoal', 'saida').map(c => c.id),
    ['moradia', 'alimentacao', 'compras', 'saude', 'transporte', 'contas', 'lazer', 'educacao', 'outros']);
});

test('ajuste renomeia e mantém o resto', () => {
  estado.categorias = [ajuste({ tipo: 'saida', codigo: 'moradia', rotulo: 'Casa' })];
  const c = categoriasDe('pessoal', 'saida')[0];
  assert.equal(c.rotulo, 'Casa');
  assert.equal(c.icone, 'casa');
  assert.equal(c.pronta, true);
});

test('escondida some da lista, mas o histórico acha', () => {
  estado.categorias = [ajuste({ tipo: 'saida', codigo: 'educacao', escondida: true })];
  assert.ok(!categoriasDe('pessoal', 'saida').some(c => c.id === 'educacao'));
  assert.ok(categoriasDe('pessoal', 'saida', { escondidas: true }).find(c => c.id === 'educacao').escondida);
  assert.equal(infoCategoria('educacao', 'pessoal', 'saida').rotulo, 'Educação');
});

test('criada entra antes de Outros e é sugerida pelo nome', () => {
  estado.categorias = [{ tipo: 'entrada', codigo: 'c-vendas', propria: true, rotulo: 'Vendas', cor: '#7a5ce6', icone: 'sacola', palavras: [], escondida: false, criado_em: '2026-12-19T10:00:00Z' }];
  const ids = categoriasDe('pessoal', 'entrada').map(c => c.id);
  assert.deepEqual(ids.slice(-2), ['c-vendas', 'outros']);
  assert.equal(categoriasDe('pessoal', 'entrada').at(-2).pronta, false);
  assert.equal(sugerirCategoria('vendas do bazar', 'pessoal', 'entrada'), 'c-vendas');
});

test('nome repetido ignora maiúsculas e acentos e conta escondidas', () => {
  estado.categorias = [];
  assert.equal(nomeRepetido('alimentacao', 'pessoal', 'saida'), true);
  assert.equal(nomeRepetido('Alimentação', 'pessoal', 'saida', 'alimentacao'), false);
  assert.equal(nomeRepetido('Pet', 'pessoal', 'saida'), false);
  estado.categorias = [ajuste({ tipo: 'saida', codigo: 'educacao', escondida: true })];
  assert.equal(nomeRepetido('educação', 'pessoal', 'saida'), true);
});

test('gerarCodigo espelha o da API', () => {
  assert.equal(gerarCodigo('Pet', new Set()), 'c-pet');
  assert.equal(gerarCodigo('Pet', new Set(['c-pet'])), 'c-pet-2');
  assert.equal(gerarCodigo('🐶', new Set()), 'c-categoria');
});

test('categoriaValida', () => {
  estado.categorias = [];
  assert.equal(categoriaValida('alimentacao', 'pessoal', 'saida'), 'alimentacao');
  assert.equal(categoriaValida('c-apagada', 'pessoal', 'saida'), '');
  assert.equal(categoriaValida('', 'pessoal', 'saida'), '');
  estado.categorias = [{ tipo: 'saida', codigo: 'educacao', propria: false, rotulo: null, cor: null, icone: null, palavras: [], escondida: true }];
  assert.equal(categoriaValida('educacao', 'pessoal', 'saida'), '');
});

test('palavras da pessoa vencem as das prontas na sugestão', () => {
  const criada = (codigo, rotulo, palavras = []) => ({ tipo: 'saida', codigo, propria: true, rotulo, cor: '#7a5ce6', icone: 'etiqueta', palavras, escondida: false, criado_em: '2026-12-19T10:00:00Z' });
  estado.categorias = [criada('c-mercado', 'Mercado'), criada('c-viagens', 'Viagens', ['viagem']),
                       ajuste({ tipo: 'saida', codigo: 'lazer', palavras: ['academia'] })];
  assert.equal(sugerirCategoria('Mercado Extra', 'pessoal', 'saida'), 'c-mercado');
  assert.equal(sugerirCategoria('Viagem Recife', 'pessoal', 'saida'), 'c-viagens');
  assert.equal(sugerirCategoria('Academia Smart', 'pessoal', 'saida'), 'lazer');
  assert.equal(sugerirCategoria('Farmácia', 'pessoal', 'saida'), 'saude');   // o resto continua igual
});

test('nome no plural também vale no singular', () => {
  estado.categorias = [{ tipo: 'entrada', codigo: 'c-vendas', propria: true, rotulo: 'Vendas', cor: '#7a5ce6', icone: 'sacola', palavras: [], escondida: false, criado_em: '2026-12-19T10:00:00Z' }];
  assert.equal(sugerirCategoria('Venda do sofá', 'pessoal', 'entrada'), 'c-vendas');
});

test('sem ajustes, a sugestão é a de sempre', () => {
  estado.categorias = [];
  assert.equal(sugerirCategoria('Supermercado Dia', 'pessoal', 'saida'), 'alimentacao');
  assert.equal(sugerirCategoria('Uber para o trabalho', 'pessoal', 'saida'), 'transporte');
});

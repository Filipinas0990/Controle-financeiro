import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarTreino, estimarMinutos } from './gerador-treino.js';
import { CATALOGO } from './exercicios.js';

/* Gerador de treino por regras. */

const porId = new Map(CATALOGO.map(e => [e.id, e]));
const base = { minutos: 45, foco: 'superior', equipamentos: ['halteres', 'polia', 'maquina'], sensacao: 'normal' };

test('gerador: mesmas respostas e semente dão o mesmo treino; trocar muda', () => {
  const a = gerarTreino(base, { semente: '2026-12-21' });
  const b = gerarTreino(base, { semente: '2026-12-21' });
  assert.deepEqual(a, b);
  const c = gerarTreino(base, { semente: '2026-12-21', troca: 1 });
  assert.notDeepEqual(a.itens.map(i => i.exercicio), c.itens.map(i => i.exercicio));
});

test('gerador: só o equipamento marcado, sem repetir exercício, cabe no tempo', () => {
  for (const minutos of [20, 30, 45, 60]) {
    const t = gerarTreino({ ...base, minutos }, { semente: 'x', nivel: 'avancado' });
    assert.ok(t.itens.length >= 2);
    assert.ok(t.itens.every(i => base.equipamentos.includes(porId.get(i.exercicio).equipamento)));
    assert.equal(new Set(t.itens.map(i => i.exercicio)).size, t.itens.length);
    assert.ok(t.estimado_min <= minutos || t.itens.length === 2, `${minutos}: ${t.estimado_min}`);
  }
});

test('gerador: iniciante só pega exercício de iniciante; sem equipamento vira peso do corpo', () => {
  const t = gerarTreino({ ...base, equipamentos: [] }, { semente: 'y' });
  assert.ok(t.itens.every(i => porId.get(i.exercicio).equipamento === 'peso-corporal'));
  assert.ok(t.itens.every(i => porId.get(i.exercicio).nivel === 'iniciante'));
  assert.ok(t.avisos.some(a => a.includes('Sem perfil')));
});

test('gerador: poupa as regiões do perfil e as dores do check-in (principal e auxiliares)', () => {
  const t = gerarTreino({ ...base, foco: 'corpo', minutos: 60, equipamentos: ['barra', 'halteres', 'maquina', 'polia'] },
    { semente: 'z', nivel: 'avancado', poupar: ['lombar'], dores: ['ombros'] });
  for (const i of t.itens) {
    const e = porId.get(i.exercicio);
    assert.ok(![e.grupo, ...e.auxiliares].some(g => g === 'lombar' || g === 'ombros'), e.id);
  }
  assert.ok(t.avisos[0].includes('lombar'));
});

test('gerador: cansado tira uma série e aumenta o descanso; objetivo muda as repetições', () => {
  const normal = gerarTreino(base, { semente: 'w', objetivo: 'forca' });
  const cansado = gerarTreino({ ...base, sensacao: 'cansado' }, { semente: 'w', objetivo: 'forca' });
  assert.equal(normal.itens[0].reps, '5-8');
  assert.equal(cansado.itens[0].series, normal.itens[0].series - 1);
  assert.equal(cansado.itens[0].descanso_s, normal.itens[0].descanso_s + 15);
});

test('estimativa: aquecimento + séries × (40 s + descanso)', () => {
  assert.equal(estimarMinutos([{ series: 3, descanso_s: 60 }, { series: 3, descanso_s: 60 }]), 15);
});

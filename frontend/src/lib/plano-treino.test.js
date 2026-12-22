import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoDoPlanejado, itensDoDia, semanasDoMes, treinoDeHoje, montarPrograma, semanasAteAProva } from './plano-treino.js';

/* Plano de treinos. 2026-12-21 é uma segunda-feira. */

const HOJE = '2026-12-21';
const sessao = (data, extra = {}) => ({ id: `s${data}`, tipo: 'forca', nome: 'A', data, duracao_min: 40, series: [], ...extra });

test('estado do planejado: feito pela ficha ou pelo tipo; pulado, descanso e prova', () => {
  const p = { id: 'p', data: HOJE, tipo: 'forca', nome: 'A', ficha_id: 'f', estado: 'planejado' };
  assert.equal(estadoDoPlanejado(p, []), 'planejado');
  assert.equal(estadoDoPlanejado(p, [sessao(HOJE, { ficha_id: 'outra' })]), 'planejado');
  assert.equal(estadoDoPlanejado(p, [sessao(HOJE, { ficha_id: 'f' })]), 'feito');
  assert.equal(estadoDoPlanejado({ ...p, ficha_id: null, tipo: 'corrida' }, [sessao(HOJE, { tipo: 'corrida' })]), 'feito');
  assert.equal(estadoDoPlanejado({ ...p, estado: 'pulado' }, []), 'pulado');
  assert.equal(estadoDoPlanejado({ ...p, tipo: 'descanso' }, [sessao(HOJE)]), 'descanso');
  assert.equal(estadoDoPlanejado({ ...p, prova: true }, []), 'prova');
});

test('itens do dia: o planejado leva a sessão que casa; sessão solta aparece como feita', () => {
  const planejados = [{ id: 'p', data: HOJE, tipo: 'corrida', nome: 'Leve' }];
  const sessoes = [sessao(HOJE, { id: 'c', tipo: 'corrida' }), sessao(HOJE, { id: 'f' })];
  const itens = itensDoDia(HOJE, planejados, sessoes);
  assert.deepEqual(itens.map(i => [i.chave, i.estado, i.sessao?.id]), [['p:p', 'feito', 'c'], ['s:f', 'feito', 'f']]);
});

test('semanas do mês: de segunda a domingo cobrindo o mês todo', () => {
  const semanas = semanasDoMes('2026-12-15');
  assert.equal(semanas[0][0], '2026-11-30');
  assert.equal(semanas.at(-1)[6], '2027-01-03');
  assert.equal(semanas.length, 5);
});

test('treino de hoje: calendário primeiro, depois a ficha do dia; descanso; tudo feito = livre', () => {
  const fichas = [{ id: 'f', nome: 'A', dias: [1] }];
  assert.deepEqual(treinoDeHoje([], [], fichas, HOJE), { tipo: 'ficha', ficha: fichas[0] });
  const plan = { id: 'p', data: HOJE, tipo: 'corrida', nome: 'Leve' };
  assert.deepEqual(treinoDeHoje([plan], [], fichas, HOJE), { tipo: 'planejado', planejado: plan });
  assert.equal(treinoDeHoje([plan], [sessao(HOJE, { tipo: 'corrida' })], fichas, HOJE), null);
  const descanso = { id: 'd', data: HOJE, tipo: 'descanso', nome: 'Descanso' };
  assert.deepEqual(treinoDeHoje([descanso], [], fichas, HOJE), { tipo: 'descanso', planejado: descanso });
});

test('programa de força sem fichas: divisão pelo número de dias, a partir do início', () => {
  const s = montarPrograma({ modalidade: 'forca', inicio: '2026-12-23', semanas: 2, dias: [1, 3, 5] });
  // Semana 1 começa na quarta 23 (a segunda 21 já passou do início).
  assert.deepEqual(s.map(x => [x.data, x.nome, x.foco]), [
    ['2026-12-23', 'Empurrar', 'empurrar'], ['2026-12-25', 'Puxar', 'puxar'],
    ['2026-12-28', 'Pernas', 'pernas'], ['2026-12-30', 'Empurrar', 'empurrar'], ['2027-01-01', 'Puxar', 'puxar'],
  ]);
  const quatro = montarPrograma({ modalidade: 'forca', inicio: HOJE, semanas: 1, dias: [1, 2, 4, 5] });
  assert.deepEqual(quatro.map(x => x.nome), ['Superior A', 'Inferior A', 'Superior B', 'Inferior B']);
});

test('programa de força com fichas: alterna as fichas pelos dias', () => {
  const fichas = [{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }];
  const s = montarPrograma({ modalidade: 'forca', inicio: HOJE, semanas: 2, dias: [1, 3, 5], fichas });
  assert.deepEqual(s.map(x => x.ficha_id), ['a', 'b', 'a', 'b', 'a', 'b']);
});

test('programa de corrida: leve, intervalado e longão; sobe por semana; prova no fim', () => {
  const s = montarPrograma({
    modalidade: 'corrida', inicio: HOJE, semanas: semanasAteAProva(HOJE, '2027-01-17'), dias: [2, 4, 7], nivel: 'iniciante',
    prova: { data: '2027-01-17', km: 10, nome: '' },
  });
  const primeira = s.filter(x => x.data <= '2026-12-27');
  assert.deepEqual(primeira.map(x => [x.nome, x.distancia_km ?? x.duracao_min]), [['Corrida leve', 3], ['Intervalado', 30], ['Longão', 5]]);
  const prova = s.at(-1);
  assert.deepEqual([prova.data, prova.nome, prova.distancia_km, prova.prova], ['2027-01-17', 'Prova de 10 km', 10, true]);
  assert.ok(!s.some(x => x.data > '2027-01-17'));
  // Última semana antes da prova é mais leve que a anterior.
  const longoes = s.filter(x => x.nome === 'Longão').map(x => x.distancia_km);
  assert.ok(longoes.at(-1) < longoes.at(-2), JSON.stringify(longoes));
});

test('programa misto: alterna força e corrida', () => {
  const s = montarPrograma({ modalidade: 'misto', inicio: HOJE, semanas: 1, dias: [1, 3, 5, 6] });
  assert.deepEqual(s.map(x => x.tipo), ['forca', 'corrida', 'forca', 'corrida']);
});

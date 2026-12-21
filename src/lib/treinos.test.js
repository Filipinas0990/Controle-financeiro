import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  diaDaSemana, totaisDoDia, sequenciaDeTreino, seriesPorGrupo, recordes, proximaFicha,
  historicoDoExercicio, resumoDaSemana, resumoDaSessao,
} from './treinos.js';

/* Contas de Treinos. Rode com: node --test "src/lib/*.test.js"
   Datas de referência: 2026-12-21 é uma segunda-feira. */

const HOJE = '2026-12-21';
const serie = (exercicio, carga, reps, extra = {}) => ({ exercicio, nome: exercicio, grupo: 'peito', carga, reps, feita: true, ...extra });
const forca = (data, series, extra = {}) => ({ id: data, tipo: 'forca', nome: 'A', data, duracao_min: 50, series, criado_em: data, ...extra });

test('diaDaSemana: segunda = 1, domingo = 7', () => {
  assert.equal(diaDaSemana('2026-12-21'), 1);
  assert.equal(diaDaSemana('2026-12-27'), 7);
});

test('totaisDoDia: soma minutos, só séries válidas e km', () => {
  const sessoes = [
    forca(HOJE, [serie('supino', 40, 10), serie('supino', 40, 0), serie('supino', 40, 8, { feita: false })]),
    { id: 'c', tipo: 'corrida', nome: 'C', data: HOJE, duracao_min: 25, distancia_km: 4.5, series: [] },
    forca('2026-12-20', [serie('supino', 40, 10)]),
  ];
  assert.deepEqual(totaisDoDia(sessoes, HOJE), { min: 75, series: 1, km: 4.5 });
});

test('sequência sem plano: só dias seguidos com treino (hoje ainda não quebra)', () => {
  const sessoes = ['2026-12-20', '2026-12-19', '2026-12-17'].map(d => forca(d, []));
  assert.deepEqual(sequenciaDeTreino(sessoes, [], HOJE), { dias: 2, planejada: false });
});

test('sequência com plano: descanso planejado conta, dia de treino perdido quebra', () => {
  const fichas = [{ id: 'f', dias: [1, 3, 5] }];   // seg, qua, sex
  // Treinou sex 18 e qua 16; sáb 19 e dom 20 são descanso; ter 15 descanso; seg 14 era treino e não houve.
  const sessoes = ['2026-12-18', '2026-12-16'].map(d => forca(d, []));
  // hoje (seg 21, sem treino ainda) não conta nem quebra; dom 20, sáb 19 (descanso), sex 18 (treino),
  // qui 17 (descanso), qua 16 (treino) = 5; antes do primeiro treino (16) não conta.
  assert.deepEqual(sequenciaDeTreino(sessoes, fichas, HOJE), { dias: 5, planejada: true });
  // Sem treino na sexta (dia planejado): quebra ali.
  assert.equal(sequenciaDeTreino([forca('2026-12-16', [])], fichas, HOJE).dias, 2);
});

test('sequência: sem nenhum treino é zero, mesmo com dias de descanso', () => {
  assert.equal(sequenciaDeTreino([], [{ id: 'f', dias: [1] }], HOJE).dias, 0);
});

test('séries por grupo: últimos 7 dias, grupo da série ou do catálogo', () => {
  const sessoes = [
    forca(HOJE, [serie('supino', 40, 10), serie('agachamento-livre', 60, 8, { grupo: undefined })]),
    forca('2026-12-15', [serie('supino', 40, 10)]),   // fora da janela (7 dias: 15 a 21 entra; 14 não)
    forca('2026-12-14', [serie('supino', 40, 10)]),
  ];
  assert.deepEqual(seriesPorGrupo(sessoes, [], HOJE), [{ grupo: 'peito', series: 2 }, { grupo: 'quadriceps', series: 1 }]);
});

test('histórico do exercício: maior carga por sessão e volume', () => {
  const sessoes = [forca('2026-12-10', [serie('supino', 40, 10), serie('supino', 45, 6)]), forca('2026-12-17', [serie('supino', 45, 8)])];
  assert.deepEqual(historicoDoExercicio(sessoes, 'supino'), [
    { data: '2026-12-10', series: 2, carga: 45, reps: 6, volume: 670 },
    { data: '2026-12-17', series: 1, carga: 45, reps: 8, volume: 360 },
  ]);
});

test('recordes: maior carga (empate: mais reps); novo só se superou um treino anterior nos últimos 7 dias', () => {
  const sessoes = [
    forca('2026-12-19', [serie('supino', 50, 5)]),
    forca('2026-12-10', [serie('supino', 45, 8)]),
    forca('2026-12-18', [serie('remada', 30, 10)]),   // primeira vez: não é "novo"
  ];
  const r = Object.fromEntries(recordes(sessoes, HOJE).map(x => [x.id, x]));
  assert.equal(r.supino.carga, 50);
  assert.equal(r.supino.anterior, 45);
  assert.equal(r.supino.novo, true);
  assert.equal(r.remada.novo, false);
});

test('próxima ficha: a do dia; se já foi feita hoje, a próxima planejada', () => {
  const fichas = [{ id: 'a', nome: 'A', dias: [1] }, { id: 'b', nome: 'B', dias: [3] }];
  assert.deepEqual(proximaFicha(fichas, [], HOJE), { ficha: fichas[0], data: HOJE });
  const feita = [forca(HOJE, [], { ficha_id: 'a' })];
  assert.deepEqual(proximaFicha(fichas, feita, HOJE), { ficha: fichas[1], data: '2026-12-23' });
  assert.equal(proximaFicha([{ id: 'x', dias: [] }], [], HOJE), null);
});

test('resumo da semana e da sessão', () => {
  const sessoes = [forca(HOJE, [serie('supino', 40, 10)]), { id: 'c', tipo: 'corrida', nome: 'C', data: HOJE, duracao_min: 30, distancia_km: 5.2, esforco: 7 }, forca('2026-12-20', [])];
  assert.deepEqual(resumoDaSemana(sessoes, HOJE), { treinos: 2, dias: 1, min: 80, km: 5.2 });
  assert.equal(resumoDaSessao(sessoes[0]), '1 exercício · 1 série');
  assert.equal(resumoDaSessao(sessoes[1]), '5,2 km · esforço 7');
});

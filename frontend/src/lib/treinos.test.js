import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  diaDaSemana, totaisDoDia, sequenciaDeTreino, seriesPorGrupo, recordes, proximaFicha,
  historicoDoExercicio, resumoDaSemana, resumoDaSessao, serieValida, volumeDaSessao, umRmEstimado,
  calcularProntidao, musculosDaSessao, resumoUltimosDias, conquistas, ultimaSemana,
  aoVivo, treinos, iniciarTreino, adicionarExercicioAoVivo, alterarSerie, marcarTodasSeries,
  repetirPrimeiraSerie, marcarSerie, descartarTreino, registrarTreino, apagarTreino, contarPendentes, ehOfflineId,
} from './treinos.js';
import { biblioteca, filtrarExercicios } from './exercicios.js';
import { estado } from './estado.js';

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

const seq = (...args) => { const r = sequenciaDeTreino(...args); return { dias: r.dias, recorde: r.recorde, planejada: r.planejada, congelamentoLivre: r.congelamentoLivre }; };

test('sequência sem plano: dias com treino; o congelamento do mês cobre um dia perdido (hoje ainda não quebra)', () => {
  // Treinou 17, 19 e 20; o 18 foi perdido e o congelamento de dezembro cobriu.
  const sessoes = ['2026-12-20', '2026-12-19', '2026-12-17'].map(d => forca(d, []));
  assert.deepEqual(seq(sessoes, [], HOJE), { dias: 4, recorde: 4, planejada: false, congelamentoLivre: false });
  // Dois dias perdidos no mesmo mês: o 15 usa o congelamento, o 16 quebra (recorde 2: 14 e 15).
  const quebra = ['2026-12-20', '2026-12-17', '2026-12-14'].map(d => forca(d, []));
  assert.deepEqual(seq(quebra, [], HOJE), { dias: 1, recorde: 2, planejada: false, congelamentoLivre: false });
});

test('sequência com plano: descanso planejado conta, dia de treino perdido usa o congelamento e depois quebra', () => {
  const fichas = [{ id: 'f', dias: [1, 3, 5] }];   // seg, qua, sex
  // qua 16 (treino), qui 17 (descanso), sex 18 (treino), sáb 19 e dom 20 (descanso); hoje (seg) não conta nem quebra.
  const sessoes = ['2026-12-18', '2026-12-16'].map(d => forca(d, []));
  assert.equal(sequenciaDeTreino(sessoes, fichas, HOJE).dias, 5);
  // Sem a sexta: o congelamento cobre e segue 5.
  const semSexta = sequenciaDeTreino([forca('2026-12-16', [])], fichas, HOJE);
  assert.equal(semSexta.dias, 5);
  assert.equal(semSexta.congelamentoLivre, false);
  // Treinou só na seg 7: qua 9 usa o congelamento, sex 11 quebra.
  assert.equal(sequenciaDeTreino([forca('2026-12-07', [])], fichas, HOJE).dias, 0);
});

test('sequência: o calendário manda no dia (descanso planejado e treino planejado)', () => {
  const sessoes = [forca('2026-12-18', [])];
  const planejados = [
    { id: 'd', data: '2026-12-19', tipo: 'descanso', nome: 'Descanso' },
    { id: 'c', data: '2026-12-20', tipo: 'corrida', nome: 'Leve' },
  ];
  // 18 treino, 19 descanso do calendário, 20 treino planejado perdido (congelamento) = 3.
  assert.equal(sequenciaDeTreino(sessoes, [], HOJE, planejados).dias, 3);
});

test('sequência: sem nenhum treino é zero, mesmo com dias de descanso; marca quando chegou a 7', () => {
  assert.equal(sequenciaDeTreino([], [{ id: 'f', dias: [1] }], HOJE).dias, 0);
  const sete = Array.from({ length: 7 }, (_, i) => forca(`2026-12-${String(10 + i).padStart(2, '0')}`, []));
  assert.equal(sequenciaDeTreino(sete, [], HOJE).alcancou[7], '2026-12-16');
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
    { data: '2026-12-10', sessao: '2026-12-10', series: 2, carga: 45, reps: 6, repsTotal: 16, umRm: 54, volume: 670, tempo: 0, distancia: 0 },
    { data: '2026-12-17', sessao: '2026-12-17', series: 1, carga: 45, reps: 8, repsTotal: 8, umRm: 57, volume: 360, tempo: 0, distancia: 0 },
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

test('série válida: aquecimento não conta; tempo e distância contam', () => {
  assert.equal(serieValida({ reps: 10, feita: true, tipo: 'aquecimento' }), false);
  assert.equal(serieValida({ reps: 0, tempo_s: 45, feita: true }), true);
  assert.equal(serieValida({ distancia_m: 500, feita: true }), true);
  assert.equal(serieValida({ reps: 0, feita: true }), false);
  const sessao = forca(HOJE, [serie('supino', 20, 12, { tipo: 'aquecimento' }), serie('supino', 40, 10)]);
  assert.equal(volumeDaSessao(sessao), 400);
  assert.deepEqual(totaisDoDia([sessao], HOJE).series, 1);
});

test('1RM estimado (Epley): 1 repetição é a própria carga; mais de 15 não estima', () => {
  assert.equal(umRmEstimado(100, 1), 100);
  assert.equal(umRmEstimado(100, 10), 133.3);
  assert.equal(umRmEstimado(100, 20), null);
  assert.equal(umRmEstimado(0, 10), null);
});

test('prontidão: pesos de sono, energia, estresse, dor e agenda; o que falta sai da conta', () => {
  assert.equal(calcularProntidao(null), null);
  // Tudo no melhor: 100.
  assert.deepEqual(calcularProntidao({ sono: 5, energia: 5, estresse: 1, dores: [] }, { agenda: 0 }), { pontos: 100, faixa: 'alta' });
  // Sono ruim (0), energia normal (0,5), estresse médio (0,5), sem dor (1), agenda cheia (0):
  // (0×30 + 0,5×30 + 0,5×20 + 1×10 + 0×10) / 100 = 35.
  assert.deepEqual(calcularProntidao({ sono: 1, energia: 3, estresse: 3, dores: [] }, { agenda: 8 }), { pontos: 35, faixa: 'baixa' });
  // Só energia respondida e agenda desligada: energia 4 (0,75×30) + sem dor (10) = 32,5 / 40 = 81.
  assert.deepEqual(calcularProntidao({ sono: null, energia: 4, estresse: null, dores: [] }), { pontos: 81, faixa: 'alta' });
  // Tudo médio e uma dor: (15 + 15 + 10 + 6,6) / 90 = 52; duas dores: 48.
  assert.deepEqual(calcularProntidao({ sono: 3, energia: 3, estresse: 3, dores: ['lombar'] }), { pontos: 52, faixa: 'media' });
  assert.equal(calcularProntidao({ sono: 3, energia: 3, estresse: 3, dores: ['lombar', 'ombros'] }).faixa, 'baixa');
});

test('músculos da sessão: principal da série e auxiliares do catálogo (sem repetir o principal)', () => {
  const sessao = forca(HOJE, [serie('supino-reto-barra', 40, 10), serie('triceps-polia', 20, 12, { grupo: 'triceps' }), serie('x', 10, 10, { feita: false, grupo: 'costas' })]);
  const { principal, auxiliar } = musculosDaSessao(sessao, []);
  assert.deepEqual([...principal].sort(), ['peito', 'triceps']);
  assert.deepEqual([...auxiliar], ['ombros']);
});

test('últimos 7 dias e conquistas', () => {
  const sessoes = [
    forca('2026-12-20', [serie('supino', 50, 5)]),
    forca('2026-12-10', [serie('supino', 45, 8)]),
    { id: 'c', tipo: 'corrida', nome: 'C', data: '2026-12-15', duracao_min: 40, distancia_km: 6, series: [] },
  ];
  assert.deepEqual(resumoUltimosDias(sessoes, HOJE), { desde: '2026-12-15', ate: HOJE, treinos: 2, min: 90, series: 1 });
  const c = Object.fromEntries(conquistas(sessoes, [], HOJE).map(x => [x.id, x]));
  assert.equal(c['primeiro-treino'].data, '2026-12-10');
  assert.equal(c['cinco-km'].data, '2026-12-15');
  assert.equal(c['dez-km'].data, null);
  assert.equal(c['dez-km'].atual, 6);
  assert.equal(c['primeiro-recorde'].data, '2026-12-20');
  assert.equal(ultimaSemana(sessoes, HOJE).filter(d => d.treinou).length, 2);
});

test('busca inteligente de exercícios: apelidos populares, região simples e aparelho', () => {
  const todos = biblioteca([]);
  const ids = opts => filtrarExercicios(todos, opts).map(e => e.id);
  assert.ok(ids({ texto: 'abrir perna' }).includes('abducao'));
  assert.ok(ids({ texto: 'fechar perna' }).includes('cadeira-adutora'));
  assert.ok(ids({ texto: 'esticar perna' }).includes('cadeira-extensora'));
  assert.ok(ids({ texto: 'puxar de cima' }).includes('puxada-frente'));
  assert.ok(ids({ texto: 'fechar bracos' }).includes('peck-deck'));
  assert.ok(ids({ texto: 'maquina peito' }).includes('supino-maquina'));
  assert.ok(ids({ regiao: 'pernas', equipamento: 'maquina' }).includes('leg-press'));
  assert.ok(!ids({ regiao: 'pernas', equipamento: 'maquina' }).includes('supino-maquina'));
});

test('ao vivo rápido: repetir 1ª série, marcar todas e sem descanso em data retroativa', () => {
  iniciarTreino({ data: '2026-12-20' });
  adicionarExercicioAoVivo({ id: 'supino-maquina', nome: 'Supino na máquina', grupo: 'peito' });
  const ex = aoVivo.ler().exercicios[0];
  alterarSerie(ex.chave, 0, { carga: 35, reps: 12 });
  repetirPrimeiraSerie(ex.chave);
  const atualizado = aoVivo.ler().exercicios[0];
  assert.deepEqual(atualizado.series.map(s => [s.carga, s.reps]), [[35, 12], [35, 12], [35, 12]]);

  // Em data retroativa, marcar uma série não dispara cronômetro de descanso.
  marcarSerie(ex.chave, 0);
  assert.equal(aoVivo.ler().descanso, null);

  // Marcar todas completa o restante; chamar de novo desmarca todas.
  marcarTodasSeries(ex.chave);
  assert.equal(aoVivo.ler().exercicios[0].series.every(s => s.feita), true);
  marcarTodasSeries(ex.chave);
  assert.equal(aoVivo.ler().exercicios[0].series.every(s => !s.feita), true);
  descartarTreino();
});

test('fila offline: registra treino sem conexão e permite remover da fila local', async () => {
  const prevNav = globalThis.navigator;
  const prevStorage = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
  };
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  estado.usuario = { id: 'u-teste' };
  treinos.definir({
    dono: 'u-teste', situacao: 'pronto', erro: null, modoOffline: true, sincronizando: false,
    fichas: [], sessoes: [], exercicios: [], planejados: [], programas: [], checkins: [],
    preferencias: treinos.ler().preferencias,
  });

  try {
    const salvo = await registrarTreino({
      tipo: 'forca', nome: 'Peito offline', data: HOJE, duracao_min: 50,
      series: [serie('supino-maquina', 30, 12)],
    });
    assert.equal(ehOfflineId(salvo.id), true);
    assert.equal(salvo._pendente, true);
    assert.equal(contarPendentes(), 1);
    assert.equal(treinos.ler().sessoes[0].id, salvo.id);

    await apagarTreino(salvo.id);
    assert.equal(contarPendentes(), 0);
    assert.equal(treinos.ler().sessoes.length, 0);
  } finally {
    estado.usuario = null;
    if (prevNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
});

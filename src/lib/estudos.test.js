import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sequenciaDeEstudo, resumoDaSemana, ultimosDias, minutosPorMateria, metasDaSemana, lerCartoesDeTexto, fmtIntervalo,
  foco, iniciarFoco, pausarFoco, continuarFoco, restanteDoFoco, verificarFoco, minutosFeitos, pararFoco,
} from './estudos.js';

/* Contas de Estudos. Rode com: node --test "src/lib/*.test.js"
   2026-12-21 é uma segunda-feira. */

const HOJE = '2026-12-21';
const sessao = (data, minutos, materia_id = null) => ({ id: `${data}-${minutos}`, data, minutos, materia_id, criado_em: data });

// Sem servidor nos testes: a resposta da API é sempre "sem conexão".
globalThis.fetch = async () => { throw new TypeError('sem rede'); };

test('sequência: sessão ou revisão contam; hoje vazio não quebra; buraco quebra', () => {
  const sessoes = [sessao('2026-12-20', 30), sessao('2026-12-18', 25)];
  const revisoes = [{ data: '2026-12-19', total: 12, acertos: 10 }, { data: '2026-12-16', total: 5, acertos: 5 }];
  assert.equal(sequenciaDeEstudo(sessoes, revisoes, HOJE), 3);   // 20, 19, 18
  assert.equal(sequenciaDeEstudo([...sessoes, sessao(HOJE, 10)], revisoes, HOJE), 4);
  assert.equal(sequenciaDeEstudo([], [{ data: '2026-12-20', total: 0, acertos: 0 }], HOJE), 0);
});

test('semana: começa na segunda e soma minutos, dias e cartões', () => {
  const sessoes = [sessao(HOJE, 50), sessao(HOJE, 25), sessao('2026-12-20', 40)];
  const revisoes = [{ data: HOJE, total: 30, acertos: 25 }, { data: '2026-12-20', total: 8, acertos: 8 }];
  assert.deepEqual(resumoDaSemana(sessoes, revisoes, HOJE), { min: 75, dias: 1, cartoes: 30 });
  assert.deepEqual(resumoDaSemana(sessoes, revisoes, '2026-12-27').dias, 1);
});

test('últimos dias: sete, do mais antigo a hoje', () => {
  const dias = ultimosDias([sessao(HOJE, 20), sessao('2026-12-15', 60)], [{ data: '2026-12-18', total: 4, acertos: 3 }], HOJE);
  assert.equal(dias.length, 7);
  assert.deepEqual(dias[0], { data: '2026-12-15', min: 60, cartoes: 0 });
  assert.deepEqual(dias[3], { data: '2026-12-18', min: 0, cartoes: 4 });
  assert.deepEqual(dias[6], { data: HOJE, min: 20, cartoes: 0 });
});

test('minutos por matéria: maior primeiro, sem matéria (ou apagada) no fim', () => {
  const materias = [{ id: 'a', nome: 'Português' }, { id: 'b', nome: 'Matemática' }];
  const sessoes = [sessao(HOJE, 30, 'a'), sessao(HOJE, 90, 'b'), sessao(HOJE, 200, null), sessao(HOJE, 15, 'sumiu'), sessao('2026-11-01', 999, 'a')];
  const r = minutosPorMateria(sessoes, materias, '2026-12-15');
  assert.deepEqual(r.map(x => [x.materia?.id ?? null, x.min]), [['b', 90], ['a', 30], [null, 215]]);
});

test('metas da semana: só matérias ativas com meta', () => {
  const materias = [{ id: 'a', meta_semana_min: 300 }, { id: 'b', meta_semana_min: null }, { id: 'c', meta_semana_min: 60, arquivada: true }];
  const r = metasDaSemana(materias, [sessao(HOJE, 45, 'a'), sessao('2026-12-20', 60, 'a')], HOJE);
  assert.deepEqual(r.map(x => [x.materia.id, x.min, x.meta]), [['a', 45, 300]]);
});

test('importar: tabulação, ponto e vírgula ou barra; linha sem verso é ignorada', () => {
  const { cartoes, ignoradas } = lerCartoesDeTexto('Capital da França\tParis\n2+2; 4\nsó a frente\n\nH2O | Água\nA;B;C');
  assert.deepEqual(cartoes, [
    { frente: 'Capital da França', verso: 'Paris' }, { frente: '2+2', verso: '4' },
    { frente: 'H2O', verso: 'Água' }, { frente: 'A', verso: 'B;C' },
  ]);
  assert.equal(ignoradas, 1);
});

test('intervalo: hoje, dias, meses e ano', () => {
  assert.deepEqual([0, 1, 12, 45, 200, 365].map(fmtIntervalo), ['hoje', '1 dia', '12 dias', '2 meses', '7 meses', '1 ano']);
});

test('foco: conta, pausa, continua e passa para a pausa no fim', async () => {
  const t0 = 1_000_000;
  iniciarFoco({ materia_id: 'a', assunto: ' Crase ' }, t0);
  assert.equal(foco.ler().assunto, 'Crase');
  assert.equal(restanteDoFoco(foco.ler(), t0 + 60_000), 24 * 60);

  pausarFoco(t0 + 10 * 60_000);                      // 10 min feitos
  assert.equal(foco.ler().fim, null);
  assert.equal(restanteDoFoco(foco.ler(), t0 + 99 * 60_000), 15 * 60);   // parado não anda
  continuarFoco(t0 + 20 * 60_000);
  assert.equal(minutosFeitos(foco.ler(), t0 + 25 * 60_000), 15);

  assert.equal(await verificarFoco(t0 + 30 * 60_000), null);   // ainda faltam 5 min
  const fim = foco.ler().fim;
  const r = await verificarFoco(fim + 1000);
  assert.equal(r.evento, 'fim-do-foco');
  assert.equal(foco.ler().fase, 'pausa');
  assert.equal(foco.ler().ciclos, 1);
  assert.equal(foco.ler().fim, fim + 5 * 60_000);    // a pausa conta do fim do foco

  assert.equal((await verificarFoco(fim + 6 * 60_000)).evento, 'fim-da-pausa');
  assert.equal(foco.ler().fase, 'espera');
  assert.equal(await pararFoco({ salvar: true }), null);   // fora do foco não salva nada
  assert.equal(foco.ler(), null);
});

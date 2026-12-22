import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  codigo, relacoesDe, estaBloqueada, statusPrazo, semanaDe, grupoDePrazo, filtrarTarefas, ordenarTarefas,
  aplicarExibicao, agruparTarefas, camposDoGrupo, progressoDoProjeto, rotulosDaConta, corDoRotulo, tarefasDeHoje,
  filtrosAtivos, FILTROS_VAZIOS,
} from './tarefas-dados.js';
import { ordemEntre, precisaRenumerar } from './tarefas.js';

/* Contas das visões de tarefas (funções puras). Rode com: node --test "src/lib/*.test.js" */

const HOJE = '2026-12-22';   // terça: a semana vai de 20 (domingo) a 26 (sábado)
const LISTAS = [
  { id: 'L1', nome: 'Pessoal', chave: 'PES', contexto: 'vida', ordem: 1 },
  { id: 'L2', nome: 'Trabalho', chave: 'TRA', contexto: 'trabalho', ordem: 2 },
];
const PROJETOS = [{ id: 'P1', nome: 'Mudança', ordem: 1 }];

let n = 0;
const tarefa = (campos = {}) => ({
  id: `t${++n}`, lista_id: 'L1', numero: n, titulo: `Tarefa ${n}`, descricao: null, estado: 'a_fazer', prioridade: 'nenhuma',
  prazo: null, projeto_id: null, pai_id: null, rotulos: [], origem: 'app', ordem: n,
  criado_em: `2026-12-${String(n).padStart(2, '0')}T10:00:00Z`, atualizado_em: '2026-12-01T10:00:00Z',
  arquivada_em: null, excluida_em: null, ...campos,
});
const ctx = { listas: LISTAS, projetos: PROJETOS, hoje: HOJE };

test('código vem da chave da lista e do número', () => {
  assert.equal(codigo(tarefa({ lista_id: 'L2', numero: 7 }), LISTAS), 'TRA-7');
  assert.equal(codigo(tarefa({ lista_id: 'X', numero: 3 }), LISTAS), '—-3');
});

test('relações do ponto de vista de cada lado', () => {
  const rel = [{ id: 'r1', tipo: 'bloqueia', origem_id: 'a', destino_id: 'b' }, { id: 'r2', tipo: 'duplica', origem_id: 'c', destino_id: 'a' }];
  assert.deepEqual(relacoesDe('a', rel).map(r => [r.papel, r.outra]), [['bloqueia', 'b'], ['duplicada_por', 'c']]);
  assert.deepEqual(relacoesDe('b', rel).map(r => [r.papel, r.outra]), [['bloqueada_por', 'a']]);
});

test('bloqueada só enquanto quem bloqueia está aberta', () => {
  const rel = [{ tipo: 'bloqueia', origem_id: 'a', destino_id: 'b' }];
  assert.equal(estaBloqueada('b', [tarefa({ id: 'a' })], rel), true);
  assert.equal(estaBloqueada('b', [tarefa({ id: 'a', estado: 'feita' })], rel), false);
  assert.equal(estaBloqueada('b', [tarefa({ id: 'a', excluida_em: HOJE })], rel), false);
});

test('status do prazo: atrasada, hoje, breve; fechada não tem pressa', () => {
  assert.equal(statusPrazo('2026-12-21', 'a_fazer', HOJE), 'atrasada');
  assert.equal(statusPrazo(HOJE, 'a_fazer', HOJE), 'hoje');
  assert.equal(statusPrazo('2026-12-24', 'a_fazer', HOJE), 'breve');
  assert.equal(statusPrazo('2026-12-25', 'a_fazer', HOJE), null);
  assert.equal(statusPrazo('2026-12-21', 'feita', HOJE), null);
});

test('semana de domingo a sábado e grupos de prazo', () => {
  assert.deepEqual(semanaDe(HOJE), ['2026-12-20', '2026-12-26']);
  assert.equal(grupoDePrazo(tarefa({ prazo: '2026-12-10' }), HOJE), 'atrasada');
  assert.equal(grupoDePrazo(tarefa({ prazo: HOJE }), HOJE), 'hoje');
  assert.equal(grupoDePrazo(tarefa({ prazo: '2026-12-26' }), HOJE), 'semana');
  assert.equal(grupoDePrazo(tarefa({ prazo: '2026-12-27' }), HOJE), 'depois');
  assert.equal(grupoDePrazo(tarefa(), HOJE), 'sem');
});

test('filtros: cada grupo é "qualquer um", grupos diferentes somam, busca sem acento', () => {
  const a = tarefa({ prioridade: 'alta', rotulos: ['Casa'], titulo: 'Pagar condomínio', prazo: HOJE });
  const b = tarefa({ prioridade: 'urgente', lista_id: 'L2', projeto_id: 'P1' });
  const c = tarefa({ prioridade: 'baixa', estado: 'feita', prazo: '2026-12-01' });
  const todas = [a, b, c];
  const f = campos => filtrarTarefas(todas, { ...FILTROS_VAZIOS, ...campos }, ctx).map(t => t.id);
  assert.deepEqual(f({ prioridade: ['alta', 'urgente'] }), [a.id, b.id]);
  assert.deepEqual(f({ prioridade: ['alta', 'urgente'], contexto: ['trabalho'] }), [b.id]);
  assert.deepEqual(f({ projeto: ['sem'] }), [a.id, c.id]);
  assert.deepEqual(f({ rotulo: ['Casa'] }), [a.id]);
  assert.deepEqual(f({ busca: 'CONDOMINIO' }), [a.id]);
  assert.deepEqual(f({ busca: 'tra-' }), [b.id]);
  assert.deepEqual(f({ prazo: ['atrasada'] }), []);   // a atrasada já está feita
  assert.deepEqual(f({ prazo: ['hoje', 'sem'] }), [a.id, b.id]);
  assert.equal(filtrosAtivos({ ...FILTROS_VAZIOS, prioridade: ['alta'], busca: 'x' }), 2);
});

test('ordem por prioridade (sem prioridade por último), depois prazo', () => {
  const a = tarefa({ prioridade: 'nenhuma' });
  const b = tarefa({ prioridade: 'baixa' });
  const c = tarefa({ prioridade: 'urgente', prazo: '2027-01-10' });
  const d = tarefa({ prioridade: 'urgente', prazo: '2026-12-30' });
  assert.deepEqual(ordenarTarefas([a, b, c, d]).map(t => t.id), [d.id, c.id, b.id, a.id]);
  assert.deepEqual(ordenarTarefas([c, a, d], 'prazo').map(t => t.id), [d.id, c.id, a.id]);
  assert.deepEqual(ordenarTarefas([a, b, c], 'novas').map(t => t.id), [c.id, b.id, a.id]);
});

test('exibição tira subtarefas e concluídas quando pedido', () => {
  const mae = tarefa();
  const filha = tarefa({ pai_id: mae.id });
  const feita = tarefa({ estado: 'feita' });
  assert.equal(aplicarExibicao([mae, filha, feita], { subtarefas: false, concluidas: true }).length, 2);
  assert.deepEqual(aplicarExibicao([mae, filha, feita], { subtarefas: true, concluidas: false }).map(t => t.id), [mae.id, filha.id]);
});

test('grupos: só os que têm tarefas, na ordem certa; quadro mostra todas as colunas pedidas', () => {
  const a = tarefa({ estado: 'em_andamento' });
  const b = tarefa({ estado: 'a_fazer', projeto_id: 'P1' });
  assert.deepEqual(agruparTarefas([a, b], 'estado', ctx).map(g => g.chave), ['a_fazer', 'em_andamento']);
  assert.deepEqual(agruparTarefas([a], 'estado', { ...ctx, estados: ['triagem', 'a_fazer', 'em_andamento'] }).map(g => [g.chave, g.tarefas.length]),
    [['triagem', 0], ['a_fazer', 0], ['em_andamento', 1]]);
  assert.deepEqual(agruparTarefas([a, b], 'projeto', ctx).map(g => [g.rotulo, g.tarefas.length]), [['Mudança', 1], ['Sem projeto', 1]]);
  assert.deepEqual(agruparTarefas([a, b], 'nenhum', ctx).map(g => g.tarefas.length), [2]);
  assert.deepEqual(camposDoGrupo('projeto', 'sem'), { projeto_id: null });
  assert.equal(camposDoGrupo('prazo', 'hoje'), null);
});

test('progresso do projeto não conta canceladas nem lixeira', () => {
  const t = [
    tarefa({ projeto_id: 'P1', estado: 'feita' }), tarefa({ projeto_id: 'P1' }), tarefa({ projeto_id: 'P1', estado: 'cancelada' }),
    tarefa({ projeto_id: 'P1', estado: 'feita', excluida_em: HOJE }),
  ];
  assert.deepEqual(progressoDoProjeto('P1', t), { total: 2, feitas: 1, pct: 50 });
  assert.deepEqual(progressoDoProjeto('P2', t), { total: 0, feitas: 0, pct: 0 });
});

test('rótulos do mais usado; cor fixa pelo nome', () => {
  assert.deepEqual(rotulosDaConta([tarefa({ rotulos: ['b', 'a'] }), tarefa({ rotulos: ['a'] }), tarefa({ rotulos: ['z'], excluida_em: HOJE })]), ['a', 'b']);
  assert.equal(corDoRotulo('Azul'), '#0047ba');
  assert.equal(corDoRotulo('Casa'), corDoRotulo('casa'));
});

test('tarefas de hoje: só abertas, fora de arquivo e lixeira', () => {
  const t = [tarefa({ prazo: HOJE }), tarefa({ prazo: HOJE, estado: 'feita' }), tarefa({ prazo: HOJE, arquivada_em: HOJE }), tarefa({ prazo: '2026-12-23' })];
  assert.equal(tarefasDeHoje(HOJE, t).length, 1);
});

test('ordemEntre: pontas e meio; renumerar quando as ordens ficam coladas', () => {
  assert.equal(ordemEntre(null, null), 1);
  assert.equal(ordemEntre(null, 3), 2);
  assert.equal(ordemEntre(3, null), 4);
  assert.equal(ordemEntre(1, 2), 1.5);
  assert.equal(precisaRenumerar([1, 2, 3]), false);
  assert.equal(precisaRenumerar([1, 1 + 1e-9, 2]), true);
});

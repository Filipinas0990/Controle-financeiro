import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { COOKIE_TESTE, sessoesFalsas } from './apoio.js';
import { proximoPrazo, estadoNoConjunto, sugerirChave } from '../src/compartilhado/tarefas.js';

/* Rotas de tarefas (listas, tarefas, relações, projetos) no app de verdade, com banco falso.
   Rode com: cd backend && node --test "test/*.test.js" */

const ID = '00000000-0000-0000-0000-0000000000aa';
const OUTRO = '00000000-0000-0000-0000-0000000000bb';

function poolFalso({ contagem = 0, semLista = false, estados = 'completo', tarefa = {}, erroInsert = null, repetida = false, colunas = [] } = {}) {
  const sql = [];
  const query = async (texto, p = []) => {
    const s = texto.replace(/\s+/g, ' ').trim();
    sql.push([s, p]);
    if (s.startsWith('select * from colunas_tarefas')) return { rows: colunas };
    if (s.startsWith('select count(*)')) return { rows: [{ total: contagem }] };
    if (s.startsWith('select coalesce(max(ordem)')) return { rows: [{ proxima: 7 }] };
    if (s.startsWith('update listas_tarefas set proximo_numero')) return { rows: semLista ? [] : [{ numero: 12, estados }] };
    if (s.startsWith('select estados from listas_tarefas')) return { rows: [{ estados }] };
    if (s.startsWith('select * from tarefas where id = $1 and user_id = $2 for update')) {
      return { rows: [{ id: p[0], user_id: 'u', lista_id: ID, estado: 'a_fazer', repetir: 'nao', prazo: null, inicio: null, rotulos: [], links: [], arquivada_em: null, excluida_em: null, ...tarefa }] };
    }
    if (s.startsWith('select id from tarefas where id = any')) return { rows: p[0].map(id => ({ id })) };
    if (s.startsWith('select 1 from relacoes_tarefas')) return { rows: repetida ? [{}] : [] };
    if (s.startsWith('insert into') && erroInsert) throw erroInsert;
    if (s.startsWith('insert into tarefas')) return { rows: [{ id: 'nova', user_id: 'u', numero: 12, prazo: null }] };
    if (s.startsWith('update tarefas set') && s.includes('returning *')) return { rows: [{ id: ID, user_id: 'u' }] };
    return { rows: [{ id: 'x', user_id: 'u' }], rowCount: 1 };
  };
  return { sql, pool: { query, connect: async () => ({ query, release() {} }) } };
}

async function montar(opcoes) {
  const { sql, pool } = poolFalso(opcoes);
  const config = { duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0 };
  const app = await construirApp({ config, sessoes: sessoesFalsas(), pool, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const cookies = { [COOKIE_SESSAO]: COOKIE_TESTE };
  const pedir = (method, url, payload) => app.inject({ method, url, payload, cookies });
  const pos = trecho => sql.findIndex(([s]) => s.startsWith(trecho));
  return { app, sql, pedir, pos };
}

test('tarefa nova ganha o próximo número da lista, numa transação travada', async () => {
  const { app, sql, pedir, pos } = await montar();
  const r = await pedir('POST', '/api/v1/tarefas', { lista_id: ID, titulo: '  Renovar   CNH ', rotulos: ['Casa', 'casa', ' Docs '] });
  assert.equal(r.statusCode, 201);
  assert.ok(pos('begin') < pos('select pg_advisory_xact_lock') && pos('select pg_advisory_xact_lock') < pos('select count(*)'));
  assert.ok(pos('select count(*)') < pos('update listas_tarefas set proximo_numero') && pos('update listas_tarefas') < pos('insert into tarefas'));
  assert.ok(pos('insert into tarefas') < pos('insert into atividades_tarefas') && pos('insert into atividades_tarefas') < pos('commit'));
  const [, params] = sql.find(([s]) => s.startsWith('insert into tarefas'));
  assert.ok(params.includes('Renovar CNH'));
  assert.ok(params.includes(12));                                  // número
  assert.ok(params.some(v => Array.isArray(v) && v.join() === 'Casa,Docs'));
  await app.close();
});

test('tarefa numa lista que não é da conta: 404, sem inserir', async () => {
  const { app, sql, pedir } = await montar({ semLista: true });
  const r = await pedir('POST', '/api/v1/tarefas', { lista_id: ID, titulo: 'X' });
  assert.equal(r.statusCode, 404);
  assert.equal(r.json().codigo, 'lista_inexistente');
  assert.ok(!sql.some(([s]) => s.startsWith('insert')));
  await app.close();
});

test('passou do limite de tarefas: 409', async () => {
  const { app, pedir } = await montar({ contagem: 2000 });
  const r = await pedir('POST', '/api/v1/tarefas', { lista_id: ID, titulo: 'X' });
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().codigo, 'limite_tarefas');
  await app.close();
});

test('estado que a lista enxuta não tem: 400', async () => {
  const { app, pedir } = await montar({ estados: 'enxuto' });
  const r = await pedir('POST', '/api/v1/tarefas', { lista_id: ID, titulo: 'X', estado: 'backlog' });
  assert.equal(r.statusCode, 400);
  assert.equal(r.json().codigo, 'estado_invalido');
  await app.close();
});

test('marco sem projeto: 400', async () => {
  const { app, pedir } = await montar();
  const r = await pedir('POST', '/api/v1/tarefas', { lista_id: ID, titulo: 'X', marco_id: OUTRO });
  assert.equal(r.statusCode, 400);
  assert.equal(r.json().codigo, 'marco_sem_projeto');
  await app.close();
});

test('concluir uma tarefa que repete cria a próxima com o prazo seguinte', async () => {
  const { app, sql, pedir } = await montar({ tarefa: { repetir: 'mensal', prazo: '2027-01-31', titulo: 'Pagar aluguel', prioridade: 'alta' } });
  const r = await pedir('PATCH', `/api/v1/tarefas/${ID}`, { estado: 'feita' });
  assert.equal(r.statusCode, 200);
  assert.ok(r.json().proxima);
  const [, nova] = sql.find(([s]) => s.startsWith('insert into tarefas'));
  assert.ok(nova.includes('2027-02-28'));
  assert.ok(nova.includes('repeticao'));
  const [textoUpdate, update] = sql.find(([s]) => s.startsWith('update tarefas set') && s.includes('returning *'));
  assert.match(textoUpdate, /repetir = /);
  assert.ok(update.includes('nao'));                               // a concluída para de repetir
  assert.ok(update.some(v => v instanceof Date));                   // concluida_em
  await app.close();
});

test('mandar para a lixeira leva as subtarefas junto e fica no histórico', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('PATCH', `/api/v1/tarefas/${ID}`, { excluida: true });
  assert.equal(r.statusCode, 200);
  assert.ok(sql.some(([s]) => s.startsWith('update tarefas set excluida_em = $1') && s.includes('where pai_id = $2')));
  const [, atividade] = sql.find(([s]) => s.startsWith('insert into atividades_tarefas'));
  assert.ok(atividade.includes('excluiu'));
  await app.close();
});

test('ler as tarefas apaga antes o que passou 30 dias na lixeira', async () => {
  const { app, pedir, pos } = await montar();
  const r = await pedir('GET', '/api/v1/tarefas');
  assert.equal(r.statusCode, 200);
  assert.ok(pos('delete from tarefas where user_id = $1 and excluida_em <') >= 0);
  assert.ok(pos('delete from tarefas') < pos('select * from tarefas'));
  await app.close();
});

test('chave de lista repetida: 409; chave fora do formato: 400', async () => {
  const repetida = await montar({ erroInsert: Object.assign(new Error('unique'), { code: '23505' }) });
  const r = await repetida.pedir('POST', '/api/v1/listas-tarefas', { nome: 'Pessoal', chave: 'PES' });
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().codigo, 'chave_repetida');
  await repetida.app.close();

  const { app, pedir } = await montar();
  for (const chave of ['pes', 'P', 'PESSOA', 'P3S']) {
    assert.equal((await pedir('POST', '/api/v1/listas-tarefas', { nome: 'Pessoal', chave })).statusCode, 400, chave);
  }
  await app.close();
});

test('lista que fica enxuta: tarefas em backlog, revisão ou duplicada mudam de estado', async () => {
  const { app, sql, pedir } = await montar();
  const r = await pedir('PATCH', `/api/v1/listas-tarefas/${ID}`, { estados: 'enxuto' });
  assert.equal(r.statusCode, 200);
  const trocas = sql.filter(([s]) => s.startsWith('update tarefas set estado = $1')).map(([, p]) => `${p[3]}>${p[0]}`);
  assert.deepEqual(trocas.sort(), ['backlog>a_fazer', 'duplicada>cancelada', 'em_revisao>em_andamento']);
  await app.close();
});

test('a mesma relação, em qualquer sentido, só uma vez', async () => {
  const { app, pedir } = await montar({ repetida: true });
  const r = await pedir('POST', '/api/v1/relacoes-tarefas', { origem_id: ID, destino_id: OUTRO, tipo: 'bloqueia' });
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().codigo, 'relacao_repetida');
  assert.equal((await pedir('POST', '/api/v1/relacoes-tarefas', { origem_id: ID, destino_id: ID, tipo: 'duplica' })).statusCode, 400);
  await app.close();
});

test('toda escrita leva a conta da sessão', async () => {
  const { app, sql, pedir } = await montar();
  await pedir('POST', '/api/v1/listas-tarefas', { nome: 'Trabalho', chave: 'TRA', contexto: 'trabalho', estados: 'enxuto' });
  await pedir('POST', '/api/v1/tarefas', { lista_id: ID, titulo: 'Enviar proposta', prazo: '2027-01-15', prioridade: 'urgente' });
  await pedir('PATCH', `/api/v1/tarefas/${ID}`, { prioridade: 'baixa', lista_id: OUTRO });
  await pedir('POST', '/api/v1/projetos', { nome: 'Mudança', lista_id: ID, entrega: '2027-03-01' });
  await pedir('PATCH', `/api/v1/projetos/${ID}`, { estado: 'concluido' });
  await pedir('POST', '/api/v1/marcos', { projeto_id: ID, nome: 'Contrato assinado' });
  await pedir('POST', '/api/v1/iniciativas', { nome: 'Casa nova' });
  await pedir('POST', '/api/v1/visoes-tarefas', { nome: 'Urgentes', config: { filtros: { prioridade: ['urgente'] } } });
  await pedir('POST', `/api/v1/tarefas/${ID}/comentarios`, { texto: 'Falta o anexo' });
  await pedir('DELETE', `/api/v1/tarefas/${ID}`);
  await pedir('DELETE', '/api/v1/tarefas/lixeira');
  const escritas = sql.filter(([s]) => /^(insert|update|delete)/.test(s));
  assert.ok(escritas.length >= 14);
  for (const [s, p] of escritas) assert.ok(p.includes('u'), s);
  await app.close();
});

test('primeira leitura das colunas cria as padrão, uma por estado, numa transação travada', async () => {
  const { app, sql, pedir, pos } = await montar();
  const r = await pedir('GET', '/api/v1/colunas-tarefas');
  assert.equal(r.statusCode, 200);
  assert.ok(pos('select pg_advisory_xact_lock') < pos('insert into colunas_tarefas'));
  const [, params] = sql.find(([s]) => s.startsWith('insert into colunas_tarefas'));
  assert.ok(params.includes('Em andamento') && params.includes('em_andamento') && params.includes('duplicada'));
  await app.close();
});

test('colunas que já existem: só lê, sem criar', async () => {
  const { app, sql, pedir } = await montar({ colunas: [{ id: ID, user_id: 'u', nome: 'Fazendo', estado: 'em_andamento', ordem: 1 }] });
  const r = await pedir('GET', '/api/v1/colunas-tarefas');
  assert.deepEqual(r.json().map(c => c.nome), ['Fazendo']);
  assert.ok(!sql.some(([s]) => s.startsWith('insert')));
  await app.close();
});

test('coluna: o estado não muda depois de criada; a última não sai', async () => {
  const { app, pedir } = await montar({ contagem: 1 });
  assert.equal((await pedir('PATCH', `/api/v1/colunas-tarefas/${ID}`, { estado: 'feita' })).statusCode, 400);
  assert.equal((await pedir('POST', '/api/v1/colunas-tarefas', { nome: 'Pausadas', estado: 'nao_existe' })).statusCode, 400);
  const r = await pedir('DELETE', `/api/v1/colunas-tarefas/${ID}`);
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().codigo, 'ultima_coluna');
  await app.close();
});

test('mudar o estado sem dizer a coluna tira a tarefa da coluna antiga', async () => {
  const { app, sql, pedir } = await montar({ tarefa: { coluna_id: OUTRO } });
  await pedir('PATCH', `/api/v1/tarefas/${ID}`, { estado: 'em_andamento' });
  const [s, params] = sql.find(([q]) => q.startsWith('update tarefas set') && q.includes('returning *'));
  assert.ok(s.includes('coluna_id = $') && params.includes(null));
  await pedir('PATCH', `/api/v1/tarefas/${ID}`, { estado: 'em_andamento', coluna_id: ID });
  const [, depois] = sql.findLast(([q]) => q.startsWith('update tarefas set') && q.includes('returning *'));
  assert.ok(depois.includes(ID));
  await app.close();
});

test('sem sessão: 401 antes de qualquer consulta', async () => {
  const { app, sql } = await montar();
  const r = await app.inject({ method: 'GET', url: '/api/v1/tarefas' });
  assert.equal(r.statusCode, 401);
  assert.ok(!sql.some(([s]) => s.includes('tarefas')));   // só a checagem de IP bloqueado roda
  await app.close();
});

test('próximo prazo de uma tarefa que repete', () => {
  assert.equal(proximoPrazo('2027-01-10', 'diario'), '2027-01-11');
  assert.equal(proximoPrazo('2027-12-28', 'semanal'), '2028-01-04');
  assert.equal(proximoPrazo('2027-01-31', 'mensal'), '2027-02-28');
  assert.equal(proximoPrazo('2027-12-15', 'mensal'), '2028-01-15');
  assert.equal(proximoPrazo('2028-02-29', 'anual'), '2029-02-28');
  assert.equal(proximoPrazo('2027-05-01', 'nao'), null);
});

test('estado equivalente numa lista enxuta e sugestão de chave', () => {
  assert.equal(estadoNoConjunto('backlog', 'enxuto'), 'a_fazer');
  assert.equal(estadoNoConjunto('em_revisao', 'enxuto'), 'em_andamento');
  assert.equal(estadoNoConjunto('triagem', 'enxuto'), 'triagem');
  assert.equal(estadoNoConjunto('backlog', 'completo'), 'backlog');
  assert.equal(sugerirChave('Área de estudos'), 'ARE');
  assert.equal(sugerirChave('X'), '');
});

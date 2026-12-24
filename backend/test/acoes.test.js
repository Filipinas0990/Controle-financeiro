import { test } from 'node:test';
import assert from 'node:assert/strict';
import { definicoesAcoes, limparAcoes, gravarAcoes, contextoDasAcoes } from '../src/assistente/acoes.js';
import { lancarProposta } from '../src/assistente/lancar.js';
import { descreverAcao, resumoDosItens } from '../src/compartilhado/acoes.js';
import { montarResumo, confirmacaoLancado } from '../src/telegram/resumo.js';

/* Ações do assistente fora das finanças. Rode com: cd backend && node --test "test/*.test.js" */

const HOJE = '2026-12-22';
const META = { id: '11111111-1111-1111-1111-111111111111', titulo: 'Ler 12 livros', atual: 9, alvo: 12, unidade: 'livros', dinheiro: false };
const CTX = {
  ligadas: ['tarefa', 'compromisso', 'treino', 'estudo', 'meta'],
  listas: [{ id: 'l-pes', nome: 'Pessoal' }, { id: 'l-trab', nome: 'Trabalho' }],
  materias: [{ id: 'm-ing', nome: 'Inglês' }],
  metas: [META],
};
const nomes = defs => defs.map(d => d.function.name);

test('só oferece as ações das áreas ligadas (e metas só com meta que aceite número à mão)', () => {
  assert.deepEqual(nomes(definicoesAcoes(CTX)), ['propor_tarefas', 'propor_compromissos', 'propor_treinos', 'propor_estudos', 'propor_metas']);
  assert.deepEqual(nomes(definicoesAcoes({ ...CTX, ligadas: ['tarefa', 'meta'], metas: [] })), ['propor_tarefas']);
  const tarefas = definicoesAcoes(CTX)[0].function.parameters.properties.tarefas.items.properties;
  assert.deepEqual(tarefas.lista.enum, ['Pessoal', 'Trabalho', '']);
});

test('contextoDasAcoes respeita as áreas desligadas no menu', async () => {
  const consultas = [];
  const pool = {
    query: async (sql) => {
      consultas.push(sql);
      if (sql.includes('areas_ocultas')) return { rows: [{ areas_ocultas: ['treinos', 'metas'] }] };
      return { rows: [] };
    },
  };
  const ctx = await contextoDasAcoes(pool, 'u');
  assert.deepEqual(ctx.ligadas, ['tarefa', 'compromisso', 'estudo']);
  assert.ok(!consultas.some(s => s.includes('from metas')));
});

test('contextoDasAcoes: conta de empresa não tem treinos, estudos nem metas', async () => {
  const pool = { query: async sql => ({ rows: sql.includes('areas_ocultas') ? [{ tipo: 'empresa', areas_ocultas: null }] : [] }) };
  assert.deepEqual((await contextoDasAcoes(pool, 'u')).ligadas, ['tarefa', 'compromisso']);
});

test('limparAcoes confere cada campo e descarta o que não dá para gravar', () => {
  const itens = limparAcoes([
    { nome: 'propor_tarefas', args: { tarefas: [{ titulo: ' Pagar  o IPVA ', prazo: '2026-12-26', prioridade: 'alta', lista: 'trabalho' }, { titulo: '' }] } },
    { nome: 'propor_compromissos', args: { compromissos: [
      { titulo: 'Dentista', data: '2026-12-26', hora: '25:00', local: '', repetir: 'nunca', lembrete: 60 },
      { titulo: 'Sem dia', data: '', hora: '', local: '', repetir: 'nao', lembrete: 0 },
    ] } },
    { nome: 'propor_treinos', args: { treinos: [
      { tipo: 'corrida', nome: '', data: '2027-01-10', duracao_min: 30, distancia_km: 5, esforco: 0, notas: '' },
      { tipo: 'forca', nome: 'Peito', data: HOJE, duracao_min: 0, distancia_km: 0, esforco: 7, notas: '' },
    ] } },
    { nome: 'propor_estudos', args: { estudos: [{ materia: 'Química', assunto: '', data: '2026-12-21', minutos: 40 }] } },
    { nome: 'propor_metas', args: { metas: [{ meta_id: META.id, modo: 'somar', valor: 1 }, { meta_id: 'outra', modo: 'total', valor: 3 }] } },
  ], CTX, HOJE);

  assert.deepEqual(itens.map(i => i.acao), ['tarefa', 'compromisso', 'treino', 'estudo', 'meta']);
  const [tarefa, compromisso, treino, estudo, meta] = itens;
  assert.deepEqual([tarefa.titulo, tarefa.lista_id, tarefa.prioridade], ['Pagar o IPVA', 'l-trab', 'alta']);
  assert.deepEqual([compromisso.hora, compromisso.local, compromisso.repetir, compromisso.lembrete], [null, null, 'nao', 60]);
  assert.deepEqual([treino.nome, treino.data, treino.distancia_km, treino.esforco], ['Corrida', HOJE, 5, null]);   // futuro vira hoje
  assert.deepEqual([estudo.materia_id, estudo.assunto], [null, 'Química']);   // matéria fora da lista vira assunto
  assert.deepEqual([meta.de, meta.para], [9, 10]);

  const semAgenda = limparAcoes([{ nome: 'propor_compromissos', args: { compromissos: [{ titulo: 'X', data: HOJE }] } }],
    { ...CTX, ligadas: ['tarefa'] }, HOJE);
  assert.equal(semAgenda.length, 0);
});

test('descrição e resumo dos itens, iguais no app e no Telegram', () => {
  assert.deepEqual(descreverAcao({ acao: 'compromisso', titulo: 'Dentista', data: '2026-12-26', hora: '14:00', repetir: 'nao' }),
    { titulo: 'Dentista', detalhes: ['26/12 às 14:00'] });
  assert.deepEqual(descreverAcao({ acao: 'meta', titulo: 'Reserva', de: 2500, para: 3000, dinheiro: true }).detalhes.map(d => d.replace(/\s/g, ' ')),
    ['R$ 2.500,00 → R$ 3.000,00']);
  assert.equal(resumoDosItens([{ tipo: 'saida' }, { acao: 'treino' }, { acao: 'tarefa' }, { acao: 'tarefa' }]), '1 lançamento, 1 treino e 2 tarefas');
});

/** Cliente falso: registra o SQL e responde o que acoes.js e inserirTarefa consultam. */
function clienteFalso({ listas = [], meta = { atual: 9, formato: 'personalizado', fonte: null, estado: 'ativa' }, proposta = null } = {}) {
  const sql = [];
  const query = async (texto, p = []) => {
    const s = texto.replace(/\s+/g, ' ').trim();
    sql.push([s, p]);
    if (s.startsWith('select proposta from mensagens')) return { rows: proposta ? [{ proposta }] : [] };
    if (s.startsWith('select id from listas_tarefas where user_id = $1 order by')) return { rows: listas };
    if (s.startsWith("select id from listas_tarefas where user_id = $1 and chave = 'PES'")) return { rows: [{ id: 'l-nova' }] };
    if (s.startsWith('select count(*)::int as total from tarefas')) return { rows: [{ total: 0 }] };
    if (s.startsWith('update listas_tarefas set proximo_numero')) return { rows: [{ numero: 1, estados: 'completo' }] };
    if (s.startsWith('select coalesce(max(ordem), 0) + 1')) return { rows: [{ proxima: 1 }] };
    if (s.startsWith('insert into tarefas')) return { rows: [{ id: 't-1', projeto_id: null }] };
    if (s.startsWith('select atual, formato, fonte, estado from metas')) return { rows: meta ? [meta] : [] };
    if (s.startsWith('update mensagens')) return { rows: [{ id: 'msg', proposta: { estado: 'lancada' } }] };
    if (s.startsWith('insert into meses')) return { rows: [{ id: 'mes-novo' }] };
    return { rows: [], rowCount: 1 };
  };
  return { sql, cliente: { query }, pool: { query, connect: async () => ({ query, release() {} }) } };
}

test('gravarAcoes: tarefa sem lista cria a "Pessoal", compromisso, treino e estudo entram, meta soma sobre o número de agora', async () => {
  const { sql, cliente } = clienteFalso({ meta: { atual: 10, formato: 'personalizado', fonte: null, estado: 'ativa' } });
  const feitas = await gravarAcoes(cliente, 'u', [
    { chave: 0, acao: 'tarefa', titulo: 'Pagar o IPVA', prazo: null, prioridade: 'nenhuma', lista_id: null },
    { chave: 1, acao: 'compromisso', titulo: 'Dentista', data: '2026-12-26', hora: '14:00', local: null, repetir: 'nao', lembrete: null },
    { chave: 2, acao: 'treino', tipo: 'corrida', nome: 'Corrida', data: HOJE, duracao_min: 30, distancia_km: 5, esforco: null, notas: null },
    { chave: 3, acao: 'estudo', materia_id: null, materia: null, assunto: 'Química', data: HOJE, minutos: 40 },
    { chave: 4, acao: 'meta', meta_id: META.id, titulo: META.titulo, modo: 'somar', valor: 1, de: 9, para: 10 },
  ], { origem: 'telegram' });

  const comeca = trecho => sql.filter(([s]) => s.startsWith(trecho));
  assert.equal(comeca('insert into listas_tarefas').length, 1);
  const [, paramsTarefa] = comeca('insert into tarefas')[0];
  assert.ok(paramsTarefa.includes('l-nova') && paramsTarefa.includes('telegram'));
  assert.equal(comeca('insert into atividades_tarefas').length, 1);
  assert.deepEqual(comeca('insert into compromissos')[0][1], ['u', 'Dentista', null, '2026-12-26', '14:00', 'nao', null]);
  assert.equal(comeca('insert into treinos').length, 1);
  assert.equal(comeca('insert into sessoes_estudo').length, 1);
  assert.deepEqual(comeca('update metas set atual')[0][1], [META.id, 'u', 11]);   // 10 agora + 1
  assert.deepEqual([feitas[4].de, feitas[4].para], [10, 11]);
});

test('meta que passou a ter fonte (ou virou OKR) não aceita número à mão: 409', async () => {
  const { cliente } = clienteFalso({ meta: { atual: 9, formato: 'personalizado', fonte: { tipo: 'estudos' }, estado: 'ativa' } });
  await assert.rejects(gravarAcoes(cliente, 'u', [{ chave: 0, acao: 'meta', meta_id: META.id, titulo: 'X', modo: 'somar', valor: 1 }]),
    e => e.statusCode === 409 && e.codigo === 'meta_indisponivel');
});

test('cartão misto: lança e grava a ação guardada (o app só manda o marcado)', async () => {
  const proposta = {
    estado: 'aberta',
    itens: [
      { chave: 0, data: '2026-12-22', descricao: 'Academia', valor: 80, tipo: 'saida', categoria: '', status: 'pago', marcado: true },
      { chave: 1, acao: 'compromisso', titulo: 'Dentista', data: '2026-12-26', hora: null, local: null, repetir: 'nao', lembrete: null, marcado: true },
    ],
  };
  const { sql, pool } = clienteFalso({ proposta });
  const r = await lancarProposta({
    pool, userId: 'u', mensagemId: '00000000-0000-0000-0000-000000000001',
    itens: [{ ...proposta.itens[0] }, { chave: 1, acao: 'compromisso', titulo: 'Outro título', marcado: true }],
  });
  assert.equal(r.lancados, 2);
  assert.equal(sql.find(([s]) => s.startsWith('insert into compromissos'))[1][1], 'Dentista');
  assert.ok(sql.some(([s]) => s.startsWith('insert into transacoes')));
});

test('Telegram: cartão com ações vira "Confirmar" e a confirmação diz o que entrou', () => {
  const itens = [
    { chave: 0, data: '2026-12-22', descricao: 'Academia', valor: 80, tipo: 'saida', categoria: '', status: 'pago', marcado: true },
    { chave: 1, acao: 'treino', tipo: 'forca', nome: 'Musculação', data: '2026-12-22', duracao_min: 60, marcado: true },
  ];
  const { html, botoes } = montarResumo({ id: 'm', texto: 'Confere:', proposta: { estado: 'aberta', itens } });
  assert.match(html, /1 lançamento e 1 treino/);
  assert.match(html, /💪 <b>Musculação<\/b> · 60 min/);
  assert.equal(botoes[0][0].text, '✅ Confirmar 2');
  assert.match(confirmacaoLancado([itens[1]]), /Treino registrado: <b>Musculação<\/b> · 60 min/);
  assert.match(confirmacaoLancado(itens), /1 lançamento e 1 treino/);
});

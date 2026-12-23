import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirApp } from '../src/app.js';
import { COOKIE_SESSAO } from '../src/rotas/auth.js';
import { COOKIE_TESTE, sessoesFalsas } from './apoio.js';
import {
  periodoDe, andarPeriodo, intervaloDoPeriodo, rotuloDoPeriodo, progressoDaMeta,
  segundaDe, revisaoDaVez, situacaoDaRevisao, rotuloDaRevisao,
} from '../src/compartilhado/metas.js';

/* Metas: regras compartilhadas e rotas, com banco falso em memória.
   Rode com: cd backend && node --test "test/*.test.js" */

const ID_ALHEIA = '00000000-0000-4000-8000-999999999999';

/* ---------- Regras ---------- */

test('horizontes: período da data, andar para os lados e rótulos', () => {
  assert.equal(periodoDe('trimestre', '2026-12-22'), '2026-T4');
  assert.equal(periodoDe('mes', '2026-02-03'), '2026-02');
  assert.equal(periodoDe('personalizado', '2026-02-03'), null);
  assert.equal(andarPeriodo('trimestre', '2026-T4', 1), '2027-T1');
  assert.equal(andarPeriodo('mes', '2026-01', -1), '2025-12');
  assert.deepEqual(intervaloDoPeriodo('trimestre', '2028-T1'), ['2028-01-01', '2028-03-31']);
  assert.deepEqual(intervaloDoPeriodo('mes', '2028-02'), ['2028-02-01', '2028-02-29']);
  assert.equal(rotuloDoPeriodo('trimestre', '2026-T4'), '4º trimestre de 2026');
  assert.equal(rotuloDoPeriodo('mes', '2026-12'), 'dezembro de 2026');
});

test('progresso: alvo simples e OKR pela média, cada resultado no máximo 100%', () => {
  assert.equal(progressoDaMeta({ formato: 'personalizado', atual: 3, alvo: 12 }), 25);
  assert.equal(progressoDaMeta({ formato: 'smart', atual: 50, alvo: 10 }), 100);
  assert.equal(progressoDaMeta({ formato: 'okr', resultados: [{ atual: 20, alvo: 10 }, { atual: 0, alvo: 4 }] }), 50);
  assert.equal(progressoDaMeta({ formato: 'okr', resultados: [] }), 0);
});

test('revisões: só a da vez, sem fila, e adiar vence no dia marcado', () => {
  assert.equal(segundaDe('2026-12-20'), '2026-12-14');     // domingo
  assert.equal(segundaDe('2026-12-22'), '2026-12-21');     // terça
  // Domingo: a da semana fica pendente no próprio domingo.
  assert.deepEqual(revisaoDaVez('semana', { dia_semana: 0 }, '2026-12-22'), { tipo: 'semana', periodo: '2026-12-14', desde: '2026-12-20' });
  assert.deepEqual(revisaoDaVez('semana', { dia_semana: 0 }, '2026-12-27'), { tipo: 'semana', periodo: '2026-12-21', desde: '2026-12-27' });
  // Segunda: a da semana passada vale a partir da segunda seguinte.
  assert.equal(revisaoDaVez('semana', { dia_semana: 1 }, '2026-12-21').periodo, '2026-12-14');
  // Mês: último dia, ou dia 5 do mês seguinte.
  assert.equal(revisaoDaVez('mes', { dia_mes: 'ultimo' }, '2026-12-22').periodo, '2026-11');
  assert.equal(revisaoDaVez('mes', { dia_mes: 'ultimo' }, '2026-12-31').periodo, '2026-12');
  assert.equal(revisaoDaVez('mes', { dia_mes: '5' }, '2026-12-04').periodo, '2026-10');

  const daVez = { tipo: 'semana', periodo: '2026-12-14' };
  assert.equal(situacaoDaRevisao(daVez, [], '2026-12-22'), 'pendente');
  const adiada = { tipo: 'semana', periodo: '2026-12-14', estado: 'adiada', adiada_ate: '2026-12-23', respostas: {} };
  assert.equal(situacaoDaRevisao(daVez, [adiada], '2026-12-22'), 'adiada');
  assert.equal(situacaoDaRevisao(daVez, [adiada], '2026-12-23'), 'pendente');
  assert.equal(situacaoDaRevisao(daVez, [{ ...adiada, respostas: { andou: 'x' } }], '2026-12-23'), 'rascunho');
  assert.equal(rotuloDaRevisao('semana', '2026-12-28'), 'Semana de 28/12 a 3/01');
  assert.equal(rotuloDaRevisao('mes', '2026-11'), 'Novembro de 2026');
});

/* ---------- Banco falso ---------- */

function bancoFalso({ valorFonte = 7 } = {}) {
  const t = { metas: [], metas_resultados: [], metas_marcos: [], metas_atividades: [] };
  const sql = [];
  let n = 0;
  const novoId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const PADRAO = {
    metas: () => ({ formato: 'personalizado', atual: 0, alvo: null, unidade: null, dinheiro: false, fonte: null, estado: 'ativa', inicio: '2026-12-01', criado_em: new Date() }),
    metas_resultados: () => ({ atual: 0, fonte: null, titulo: null, criado_em: new Date() }),
  };
  const inserir = (tabela, s, p) => {
    const colunas = s.slice(s.indexOf('(') + 1, s.indexOf(')')).split(', ');
    const tuplas = s.slice(s.indexOf(' values ') + 8, s.indexOf(' returning')).split('), (').map(x => x.replace(/^\(|\)$/g, '').split(', '));
    const linhas = tuplas.map((partes) => {
      const linha = { id: novoId(), ...(PADRAO[tabela]?.() ?? {}) };
      colunas.forEach((c, i) => { if (partes[i] !== 'default') linha[c] = p[Number(partes[i].slice(1)) - 1]; });
      t[tabela].push(linha);
      return linha;
    });
    return { rows: linhas };
  };
  const query = async (texto, p = []) => {
    const s = texto.replace(/\s+/g, ' ').trim();
    sql.push([s, p]);
    if (['begin', 'commit', 'rollback'].includes(s) || s.startsWith('select pg_advisory_xact_lock')) return { rows: [] };
    if (s.startsWith('select count(*) filter')) {
      const minhas = t.metas.filter(m => m.user_id === p[0]);
      return { rows: [{ abertas: minhas.filter(m => ['ativa', 'pausada'].includes(m.estado)).length, total: minhas.length }] };
    }
    for (const tabela of ['metas_resultados', 'metas_marcos', 'metas_atividades', 'metas']) {
      if (s.startsWith(`insert into ${tabela} (meta_id, user_id, tipo, dados)`)) {
        t.metas_atividades.push({ meta_id: p[0], user_id: p[1], tipo: p[2], dados: p[3] });
        return { rows: [] };
      }
      if (s.startsWith(`insert into ${tabela} (`) && s.includes(' returning *')) return inserir(tabela, s, p);
    }
    if (s.startsWith('insert into metas_marcos')) {
      t.metas_marcos.push({ id: novoId(), meta_id: p[0], user_id: p[1], titulo: p[2], ordem: p[3], concluido_em: null });
      return { rows: [] };
    }
    if (s.startsWith('select * from metas where user_id = $1')) {
      return { rows: t.metas.filter(m => m.user_id === p[0] && (p.length < 2 || m.id === p[1])) };
    }
    if (s.startsWith('select * from metas_resultados where user_id = $1') || s.startsWith('select * from metas_marcos where user_id = $1')) {
      const tabela = s.includes('metas_resultados') ? 'metas_resultados' : 'metas_marcos';
      return { rows: t[tabela].filter(x => x.user_id === p[0] && (p.length < 2 || x.meta_id === p[1])) };
    }
    if (s.startsWith('select * from metas where id = $1 and user_id = $2 for update') || s.startsWith('select id, formato, inicio from metas where id = $1')) {
      return { rows: t.metas.filter(m => m.id === p[0] && m.user_id === p[1]) };
    }
    if (s.startsWith('select id, fonte from metas_resultados')) return { rows: t.metas_resultados.filter(r => r.meta_id === p[0] && r.fonte) };
    if (s.startsWith('select count(*)::int as total, coalesce(max(ordem)')) {
      const tabela = s.includes('metas_resultados') ? 'metas_resultados' : 'metas_marcos';
      const lista = t[tabela].filter(x => x.meta_id === p[0] && x.user_id === p[1]);
      return { rows: [{ total: lista.length, ordem: lista.length + 1 }] };
    }
    if (s.startsWith('select count(*)::int as total from metas_resultados')) {
      return { rows: [{ total: t.metas_resultados.filter(x => x.meta_id === p[0] && x.user_id === p[1]).length }] };
    }
    if (s.startsWith('select * from metas_resultados where id = $1') || s.startsWith('select * from metas_marcos where id = $1')) {
      const tabela = s.includes('metas_resultados') ? 'metas_resultados' : 'metas_marcos';
      return { rows: t[tabela].filter(x => x.id === p[0] && x.meta_id === p[1] && x.user_id === p[2]) };
    }
    if (s.startsWith('update metas set atualizado_em = now()')) return { rows: [] };
    if (s.startsWith('update metas set') || s.startsWith('update metas_resultados set') || s.startsWith('update metas_marcos set')) {
      const tabela = s.split(' ')[1];
      const colunas = s.slice(`update ${tabela} set `.length, s.indexOf(' where')).split(', ').map(c => c.split(' = ')[0]);
      const linha = t[tabela].find(x => x.id === p.at(-2) && x.user_id === p.at(-1));
      if (linha) colunas.forEach((c, i) => { linha[c] = p[i]; });
      return { rows: linha ? [linha] : [], rowCount: linha ? 1 : 0 };
    }
    if (s.startsWith('delete from metas_resultados') || s.startsWith('delete from metas_marcos')) {
      const tabela = s.split(' ')[2];
      const i = t[tabela].findIndex(x => x.id === p[0] && x.meta_id === p[1] && x.user_id === p[2]);
      if (i >= 0) t[tabela].splice(i, 1);
      return { rows: [], rowCount: i >= 0 ? 1 : 0 };
    }
    if (s.startsWith('delete from metas')) {
      const i = t.metas.findIndex(m => m.id === p[0] && m.user_id === p[1]);
      if (i >= 0) t.metas.splice(i, 1);
      return { rows: [], rowCount: i >= 0 ? 1 : 0 };
    }
    if (/^select .* as valor from (tarefas|treinos|sessoes_estudo|transacoes)/.test(s)) return { rows: [{ valor: valorFonte }] };
    return { rows: [] };
  };
  return { t, sql, pool: { query, connect: async () => ({ query, release() {} }) } };
}

async function montar(opcoes) {
  const banco = bancoFalso(opcoes);
  const config = { duracaoSessaoDias: 7, nivelLog: 'silent', cookieSeguro: false, limiteMensalUsd: 0 };
  const app = await construirApp({ config, sessoes: sessoesFalsas(), pool: banco.pool, central: { encerrar: async () => {}, assinar: () => () => {} } });
  await app.ready();
  const cookies = { [COOKIE_SESSAO]: COOKIE_TESTE };
  const pedir = (method, url, payload) => app.inject({ method, url, payload, cookies });
  return { app, ...banco, pedir };
}

/* ---------- Rotas ---------- */

test('metas: cria com o dono da sessão, limpa o texto e anota no histórico', async () => {
  const { app, t, pedir } = await montar();
  const r = await pedir('POST', '/api/v1/metas', { titulo: '  Ler   12 livros ', alvo: 12, unidade: 'livros', horizonte: 'ano', user_id: 'outra' });
  assert.equal(r.statusCode, 201);
  const meta = r.json();
  assert.equal(meta.titulo, 'Ler 12 livros');
  assert.equal(meta.user_id, undefined, 'a resposta não traz o dono');
  assert.equal(t.metas[0].user_id, 'u');
  assert.match(meta.periodo, /^\d{4}$/, 'sem período, vale o ano atual');
  assert.equal(meta.prazo, `${meta.periodo}-12-31`, 'o horizonte sugere o prazo');
  assert.deepEqual(meta.resultados, []);
  assert.equal(t.metas_atividades[0].tipo, 'criou');
  await app.close();
});

test('metas: sem alvo, OKR fora de 2 a 5 e período errado são recusados', async () => {
  const { app, t, pedir } = await montar();
  assert.equal((await pedir('POST', '/api/v1/metas', { titulo: 'Sem alvo' })).json().codigo, 'alvo_vazio');
  const um = await pedir('POST', '/api/v1/metas', { titulo: 'OKR', formato: 'okr', resultados: [{ alvo: 3 }] });
  assert.equal(um.json().codigo, 'resultados_invalidos');
  const seis = await pedir('POST', '/api/v1/metas', { titulo: 'OKR', formato: 'okr', resultados: Array.from({ length: 6 }, () => ({ alvo: 1 })) });
  assert.equal(seis.statusCode, 400);
  const periodo = await pedir('POST', '/api/v1/metas', { titulo: 'X', alvo: 1, horizonte: 'trimestre', periodo: '2026-13' });
  assert.equal(periodo.json().codigo, 'periodo_invalido');
  assert.equal((await pedir('POST', '/api/v1/metas', { titulo: 'X', alvo: 0 })).statusCode, 400);
  assert.equal((await pedir('POST', '/api/v1/metas', { titulo: '   ', alvo: 1 })).statusCode, 400);
  assert.equal(t.metas.length, 0);
  await app.close();
});

test('metas: OKR nasce com os resultados-chave e não fica com menos de 2', async () => {
  const { app, t, pedir } = await montar();
  const r = await pedir('POST', '/api/v1/metas', {
    titulo: 'Ter mais fôlego', formato: 'okr', alvo: 99,
    resultados: [{ titulo: 'Correr 50 km', alvo: 50, unidade: 'km' }, { titulo: 'Treinar 20 vezes', alvo: 20 }],
  });
  assert.equal(r.statusCode, 201);
  const meta = r.json();
  assert.equal(meta.alvo, null, 'OKR não tem alvo próprio');
  assert.equal(meta.resultados.length, 2);
  assert.equal(t.metas_resultados.every(x => x.user_id === 'u' && x.meta_id === meta.id), true);
  const apagar = await pedir('DELETE', `/api/v1/metas/${meta.id}/resultados/${meta.resultados[0].id}`);
  assert.equal(apagar.json().codigo, 'minimo_resultados');

  const kr = meta.resultados[1];
  const at = await pedir('PATCH', `/api/v1/metas/${meta.id}/resultados/${kr.id}`, { atual: 5 });
  assert.equal(at.statusCode, 200);
  assert.equal(at.json().resultados.find(x => x.id === kr.id).atual, 5);
  const nota = t.metas_atividades.find(a => a.tipo === 'atualizou');
  assert.equal(nota.dados.resultado, kr.id);
  assert.equal(progressoDaMeta(at.json()), 13);    // (0/50 + 5/20) / 2
  await app.close();
});

test('metas: atualizar o atual anota de quanto para quanto; com fonte, o número vem calculado', async () => {
  const { app, t, sql, pedir } = await montar({ valorFonte: 9 });
  const meta = (await pedir('POST', '/api/v1/metas', { titulo: 'Treinar 40 vezes', alvo: 40 })).json();
  const at = await pedir('PATCH', `/api/v1/metas/${meta.id}`, { atual: 4 });
  assert.equal(at.json().atual, 4);
  assert.deepEqual(t.metas_atividades.at(-1).dados, { de: 0, para: 4 });

  const ligada = await pedir('PATCH', `/api/v1/metas/${meta.id}`, { fonte: { tipo: 'treinos', tipos: ['corrida'] } });
  assert.equal(ligada.statusCode, 200);
  assert.equal(ligada.json().atual, 9);
  assert.equal(ligada.json().calculado, true);
  assert.deepEqual(t.metas[0].fonte, { tipo: 'treinos', metrica: 'sessoes', tipos: ['corrida'] }, 'guarda a fonte com a medida padrão');
  const [, params] = sql.findLast(([s]) => s.includes('from treinos'));
  assert.equal(params[0], 'u', 'a fonte só lê a própria conta');

  const mao = await pedir('PATCH', `/api/v1/metas/${meta.id}`, { atual: 10 });
  assert.equal(mao.json().codigo, 'meta_com_fonte');
  const medida = await pedir('PATCH', `/api/v1/metas/${meta.id}`, { fonte: { tipo: 'treinos', metrica: 'horas' } });
  assert.equal(medida.json().codigo, 'fonte_invalida');

  // Desligar a fonte: o número fica onde estava.
  const desligada = await pedir('PATCH', `/api/v1/metas/${meta.id}`, { fonte: null });
  assert.equal(desligada.json().atual, 9);
  assert.equal(desligada.json().calculado, false);
  await app.close();
});

test('metas: concluir congela o número da fonte e reabrir respeita o limite', async () => {
  const { app, t, pedir } = await montar({ valorFonte: 3 });
  const meta = (await pedir('POST', '/api/v1/metas', { titulo: 'Estudar 10 h', alvo: 10 })).json();
  await pedir('PATCH', `/api/v1/metas/${meta.id}`, { fonte: { tipo: 'estudos', metrica: 'horas' } });
  const feita = await pedir('PATCH', `/api/v1/metas/${meta.id}`, { estado: 'concluida' });
  assert.equal(feita.json().estado, 'concluida');
  assert.equal(feita.json().calculado, false, 'fechada, não lê mais a fonte');
  assert.equal(t.metas[0].atual, 3);
  assert.ok(t.metas[0].fechada_em instanceof Date);

  for (let i = 0; i < 100; i++) t.metas.push({ id: `m${i}`, user_id: 'u', estado: 'ativa' });
  const reabrir = await pedir('PATCH', `/api/v1/metas/${meta.id}`, { estado: 'ativa' });
  assert.equal(reabrir.statusCode, 409);
  assert.equal(reabrir.json().codigo, 'limite_metas');
  const nova = await pedir('POST', '/api/v1/metas', { titulo: 'Mais uma', alvo: 1 });
  assert.equal(nova.json().codigo, 'limite_metas');
  await app.close();
});

test('metas: meta de outra conta some como se não existisse', async () => {
  const { app, t, pedir } = await montar();
  t.metas.push({ id: ID_ALHEIA, user_id: 'outra', titulo: 'Alheia', formato: 'personalizado', alvo: 1, atual: 0, estado: 'ativa', inicio: '2026-01-01' });
  assert.equal((await pedir('PATCH', `/api/v1/metas/${ID_ALHEIA}`, { titulo: 'Minha' })).statusCode, 404);
  assert.equal((await pedir('DELETE', `/api/v1/metas/${ID_ALHEIA}`)).statusCode, 404);
  assert.equal((await pedir('POST', `/api/v1/metas/${ID_ALHEIA}/marcos`, { titulo: 'X' })).statusCode, 404);
  assert.equal((await pedir('GET', '/api/v1/metas')).json().length, 0);
  assert.equal(t.metas[0].titulo, 'Alheia');
  await app.close();
});

test('metas: marcos entram em ordem, marcam concluído e anotam no histórico', async () => {
  const { app, t, pedir } = await montar();
  const meta = (await pedir('POST', '/api/v1/metas', { titulo: 'Mudar de casa', alvo: 1 })).json();
  const r = await pedir('POST', `/api/v1/metas/${meta.id}/marcos`, { titulo: ' Juntar  a entrada ' });
  assert.equal(r.statusCode, 201);
  const marco = r.json().marcos[0];
  assert.equal(marco.titulo, 'Juntar a entrada');
  const feito = await pedir('PATCH', `/api/v1/metas/${meta.id}/marcos/${marco.id}`, { concluido: true });
  assert.ok(feito.json().marcos[0].concluido_em);
  assert.equal(t.metas_atividades.at(-1).tipo, 'marco');
  assert.equal((await pedir('DELETE', `/api/v1/metas/${meta.id}/marcos/${marco.id}`)).json().marcos.length, 0);
  await app.close();
});

test('roda da vida e revisões: notas de 1 a 10, período certo e adiar com data', async () => {
  const { app, pedir } = await montar();
  assert.equal((await pedir('PUT', '/api/v1/roda-da-vida/2026-12-01', { notas: { saude: 11 } })).statusCode, 400);
  assert.equal((await pedir('PUT', '/api/v1/roda-da-vida/2026-12-01', { notas: { outra: 5 } })).statusCode, 400);
  assert.equal((await pedir('PUT', '/api/v1/roda-da-vida/2999-01-01', { notas: { saude: 5 } })).json().codigo, 'data_invalida');
  assert.equal((await pedir('PUT', '/api/v1/revisoes-metas/semana/2026-12-15', { estado: 'feita' })).json().codigo, 'periodo_invalido');
  assert.equal((await pedir('PUT', '/api/v1/revisoes-metas/mes/2026-13', { estado: 'feita' })).json().codigo, 'periodo_invalido');
  assert.equal((await pedir('PUT', '/api/v1/revisoes-metas/semana/2026-12-14', { estado: 'adiada' })).json().codigo, 'dados_invalidos');
  assert.equal((await pedir('PUT', '/api/v1/revisoes-metas/semana/2026-12-14', { estado: 'feita' })).statusCode, 200);
  await app.close();
});

test('preferências: não deixa esconder todas as áreas', async () => {
  const { app, pedir } = await montar();
  const todas = Object.fromEntries(['carreira', 'financas', 'saude', 'familia', 'relacionamentos', 'desenvolvimento', 'lazer', 'ambiente'].map(k => [k, { oculta: true }]));
  assert.equal((await pedir('PATCH', '/api/v1/preferencias/metas', { areas: todas })).statusCode, 400);
  assert.equal((await pedir('PATCH', '/api/v1/preferencias/metas', { dia_semana: 9 })).statusCode, 400);
  await app.close();
});


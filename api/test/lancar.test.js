import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itensRepetidos } from '../src/assistente/repetidos.js';
import { lancarProposta } from '../src/assistente/lancar.js';

/* Gravar uma proposta no servidor e marcar repetidos. Rode com: cd api && node --test "test/*.test.js" */

const item = (data, valor, extra = {}) => ({ chave: 0, data, descricao: 'Mercado', valor, tipo: 'saida', categoria: 'alimentacao', status: 'pago', marcado: true, ...extra });

test('itensRepetidos desmarca o que já existe (tipo, data e valor)', () => {
  const r = itensRepetidos([item('2026-12-10', 45), item('2026-12-10', 46), { ...item('2026-12-10', 45), tipo: 'entrada' }],
    [{ tipo: 'saida', data: '2026-12-10', valor: 45.001 }]);
  assert.deepEqual(r.map(i => [i.marcado, !!i.duplicado]), [[false, true], [true, false], [true, false]]);
});

/** Banco falso: registra o SQL; `proposta` = o que a mensagem tem. */
function poolFalso(proposta) {
  const sql = [];
  const query = async (texto, p = []) => {
    const s = texto.replace(/\s+/g, ' ').trim();
    sql.push([s, p]);
    if (s.startsWith('select proposta from mensagens')) return { rows: proposta ? [{ proposta }] : [] };
    if (s.startsWith('select tipo from usuarios')) return { rows: [{ tipo: 'pessoal' }] };
    if (s.startsWith('select id, nome from meses')) return { rows: [{ id: 'mes-dez', nome: 'Dezembro 2026' }] };
    if (s.startsWith('insert into meses')) return { rows: [{ id: 'mes-novo' }] };
    if (s.startsWith('update mensagens')) return { rows: [{ id: 'msg', proposta: { estado: 'lancada' } }] };
    return { rows: [], rowCount: 1 };
  };
  return { sql, pool: { query, connect: async () => ({ query, release() {} }) } };
}

test('lançar grava os marcados, cria o mês que falta e fecha a proposta, numa transação', async () => {
  const itens = [item('2026-12-10', 45), item('2099-01-05', 1500, { chave: 1, descricao: 'Aluguel' }), item('2026-12-11', 9, { chave: 2, marcado: false })];
  const { sql, pool } = poolFalso({ estado: 'aberta', itens });
  const r = await lancarProposta({ pool, userId: 'u', mensagemId: '00000000-0000-0000-0000-000000000001', origem: 'telegram' });
  assert.equal(r.lancados, 2);
  assert.equal(r.meses, 2);

  const textos = sql.map(([s]) => s);
  const pos = trecho => textos.findIndex(s => s.startsWith(trecho));
  assert.ok(pos('begin') === 0 && pos('commit') === textos.length - 1);
  assert.match(textos[pos('select proposta from mensagens')], /for update/);
  const meses = sql.filter(([s]) => s.startsWith('insert into meses'));
  assert.equal(meses.length, 1);
  assert.ok(meses[0][1].includes('Janeiro 2099'));
  const [insTrans, params] = sql.find(([s]) => s.startsWith('insert into transacoes'));
  assert.match(insTrans, /values \(.+\), \(.+\)/);                       // 2 linhas, o desmarcado fica fora
  assert.ok(params.includes('pendente') && params.includes('pago'));     // data futura entra pendente
  assert.ok(params.includes('mes-dez') && params.includes('mes-novo'));
  assert.equal(sql.filter(([s]) => s.startsWith('insert into logs')).length, 2);
  assert.match(sql.find(([s]) => s.startsWith('insert into logs'))[1].join(' '), /Telegram/);
  assert.ok(pos('update mensagens') > pos('insert into transacoes'));
});

test('proposta já fechada: 409 e nada gravado', async () => {
  const { sql, pool } = poolFalso({ estado: 'lancada', itens: [item('2026-12-10', 45)] });
  await assert.rejects(lancarProposta({ pool, userId: 'u', mensagemId: '00000000-0000-0000-0000-000000000001' }),
    e => e.statusCode === 409 && e.codigo === 'proposta_fechada');
  assert.ok(!sql.some(([s]) => s.startsWith('insert into transacoes')));
  assert.ok(sql.some(([s]) => s === 'rollback'));
});

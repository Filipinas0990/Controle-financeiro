import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirLimite, registrarUso } from '../src/uso-ia.js';

/* Limite mensal de custo de IA por conta. Rode com: cd api && node --test "test/*.test.js" */

const poolComGasto = total => ({ query: async () => ({ rows: [{ total }] }) });

test('passou do limite do mês: recusa com limite_ia (429)', async () => {
  await assert.rejects(conferirLimite(poolComGasto(3), { limiteMensalUsd: 3 }, 'u'),
    e => e.statusCode === 429 && e.codigo === 'limite_ia' && /renova no dia 1º/.test(e.message));
  await conferirLimite(poolComGasto(2.99), { limiteMensalUsd: 3 }, 'u');
});

test('limite 0 = sem limite', async () => {
  await conferirLimite(poolComGasto(999), { limiteMensalUsd: 0 }, 'u');
});

test('registrarUso grava só custo positivo', async () => {
  const sql = [];
  const pool = { query: async (s, p) => { sql.push([s, p]); return { rows: [] }; } };
  await registrarUso(pool, 'u', 'telegram', 0.0031234567);
  await registrarUso(pool, 'u', 'telegram', 0);
  await registrarUso(pool, 'u', 'telegram', null);
  assert.equal(sql.length, 1);
  assert.match(sql[0][0], /insert into uso_ia/);
  assert.deepEqual(sql[0][1], ['u', 'telegram', 0.003123]);
});

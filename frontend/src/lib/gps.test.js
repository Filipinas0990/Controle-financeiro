import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanciaM, simplificar, linhaParaSalvar, fmtRitmo, gpxDe } from './gps.js';

/* Contas do GPS. */

test('distância: 1 grau de latitude ≈ 111 km', () => {
  assert.ok(Math.abs(distanciaM([0, 0], [1, 0]) - 111_195) < 50);
  assert.equal(distanciaM([-23.5, -46.6], [-23.5, -46.6]), 0);
});

test('simplificar: linha reta vira dois pontos; a curva fica', () => {
  const reta = Array.from({ length: 50 }, (_, i) => [-23.5 + i * 0.0001, -46.6]);
  assert.equal(simplificar(reta).length, 2);
  const curva = [[-23.5, -46.6], [-23.5, -46.599], [-23.499, -46.599]];
  assert.equal(simplificar(curva).length, 3);
});

test('linha para salvar: 5 casas e no máximo 3000 pontos', () => {
  const zigue = Array.from({ length: 8000 }, (_, i) => [-23.5 + i * 0.00005, -46.6 + (i % 2) * 0.0003]);
  const linha = linhaParaSalvar(zigue);
  assert.ok(linha.length <= 3000);
  assert.ok(linha.every(([lat, lon]) => String(lat).split('.')[1].length <= 5 && String(lon).split('.')[1].length <= 5));
});

test('ritmo por km e GPX', () => {
  assert.equal(fmtRitmo(1650, 5000), '5:30');
  assert.equal(fmtRitmo(100, 10), '—');
  const gpx = gpxDe('Corrida <manhã>', [[-23.5, -46.6], [-23.51, -46.61]]);
  assert.match(gpx, /<name>Corrida &lt;manhã&gt;<\/name>/);
  assert.equal(gpx.match(/<trkpt /g).length, 2);
});

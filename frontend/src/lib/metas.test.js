import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  filtrarMetas, ordenarMetas, ritmoDaMeta, faltaDaMeta, proximoPasso, notasAte, pontosDoRadar, revisoesDaVez, revisoesPendentes,
  areasDaRoda, fmtValor, descreverFonte, fontesDe, metasDoContexto,
} from './metas.js';

/* Contas das telas de Metas (funções puras). Rode com: node --test "src/lib/*.test.js" */

const HOJE = '2026-12-22';
let n = 0;
const meta = (campos = {}) => ({
  id: `m${++n}`, titulo: `Meta ${n}`, contexto: 'vida', formato: 'personalizado', alvo: 10, atual: 0, unidade: null, dinheiro: false,
  area: null, horizonte: 'personalizado', periodo: null, prazo: null, inicio: '2026-12-01', estado: 'ativa', fonte: null,
  resultados: [], marcos: [], descricao: null, criado_em: `2026-12-${String(n).padStart(2, '0')}T10:00:00Z`, ...campos,
});

test('filtros: situação, área, horizonte, origem e busca sem acento', () => {
  const lista = [
    meta({ titulo: 'Ler 12 livros', area: 'desenvolvimento', horizonte: 'ano', periodo: '2026' }),
    meta({ titulo: 'Correr 100 km', area: 'saude', fonte: { tipo: 'treinos', metrica: 'km' } }),
    meta({ titulo: 'Reserva', dinheiro: true, estado: 'pausada' }),
    meta({ titulo: 'Fôlego', formato: 'okr', alvo: null, contexto: 'trabalho', resultados: [{ id: 'r1', titulo: 'Natação', alvo: 4, atual: 0, fonte: { tipo: 'treinos' } }] }),
  ];
  assert.equal(filtrarMetas(lista, { estado: 'ativa' }).length, 3);
  assert.deepEqual(filtrarMetas(lista, { area: 'saude' }).map(m => m.titulo), ['Correr 100 km']);
  assert.deepEqual(filtrarMetas(lista, { horizonte: 'ano' }).map(m => m.titulo), ['Ler 12 livros']);
  assert.deepEqual(filtrarMetas(lista, { origem: 'treinos' }).map(m => m.titulo), ['Correr 100 km', 'Fôlego']);
  assert.deepEqual(filtrarMetas(lista, { origem: 'manual' }).map(m => m.titulo), ['Ler 12 livros', 'Reserva']);
  assert.deepEqual(filtrarMetas(lista, { origem: 'dinheiro' }).map(m => m.titulo), ['Reserva']);
  assert.deepEqual(filtrarMetas(lista, { busca: 'folego' }).map(m => m.titulo), ['Fôlego']);
  assert.deepEqual(filtrarMetas(lista, { busca: 'natacao' }).map(m => m.titulo), ['Fôlego'], 'busca também nos resultados-chave');
  assert.equal(metasDoContexto(lista, 'trabalho').length, 1);
  assert.deepEqual(fontesDe(lista[3]), ['treinos']);
});

test('ordem: prazo mais perto primeiro, sem prazo no fim', () => {
  const a = meta({ prazo: '2027-03-01' });
  const b = meta({ prazo: null });
  const c = meta({ prazo: '2026-12-31' });
  assert.deepEqual(ordenarMetas([a, b, c]).map(m => m.id), [c.id, a.id, b.id]);
});

test('ritmo: compara com o que estaria feito num ritmo constante, sem cobrança', () => {
  // 1 a 31/12: no dia 22 passaram 22 de 31 dias, ~71%.
  const base = { inicio: '2026-12-01', prazo: '2026-12-31', alvo: 100 };
  assert.deepEqual(ritmoDaMeta(meta({ ...base, atual: 70 }), HOJE), { tom: 'no_ritmo', texto: 'No ritmo', esperado: 71 });
  assert.equal(ritmoDaMeta(meta({ ...base, atual: 90 }), HOJE).tom, 'adiantada');
  assert.equal(ritmoDaMeta(meta({ ...base, atual: 30 }), HOJE).texto, 'Um pouco atrás');
  assert.equal(ritmoDaMeta(meta({ ...base, atual: 100 }), HOJE).tom, 'feita');
  assert.equal(ritmoDaMeta(meta({ ...base, prazo: '2026-12-20', atual: 10 }), HOJE).tom, 'passou');
  assert.equal(ritmoDaMeta(meta({ atual: 3 }), HOJE).tom, 'sem_prazo');
});

test('falta e próximo passo: por semana até o prazo, marco pendente primeiro', () => {
  const m = meta({ alvo: 12, atual: 2, unidade: 'livros', prazo: '2027-01-11' });   // 21 dias = 3 semanas
  assert.deepEqual(faltaDaMeta(m, HOJE), { falta: 10, porSemana: 10 / 3 });
  assert.match(proximoPasso(m, HOJE), /Faltam 10 livros: cerca de 3,34 livros por semana/);
  assert.equal(proximoPasso({ ...m, marcos: [{ titulo: 'Escolher a lista', concluido_em: null }] }, HOJE), 'Próximo marco: Escolher a lista.');
  assert.match(proximoPasso({ ...m, atual: 12 }, HOJE), /chegou ao alvo/);
  assert.match(proximoPasso({ ...m, estado: 'pausada' }, HOJE), /pausada/);
  assert.equal(proximoPasso({ ...m, estado: 'concluida' }, HOJE), null);
  assert.match(proximoPasso(meta({ alvo: 5000, atual: 1000, dinheiro: true }), HOJE), /Faltam R\$\s?4\.000,00/);
});

test('roda: cada área vale a última nota dada, sem nota começa em 5', () => {
  const fotos = [
    { data: '2026-12-20', notas: { saude: 8 } },
    { data: '2026-11-01', notas: { saude: 4, lazer: 3 } },
  ];
  const agora = notasAte(fotos);
  assert.equal(agora.saude, 8);
  assert.equal(agora.lazer, 3);
  assert.equal(agora.carreira, 5);
  assert.equal(notasAte(fotos, '2026-11-30').saude, 4);
  assert.deepEqual(pontosDoRadar([10, 5, 10, 0], 100).map(p => p.map(v => v + 0)), [[0, -100], [50, 0], [0, 100], [0, 0]]);
  const prefs = { areas: { saude: { nome: 'Corpo' }, lazer: { oculta: true } } };
  const areas = areasDaRoda(prefs);
  assert.equal(areas.length, 7);
  assert.equal(areas.find(a => a.chave === 'saude').nome, 'Corpo');
  assert.equal(areasDaRoda(prefs, { escondidas: true }).length, 8);
});

test('revisões da vez: uma de cada, com a situação gravada', () => {
  const prefs = { dia_semana: 0, dia_mes: 'ultimo' };
  const gravadas = [{ tipo: 'mes', periodo: '2026-11', estado: 'feita', respostas: {} }];
  const daVez = revisoesDaVez(prefs, gravadas, HOJE);
  assert.deepEqual(daVez.map(r => [r.tipo, r.periodo, r.situacao]), [['semana', '2026-12-14', 'pendente'], ['mes', '2026-11', 'feita']]);
  assert.equal(revisoesPendentes(prefs, gravadas, HOJE).length, 1);
});

test('números e fonte por extenso', () => {
  assert.equal(fmtValor(3.5, { unidade: 'km' }), '3,5 km');
  assert.deepEqual([fmtValor(1, { unidade: 'livros' }), fmtValor(1, { unidade: 'vezes' }), fmtValor(1, { unidade: 'km' }), fmtValor(2, { unidade: 'clientes' })],
    ['1 livro', '1 vez', '1 km', '2 clientes']);
  assert.match(fmtValor(2500, { dinheiro: true }), /R\$\s?2\.500,00/);
  const nomes = { tipos: { corrida: 'Corrida', natacao: 'Natação', bicicleta: 'Bicicleta' }, categorias: { mercado: 'Mercado' } };
  assert.equal(descreverFonte({ tipo: 'treinos', metrica: 'km', tipos: ['corrida'] }, nomes), 'Treinos · Corrida · km');
  assert.equal(descreverFonte({ tipo: 'treinos', metrica: 'sessoes', tipos: ['corrida', 'natacao', 'bicicleta'] }, nomes), 'Treinos · Corrida, Natação +1');
  assert.equal(descreverFonte({ tipo: 'financas', metrica: 'valor', movimento: 'saida', categorias: ['mercado'] }, nomes), 'Finanças · saídas · Mercado');
  assert.equal(descreverFonte(null), 'Atualizada por você');
});

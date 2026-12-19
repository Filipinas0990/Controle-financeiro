import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarResumo, escapar } from '../src/telegram/resumo.js';

/* Resumo da proposta que o robô manda. Rode com: cd api && node --test "test/*.test.js" */

const item = (i, extra = {}) => ({ chave: i, data: '2026-12-10', descricao: `Compra ${i}`, valor: 10, tipo: 'saida', categoria: 'alimentacao', status: 'pago', marcado: true, ...extra });
const rotulo = id => ({ alimentacao: 'Alimentação' }[id] ?? 'Sem categoria');
const opcoes = { rotuloCategoria: rotulo, urlApp: 'https://exemplo.com/#/assistente', contas: [] };

test('fatura grande: contagem, "e mais N", repetidos e botão com os marcados', () => {
  const itens = Array.from({ length: 32 }, (_, i) => item(i, i < 3 ? { marcado: false, duplicado: true } : {}));
  const { html, botoes } = montarResumo({ id: 'id-1', texto: 'Achei os lançamentos:', proposta: { estado: 'aberta', aviso: '', itens } }, opcoes);
  assert.match(html, /<b>32 lançamentos<\/b>/);
  assert.match(html, /… e mais 27/);
  assert.match(html, /3 parecem já lançados e ficaram de fora/);
  assert.equal(botoes[0][0].text, '✅ Lançar 29');
  assert.equal(botoes[0][0].callback_data, 'l:id-1');
  assert.equal(botoes[0][1].callback_data, 'd:id-1');
  assert.equal(botoes[1][0].url, 'https://exemplo.com/#/assistente');
});

test('um item: botão "Lançar" sem número', () => {
  const { html, botoes } = montarResumo({ id: 'x', texto: 'Confere?', proposta: { estado: 'aberta', aviso: '', itens: [item(0, { descricao: 'Mercado', valor: 45 })] } }, opcoes);
  assert.match(html, /Mercado · R\$\s?45,00 · Alimentação/);
  assert.equal(botoes[0][0].text, '✅ Lançar');
});

test('texto de fora é escapado (HTML do Telegram)', () => {
  assert.equal(escapar('<script>&'), '&lt;script&gt;&amp;');
  const { html } = montarResumo({ id: 'x', texto: '<b>oi</b>', proposta: { estado: 'aberta', aviso: '', itens: [item(0, { descricao: 'A <i>B</i>' })] } }, opcoes);
  assert.ok(html.includes('&lt;b&gt;oi&lt;/b&gt;'));
  assert.ok(html.includes('A &lt;i&gt;B&lt;/i&gt;'));
});

test('duas contas na conversa: diz onde vai lançar e oferece trocar', () => {
  const contas = [{ userId: 'a', rotulo: 'Pessoal', ativa: true }, { userId: 'b', rotulo: 'Empresa', ativa: false }];
  const { html, botoes } = montarResumo({ id: 'id-9', texto: '', proposta: { estado: 'aberta', aviso: '', itens: [item(0)] } }, { ...opcoes, contas });
  assert.match(html, /Lançar em: <b>Pessoal<\/b>/);
  assert.ok(botoes.flat().some(b => b.callback_data === 't:id-9' && /Empresa/.test(b.text)));
});

test('sem proposta: só o texto, sem botões', () => {
  const r = montarResumo({ id: 'x', texto: 'Por enquanto só ajudo a lançar.', proposta: null }, opcoes);
  assert.equal(r.html, 'Por enquanto só ajudo a lançar.');
  assert.deepEqual(r.botoes, []);
});

test("com 3 contas, o botão Trocar nomeia a conta seguinte (a mesma que o robô usa)", () => {
  const contas = [{ userId: "a", rotulo: "Pessoal", ativa: false }, { userId: "b", rotulo: "Empresa", ativa: true }, { userId: "c", rotulo: "Loja", ativa: false }];
  const { botoes } = montarResumo({ id: "id-3", texto: "", proposta: { estado: "aberta", aviso: "", itens: [item(0)] } }, { ...opcoes, contas });
  assert.ok(botoes.flat().some(b => b.callback_data === "t:id-3" && b.text.includes("Loja")), JSON.stringify(botoes));
});

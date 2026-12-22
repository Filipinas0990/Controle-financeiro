import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarRobo } from '../src/telegram/robo.js';
import { cifrar } from '../src/cifra.js';

const CIFRA = 'ab'.repeat(32);   // CHAVE_CIFRA de teste

/* O robô do Telegram com Telegram, assistente e banco falsos. Rode com: cd api && node --test "test/*.test.js" */

const ID = '00000000-0000-0000-0000-000000000001';
const conta = (userId, ativo, tipo = 'pessoal') => ({ user_id: userId, ativo, tipo, nome: 'Filipe' });
const mensagem = extra => ({ message: { message_id: 3, chat: { id: 1, type: 'private' }, from: { first_name: 'Filipe', username: 'filipe' }, ...extra } });
const botao = data => ({ callback_query: { id: 'cb1', data, message: { chat: { id: 1 }, message_id: 5 } } });
const erro = (statusCode, codigo, msg = 'x') => Object.assign(new Error(msg), { statusCode, codigo });

function montar({ contas = [], codigo = null, dono = null, erroResponder = null, erroLancar = null, refAnterior = null, quebrar = false, pendencia = null, textoResposta = 'Confere?', semCartao = false } = {}) {
  const enviados = [];
  const respostasBotao = [];
  const editados = [];
  const chamadas = [];
  const lancamentos = [];
  const sql = [];
  const telegram = {
    enviar: async (chat, html, botoes) => { enviados.push({ chat, html, botoes }); return { message_id: 99 }; },
    editar: async (chat, msg, html) => { editados.push(html); },
    responderBotao: async (id, texto) => { respostasBotao.push(texto ?? ''); },
    apagar: async () => {},
    digitando: async () => {},
    baixar: async () => Buffer.from('x'),
  };
  const responder = async (args) => {
    chamadas.push(args);
    if (erroResponder) throw erroResponder;
    return {
      conversa: { id: 'c' },
      mensagens: [{ id: 'p' }, semCartao ? { id: ID, texto: textoResposta, proposta: null } : { id: ID, texto: textoResposta, proposta: { estado: 'aberta', aviso: '', itens: [{ chave: 0, data: '2026-12-10', descricao: 'Mercado', valor: 45, tipo: 'saida', categoria: 'alimentacao', status: 'pago', marcado: true }] } }],
      substituida: null,
    };
  };
  const lancarProposta = async (args) => { lancamentos.push(args); if (erroLancar) throw erroLancar; return { lancados: 1, meses: 1 }; };
  const query = async (texto, p = []) => {
    const s = texto.replace(/\s+/g, ' ').trim();
    sql.push([s, p]);
    if (s.includes('from telegram_vinculos v')) { if (quebrar) throw new Error('banco fora'); return { rows: contas }; }
    if (s.startsWith('delete from telegram_codigos')) return { rows: codigo ? [{ user_id: codigo }] : [] };
    if (s.startsWith('select tipo, nome from usuarios')) return { rows: [{ tipo: 'pessoal', nome: 'Filipe' }] };
    if (s.startsWith('select ia_chave, ia_provedor')) return { rows: [{ ia_chave: cifrar(CIFRA, 'xai-falsa', p[0]), ia_provedor: 'xai', ia_modelo: 'grok-4.3', ia_recursos: null }] };
    if (s.includes('count(*)')) return { rows: [{ total: 0 }] };
    if (s.includes('from telegram_pendencias')) return { rows: pendencia ? [pendencia] : [], rowCount: pendencia ? 1 : 0 };
    if (s.startsWith('select user_id from mensagens')) return { rows: dono ? [{ user_id: dono }] : [] };
    if (s.startsWith('select telegram, texto from mensagens')) return { rows: refAnterior ? [refAnterior] : [] };
    if (s.startsWith('update mensagens')) return { rows: [{ id: ID }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  };
  const robo = criarRobo({
    pool: { query, connect: async () => ({ query, release() {} }) },
    config: { sttUsdHora: 0.1, chaveCifra: CIFRA },
    log: { info() {}, warn() {}, error() {} },
    telegram, responder, lancarProposta,
    categoriasParaIa: async () => ({ contexto: 'pessoal', saida: [{ id: 'alimentacao', rotulo: 'Alimentação' }], entrada: [] }),
    urlApp: 'https://exemplo.com/#/assistente',
  });
  return { robo, enviados, respostasBotao, editados, chamadas, lancamentos, sql };
}

test('conversa não conectada: pede para conectar pelo app e não chama a IA', async () => {
  const t = montar();
  await t.robo.tratar(mensagem({ text: 'gastei 45' }));
  assert.match(t.enviados[0].html, /Conecte pelo app/);
  assert.equal(t.chamadas.length, 0);
});

test('/start com código válido conecta a conta', async () => {
  const t = montar({ codigo: 'u1' });
  await t.robo.tratar(mensagem({ text: '/start abcdefghijklmnopqrstuvwx' }));
  assert.ok(t.sql.some(([s]) => s.startsWith('insert into telegram_vinculos')));
  assert.match(t.enviados.at(-1).html, /Pronto/);
});

test('texto de conversa conectada vai ao assistente da conta ativa e volta com botões', async () => {
  const t = montar({ contas: [conta('u1', true)] });
  await t.robo.tratar(mensagem({ text: 'gastei 45 no mercado' }));
  assert.equal(t.chamadas[0].userId, 'u1');
  assert.equal(t.chamadas[0].origem, 'telegram');
  assert.equal(t.chamadas[0].texto, 'gastei 45 no mercado');
  assert.equal(t.enviados.at(-1).botoes[0][0].callback_data, `l:${ID}`);
});

test('botão de um cartão de outra conta: recusa e não lança', async () => {
  const t = montar({ contas: [conta('u1', true)], dono: null });
  await t.robo.tratar(botao(`l:${ID}`));
  assert.match(t.respostasBotao[0], /não é/);
  assert.equal(t.lancamentos.length, 0);
});

test('botão de cartão já fechado: avisa que já foi', async () => {
  const t = montar({ contas: [conta('u1', true)], dono: 'u1', erroLancar: erro(409, 'proposta_fechada') });
  await t.robo.tratar(botao(`l:${ID}`));
  assert.match(t.respostasBotao[0], /já foi/);
});

test('lançar pelo botão edita a mensagem', async () => {
  const t = montar({ contas: [conta('u1', true)], dono: 'u1' });
  await t.robo.tratar(botao(`l:${ID}`));
  assert.equal(t.lancamentos[0].userId, 'u1');
  assert.equal(t.lancamentos[0].origem, 'telegram');
  assert.match(t.editados.at(-1), /^✅ .*1 lançamento/);   // frase sorteada (sem IA), com o que entrou
});

test('limite mensal de IA: o robô repassa o aviso', async () => {
  const t = montar({ contas: [conta('u1', true)], erroResponder: erro(429, 'limite_ia', 'O limite de uso da IA deste mês acabou. Ele renova no dia 1º.') });
  await t.robo.tratar(mensagem({ text: 'gastei 45' }));
  assert.match(t.enviados.at(-1).html, /limite de uso da IA/);
});

test('imagem mandada como arquivo acima de 4 MB: pede para mandar como foto', async () => {
  const t = montar({ contas: [conta('u1', true)] });
  await t.robo.tratar(mensagem({ document: { file_id: 'f', mime_type: 'image/png', file_name: 'a.png', file_size: 6_000_000 } }));
  assert.match(t.enviados.at(-1).html, /como foto/);
  assert.equal(t.chamadas.length, 0);
});

test('trocar de conta: descarta o cartão, troca a ativa e refaz na outra conta', async () => {
  const t = montar({
    contas: [conta('u1', true), conta('u2', false, 'empresa')], dono: 'u1',
    refAnterior: { telegram: { texto: 'vendi 150 no pix' }, texto: 'vendi 150 no pix' },
  });
  await t.robo.tratar(botao(`t:${ID}`));
  assert.ok(t.sql.some(([s]) => s.startsWith('update mensagens') && s.includes('descartada')));
  assert.ok(t.sql.some(([s, p]) => s.startsWith('update telegram_vinculos set ativo = true') && p.includes('u2')));
  assert.equal(t.chamadas[0].userId, 'u2');
  assert.equal(t.chamadas[0].texto, 'vendi 150 no pix');
});

test("erro fora da leitura (banco fora): a pessoa recebe resposta, e o botão é respondido", async () => {
  const t1 = montar({ quebrar: true });
  await t1.robo.tratar(mensagem({ text: "gastei 45" }));
  assert.match(t1.enviados.at(-1)?.html ?? "", /Não consegui agora/);
  const t2 = montar({ quebrar: true });
  await t2.robo.tratar(botao(`l:${ID}`));
  assert.equal(t2.respostasBotao.length, 1);
});

test("/start troca a conta ativa numa transação", async () => {
  const t = montar({ codigo: "u1" });
  await t.robo.tratar(mensagem({ text: "/start abcdefghijklmnopqrstuvwx" }));
  const textos = t.sql.map(([s]) => s);
  const ini = textos.indexOf("begin");
  const fim = textos.indexOf("commit");
  const desliga = textos.findIndex(s => s.startsWith("update telegram_vinculos set ativo = false"));
  const grava = textos.findIndex(s => s.startsWith("insert into telegram_vinculos"));
  assert.ok(ini >= 0 && ini < desliga && desliga < grava && grava < fim, JSON.stringify(textos));
});

test("resposta longa (áudio de minutos) cabe no limite de 4096 do Telegram", async () => {
  const t = montar({ contas: [conta("u1", true)], textoResposta: "x".repeat(5000) });
  await t.robo.tratar(mensagem({ text: "gastei 45" }));
  assert.ok(t.enviados.at(-1).html.length <= 4096, String(t.enviados.at(-1).html.length));
});

test("/cancelar desiste do PDF que esperava a senha", async () => {
  const t = montar({ contas: [conta("u1", true)], pendencia: { chat_id: 1, file_id: "f", nome: "fatura.pdf", texto: "" } });
  await t.robo.tratar(mensagem({ text: "/cancelar" }));
  assert.ok(t.sql.some(([s]) => s.startsWith("delete from telegram_pendencias")));
  assert.match(t.enviados.at(-1).html, /[Cc]ancel/);
});

test("com 3 contas, \"Trocar\" refaz na conta seguinte à do cartão", async () => {
  const t = montar({ contas: [conta("u1", false), conta("u2", true, "empresa"), conta("u3", false)], dono: "u2",
    refAnterior: { telegram: { texto: "vendi 150" }, texto: "vendi 150" } });
  await t.robo.tratar(botao(`t:${ID}`));
  assert.equal(t.chamadas[0].userId, "u3");
});

test("resposta do consultor (sem cartão) pode ter até ~3000 caracteres; com cartão continua curta", async () => {
  const sem = montar({ contas: [conta("u1", true)], textoResposta: "x".repeat(3500), semCartao: true });
  await sem.robo.tratar(mensagem({ text: "quanto gastei?" }));
  const tamanho = sem.enviados.at(-1).html.length;
  assert.ok(tamanho >= 2990 && tamanho <= 3001, String(tamanho));
  const com = montar({ contas: [conta("u1", true)], textoResposta: "x".repeat(3500) });
  await com.robo.tratar(mensagem({ text: "gastei 45" }));
  assert.ok(com.enviados.at(-1).html.length < 2000);
});

import bcrypt from 'bcryptjs';
import { erroHttp, SENHA_MINIMA, TEXTO } from '../util.js';
import { cifrar, decifrar } from '../cifra.js';
import { PROVEDORES, listarModelos, modeloSugerido, provedoresPublicos, recursosPadrao } from '../provedores-ia.js';
import { verificarTokenClaudeCli } from '../ia-claude-cli.js';
import { usoDoMes, tokensDoMes, salvarCotaIa } from '../uso-ia.js';
import { AREAS } from '../compartilhado/areas.js';
import { emTransacao } from '../banco.js';
import { exigirSenha } from '../senha.js';
import { aparelhoDe, gravarCookie } from './auth.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/conta: configurações da própria conta
 *
 *  GET    /conta               nome, username, e-mail, tipo e situação da IA
 *  PATCH  /conta               nome, username e/ou e-mail (trocar o e-mail pede a senha atual)
 *  PUT    /conta/senha         troca a senha (pede a atual) e derruba os outros aparelhos
 *  PUT    /conta/menu          áreas que saem do menu → { ocultas: ['treinos', …] }
 *  POST   /conta/ia/verificacao  confere a chave no provedor → { modelos, sugerido }
 *                                (POST porque a chave vai no corpo, nunca na URL)
 *  PUT    /conta/ia            escolhe provedor e modelo (cadastrar a chave pede a senha)
 *  DELETE /conta/ia            tira a IA da conta
 *
 *  A chave nunca volta: a resposta diz só se há chave e os 4 últimos
 *  caracteres. Ela também nunca vai para o log.
 * ------------------------------------------------------------------ */

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHAVE_FORMATO = /^[A-Za-z0-9_.:-]{16,500}$/;
const USERNAME = /^[a-z0-9_.]{3,30}$/;

export async function rotasConta(app, { config }) {
  app.addHook('onRequest', app.autenticar);

  async function resumo(userId) {
    const { rows: [u] } = await app.pool.query(
      `select id, email, nome, username, tipo, ia_chave is not null as ia, ia_chave_final, ia_provedor, ia_modelo, ia_recursos, ia_cota, areas_ocultas
         from usuarios where id = $1`, [userId]);
    if (!u) throw erroHttp(401, 'Sua sessão expirou. Entre de novo.', 'sem_sessao');
    const provedor = PROVEDORES[u.ia_provedor] ? u.ia_provedor : 'xai';   // chaves antigas eram da xAI
    const modo = u.ia ? (PROVEDORES[provedor].modo ?? 'chave') : null;
    return {
      usuario: {
        id: u.id, email: u.email, nome: u.nome, username: u.username ?? null, tipo: u.tipo, ia: u.ia,
        areas_ocultas: u.areas_ocultas ?? null,
      },
      ia: {
        temChave:  u.ia,
        provedor:  u.ia ? provedor : null,
        modo,
        modelo:    u.ia ? (u.ia_modelo || (provedor === 'xai' ? config.xaiModelo : null)) : null,
        final:     u.ia ? u.ia_chave_final : null,
        leImagem:  { ...recursosPadrao(provedor), ...(u.ia_recursos ?? {}) }.imagem,
        gastoUsd:  await usoDoMes(app.pool, userId),
        limiteUsd: modo === 'cli' ? 0 : (Number(config.limiteMensalUsd) || 0),
        tokensMes: await tokensDoMes(app.pool, userId),
        cota:      modo === 'cli' ? (u.ia_cota ?? null) : null,
      },
      provedores: provedoresPublicos(),
    };
  }

  app.get('/conta', async request => resumo(request.user.sub));

  app.patch('/conta', {
    config: { rateLimit: { max: 20, timeWindow: '15 minutes' } },
    schema: {
      body: {
        type: 'object',
        minProperties: 1,
        additionalProperties: false,
        properties: {
          nome:        TEXTO(80),
          username:    { type: ['string', 'null'], maxLength: 40 },
          email:       { type: 'string', minLength: 3, maxLength: 200 },
          senha_atual: { type: 'string', maxLength: 200 },
        },
      },
    },
  }, async request => {
    const userId = request.user.sub;
    const campos = {};

    if (request.body.nome !== undefined) {
      const nome = request.body.nome.replace(/\s+/g, ' ').trim();
      if (!nome) throw erroHttp(400, 'Informe o nome.', 'nome_vazio');
      campos.nome = nome;
    }

    if (request.body.username !== undefined) {
      // "@Filipe.O " → "filipe.o"; vazio tira o username.
      const username = (request.body.username ?? '').trim().replace(/^@/, '').toLowerCase() || null;
      if (username && !USERNAME.test(username)) {
        throw erroHttp(400, 'O username vai de 3 a 30 caracteres: letras sem acento, números, ponto ou _.', 'username_invalido');
      }
      campos.username = username;
    }

    if (request.body.email !== undefined) {
      const email = request.body.email.trim().toLowerCase();
      if (!EMAIL_VALIDO.test(email)) throw erroHttp(400, 'Informe um e-mail válido.', 'email_invalido');
      const { rows: [atual] } = await app.pool.query('select email, senha_hash from usuarios where id = $1', [userId]);
      if (!atual) throw erroHttp(401, 'Sua sessão expirou. Entre de novo.', 'sem_sessao');
      if (email !== atual.email) {
        // O e-mail é o login: trocar pede a senha atual.
        const confere = request.body.senha_atual && await bcrypt.compare(request.body.senha_atual, atual.senha_hash);
        if (!confere) throw erroHttp(403, 'Senha atual incorreta. Ela é pedida para trocar o e-mail.', 'senha_incorreta');
        campos.email = email;
      }
    }

    const colunas = Object.keys(campos);
    if (colunas.length) {
      const sets = colunas.map((c, i) => `${c} = $${i + 1}`).join(', ');
      try {
        await app.pool.query(`update usuarios set ${sets} where id = $${colunas.length + 1}`, [...Object.values(campos), userId]);
      } catch (falha) {
        if (falha.code === '23505' && falha.constraint === 'usuarios_username_unico') {
          throw erroHttp(409, 'Esse username já é de outra conta.', 'username_em_uso');
        }
        if (falha.code === '23505') throw erroHttp(409, 'Já existe uma conta com esse e-mail.', 'email_em_uso');
        throw falha;
      }
    }
    return resumo(userId);
  });

  // Lista inteira das desligadas (vazia = tudo no menu). Também marca que a escolha foi feita.
  app.put('/conta/menu', {
    config: { rateLimit: { max: 60, timeWindow: '15 minutes' } },
    schema: {
      body: {
        type: 'object', required: ['ocultas'], additionalProperties: false,
        properties: { ocultas: { type: 'array', maxItems: 50, uniqueItems: true, items: { type: 'string', enum: Object.keys(AREAS) } } },
      },
    },
  }, async request => {
    const userId = request.user.sub;
    const ordem = Object.keys(AREAS);
    const ocultas = [...request.body.ocultas].sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b));
    await app.pool.query('update usuarios set areas_ocultas = $1 where id = $2', [ocultas, userId]);
    return resumo(userId);
  });

  app.put('/conta/senha', {
    config: { vigia: 'trocar_senha', rateLimit: { max: 10, timeWindow: '15 minutes' } },
    schema: {
      body: {
        type: 'object',
        required: ['senha_atual', 'senha_nova'],
        additionalProperties: false,
        properties: {
          senha_atual: { type: 'string', minLength: 1, maxLength: 200 },
          senha_nova:  { type: 'string', maxLength: 200 },
        },
      },
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    const { senha_atual: atual, senha_nova: nova } = request.body;
    if (nova.length < SENHA_MINIMA) {
      throw erroHttp(400, `A senha nova precisa ter pelo menos ${SENHA_MINIMA} caracteres.`, 'senha_curta');
    }
    const { rows: [conta] } = await app.pool.query('select email, senha_hash from usuarios where id = $1', [userId]);
    if (!conta) throw erroHttp(401, 'Sua sessão expirou. Entre de novo.', 'sem_sessao');
    if (!await bcrypt.compare(atual, conta.senha_hash)) throw erroHttp(403, 'Senha atual incorreta.', 'senha_incorreta');
    if (nova === atual) throw erroHttp(400, 'A senha nova é igual à atual.', 'senha_igual');
    const hash = await bcrypt.hash(nova, 12);
    // Junto com a senha nova, todas as sessões caem; este navegador ganha outra.
    const sessao = await emTransacao(app.pool, async banco => {
      await banco.query('update usuarios set senha_hash = $1 where id = $2', [hash, userId]);
      return app.sessoes.derrubarOutras(banco, userId, aparelhoDe(request));
    });
    gravarCookie(reply, config, sessao);
    request.log.info('Senha trocada');
    return reply.code(204).send();
  });

  /* ---------- IA da conta ---------- */

  const PROVEDOR = { type: 'string', pattern: '^[a-z][a-z0-9_]{1,20}$' };
  const CHAVE = { type: 'string', minLength: 1, maxLength: 500 };
  const MODELO = { type: 'string', pattern: '^[A-Za-z0-9._:/@+-]{1,120}$' };

  function exigirCifra() {
    if (!config.chaveCifra) throw erroHttp(503, 'O servidor ainda não guarda chaves de IA (falta CHAVE_CIFRA no .env).', 'ia_sem_cifra');
  }

  /** A chave nova (conferida no formato) ou a já guardada, se for do mesmo provedor. */
  async function chaveParaUsar(userId, provedor, chaveNova) {
    const p = PROVEDORES[provedor];
    if (!p) throw erroHttp(400, 'Escolha uma IA da lista.', 'provedor_invalido');
    const ehCli = p.modo === 'cli';
    if (chaveNova !== undefined) {
      const chave = chaveNova.trim();
      if (provedor === 'anthropic' && chave.startsWith('sk-ant-oat')) {
        throw erroHttp(400, 'Esse é um token do Claude CLI, não uma chave de API. Escolha "Claude CLI (token)" na lista acima.', 'chave_invalida');
      }
      if (!CHAVE_FORMATO.test(chave) || (p.prefixo && !chave.startsWith(p.prefixo))) {
        throw erroHttp(400, ehCli
          ? `Isso não parece um token do Claude CLI: ele começa com "${p.prefixo}". Gere com "claude setup-token".`
          : p.prefixo
            ? `Isso não parece uma chave da ${p.nome}: ela começa com "${p.prefixo}".`
            : `Isso não parece uma chave da ${p.nome}. Copie a chave inteira, em ${p.painel}.`, 'chave_invalida');
      }
      return { chave, nova: true };
    }
    const { rows: [linha] } = await app.pool.query('select ia_chave, ia_provedor from usuarios where id = $1', [userId]);
    if (!linha?.ia_chave || (linha.ia_provedor ?? 'xai') !== provedor) {
      throw erroHttp(400, ehCli ? 'Cole o token do Claude CLI (gerado com "claude setup-token").' : `Cole a chave da ${p.nome}.`, 'chave_faltando');
    }
    try {
      return { chave: decifrar(config.chaveCifra, linha.ia_chave, userId), nova: false };
    } catch {
      throw erroHttp(409, 'Não consegui abrir a chave guardada. Cole ela de novo.', 'ia_chave_ilegivel');
    }
  }

  // Confere a chave/token no provedor e devolve os modelos (nada é guardado aqui).
  app.post('/conta/ia/verificacao', {
    config: { rateLimit: { max: 30, timeWindow: '15 minutes' } },
    schema: {
      body: { type: 'object', required: ['provedor'], additionalProperties: false, properties: { provedor: PROVEDOR, chave: CHAVE } },
    },
  }, async request => {
    exigirCifra();
    const { provedor } = request.body;
    const { chave, nova } = await chaveParaUsar(request.user.sub, provedor, request.body.chave);
    let cota = null;
    if (provedor === 'claude_cli') {
      const r = await verificarTokenClaudeCli(chave, { claudeCliBin: config.claudeCliBin, log: request.log });
      cota = r.cota;
      if (cota && !nova) await salvarCotaIa(app.pool, request.user.sub, cota);
    }
    const modelos = await listarModelos(provedor, chave, request.log);
    if (!modelos.length) throw erroHttp(409, `A ${PROVEDORES[provedor].nome} não ofereceu nenhum modelo para esta chave.`, 'sem_modelos');
    const ids = modelos.map(m => m.id);
    return { modelos: ids, sugerido: modeloSugerido(provedor, ids, config), ...(cota && { cota }) };
  });

  // Escolhe provedor e modelo; com `chave`, cadastra (ou troca) a chave/token também.
  app.put('/conta/ia', {
    config: { rateLimit: { max: 10, timeWindow: '15 minutes' } },
    schema: {
      body: {
        type: 'object', required: ['provedor', 'modelo'], additionalProperties: false,
        properties: { provedor: PROVEDOR, modelo: MODELO, chave: CHAVE, senha_atual: { type: 'string', maxLength: 200 } },
      },
    },
  }, async request => {
    exigirCifra();
    const userId = request.user.sub;
    const { provedor, modelo } = request.body;
    if (request.body.chave !== undefined) {
      await exigirSenha(app.pool, userId, request.body.senha_atual, 'Senha atual incorreta. Ela é pedida para trocar a chave da IA.');
    }
    const { chave, nova } = await chaveParaUsar(userId, provedor, request.body.chave);
    let cota = null;
    if (provedor === 'claude_cli' && nova) {
      const r = await verificarTokenClaudeCli(chave, { claudeCliBin: config.claudeCliBin, log: request.log });
      cota = r.cota;
    }
    const modelos = await listarModelos(provedor, chave, request.log);
    const escolhido = modelos.find(m => m.id === modelo);
    if (!escolhido) throw erroHttp(400, `A ${PROVEDORES[provedor].nome} não oferece o modelo "${modelo}" para esta chave. Escolha um da lista.`, 'modelo_invalido');

    const recursos = JSON.stringify(escolhido.recursos);
    if (nova) {
      await app.pool.query(
        'update usuarios set ia_chave = $1, ia_chave_final = $2, ia_provedor = $3, ia_modelo = $4, ia_recursos = $5, ia_cota = $6 where id = $7',
        [cifrar(config.chaveCifra, chave, userId), chave.slice(-4), provedor, modelo, recursos, cota && JSON.stringify(cota), userId]);
    } else {
      await app.pool.query('update usuarios set ia_provedor = $1, ia_modelo = $2, ia_recursos = $3 where id = $4',
        [provedor, modelo, recursos, userId]);
    }
    request.log.info({ provedor, modelo, chaveNova: nova }, 'IA da conta definida');
    return resumo(userId);
  });

  app.delete('/conta/ia', async request => {
    const userId = request.user.sub;
    await app.pool.query(
      'update usuarios set ia_chave = null, ia_chave_final = null, ia_provedor = null, ia_modelo = null, ia_recursos = null, ia_cota = null where id = $1', [userId]);
    request.log.info('IA da conta removida');
    return resumo(userId);
  });
}

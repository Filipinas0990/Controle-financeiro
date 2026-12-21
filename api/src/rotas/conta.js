import bcrypt from 'bcryptjs';
import { erroHttp, SENHA_MINIMA, TEXTO } from '../util.js';
import { cifrar } from '../cifra.js';
import { conferirChaveNaXai } from '../chave-ia.js';
import { usoDoMes } from '../uso-ia.js';

/* ------------------------------------------------------------------ *
 *  /api/conta: configurações da própria conta
 *
 *  GET    /conta           nome, username, e-mail, tipo e situação da IA
 *  PATCH  /conta           nome, username e/ou e-mail (trocar o e-mail pede a senha atual)
 *  PUT    /conta/senha     troca a senha (pede a atual)
 *  PUT    /conta/chave-ia  cadastra ou troca a chave da xAI (conferida na xAI)
 *  DELETE /conta/chave-ia  tira a chave
 *
 *  A chave nunca volta: a resposta diz só se há chave e os 4 últimos
 *  caracteres. Ela também nunca vai para o log.
 * ------------------------------------------------------------------ */

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHAVE_XAI = /^xai-[A-Za-z0-9_-]{20,}$/;
const USERNAME = /^[a-z0-9_.]{3,30}$/;

export async function rotasConta(app, { config }) {
  app.addHook('preHandler', app.autenticar);

  async function resumo(userId) {
    const { rows: [u] } = await app.pool.query(
      `select id, email, nome, username, tipo, xai_chave is not null as ia, xai_chave_final
         from usuarios where id = $1`, [userId]);
    if (!u) throw erroHttp(401, 'Sua sessão expirou. Entre de novo.', 'sem_sessao');
    return {
      usuario: { id: u.id, email: u.email, nome: u.nome, username: u.username ?? null, tipo: u.tipo, ia: u.ia },
      ia: {
        temChave:  u.ia,
        final:     u.ia ? u.xai_chave_final : null,
        modelo:    config.xaiModelo,
        gastoUsd:  await usoDoMes(app.pool, userId),
        limiteUsd: Number(config.limiteMensalUsd) || 0,
      },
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

  app.put('/conta/senha', {
    config: { rateLimit: { max: 10, timeWindow: '15 minutes' } },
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
    await app.pool.query('update usuarios set senha_hash = $1 where id = $2', [await bcrypt.hash(nova, 12), userId]);
    request.log.info('Senha trocada');
    return reply.code(204).send();
  });

  app.put('/conta/chave-ia', {
    config: { rateLimit: { max: 10, timeWindow: '15 minutes' } },
    schema: {
      body: {
        type: 'object',
        required: ['chave'],
        additionalProperties: false,
        properties: { chave: { type: 'string', minLength: 1, maxLength: 300 } },
      },
    },
  }, async request => {
    const userId = request.user.sub;
    if (!config.chaveCifra) {
      throw erroHttp(503, 'O servidor ainda não guarda chaves de IA (falta CHAVE_CIFRA no .env).', 'ia_sem_cifra');
    }
    const chave = request.body.chave.trim();
    if (!CHAVE_XAI.test(chave)) throw erroHttp(400, 'Isso não parece uma chave da xAI: ela começa com "xai-".', 'chave_invalida');
    await conferirChaveNaXai(chave, request.log);
    await app.pool.query('update usuarios set xai_chave = $1, xai_chave_final = $2 where id = $3',
      [cifrar(config.chaveCifra, chave, userId), chave.slice(-4), userId]);
    request.log.info('Chave de IA cadastrada');
    return resumo(userId);
  });

  app.delete('/conta/chave-ia', async request => {
    const userId = request.user.sub;
    await app.pool.query('update usuarios set xai_chave = null, xai_chave_final = null where id = $1', [userId]);
    request.log.info('Chave de IA removida');
    return resumo(userId);
  });
}

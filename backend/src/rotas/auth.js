import bcrypt from 'bcryptjs';

/* ------------------------------------------------------------------ *
 *  /api/v1/sessao: login, logout e "quem sou eu"
 *
 *    POST   /sessao   { email, senha }  entra (201 { usuario })
 *    GET    /sessao                     a conta da sessão (renova o cookie)
 *    DELETE /sessao                     sai
 *
 *  O app não tem cadastro: as contas nascem com npm run criar-usuario
 *  ou pela rota POST /usuarios, que exige o token (rotas/usuarios.js).
 *  O usuário devolvido traz o tipo da conta (pessoal ou empresa): é
 *  por ele que o front sabe qual espaço abrir.
 *
 *  A sessão é um JWT assinado num cookie httpOnly (o JavaScript da
 *  página não consegue ler) e SameSite=Lax (outro site não consegue
 *  fazer pedidos com ele).
 * ------------------------------------------------------------------ */

export const COOKIE_SESSAO = 'cf_sessao';
const RENOVAR_APOS_S = 24 * 60 * 60; // renova a sessão de quem usa o app todo dia

// Comparar com um hash qualquer quando o e-mail não existe deixa a
// resposta com o mesmo tempo: não dá para descobrir quais e-mails têm conta.
let hashFantasma = null;
const obterHashFantasma = async () => (hashFantasma ??= await bcrypt.hash('senha-que-ninguem-usa', 12));

// ia: a conta tem uma IA cadastrada (o front avisa onde cadastrar).
const publico = u => ({
  id: u.id, email: u.email, nome: u.nome, username: u.username ?? null, tipo: u.tipo, ia: !!u.ia,
  areas_ocultas: u.areas_ocultas ?? null,   // null = ainda não escolheu as áreas do menu
});

export async function rotasAuth(app, { config }) {
  const opcoesCookie = {
    path: '/api',   // vale para /api/v1 e versões futuras (e não derruba quem já entrou)
    httpOnly: true,
    secure: config.cookieSeguro,
    sameSite: 'lax',
    maxAge: config.duracaoSessaoDias * 24 * 60 * 60,
  };

  async function abrirSessao(reply, usuario) {
    const token = await reply.jwtSign({ sub: usuario.id });
    reply.setCookie(COOKIE_SESSAO, token, opcoesCookie);
  }

  app.post('/sessao', {
    config: { vigia: 'entrar', rateLimit: { max: 10, timeWindow: '15 minutes' } },
    schema: {
      body: {
        type: 'object',
        required: ['email', 'senha'],
        additionalProperties: false,
        properties: {
          email: { type: 'string', minLength: 3, maxLength: 254 },
          senha: { type: 'string', minLength: 1, maxLength: 200 },
        },
      },
    },
  }, async (request, reply) => {
    const email = request.body.email.trim().toLowerCase();
    const { rows: [usuario] } = await app.pool.query(
      'select id, email, nome, username, tipo, senha_hash, ia_chave is not null as ia, areas_ocultas from usuarios where email = $1', [email]);

    const confere = await bcrypt.compare(request.body.senha, usuario?.senha_hash ?? await obterHashFantasma());
    if (!usuario || !confere) {
      return reply.code(401).send({ erro: 'E-mail ou senha incorretos.', codigo: 'credenciais_invalidas' });
    }
    await abrirSessao(reply, usuario);
    return reply.code(201).send({ usuario: publico(usuario) });
  });

  app.delete('/sessao', async (request, reply) => {
    reply.clearCookie(COOKIE_SESSAO, { path: opcoesCookie.path });
    return reply.code(204).send();
  });

  app.get('/sessao', { onRequest: app.autenticar }, async (request, reply) => {
    const { rows: [usuario] } = await app.pool.query(
      'select id, email, nome, username, tipo, ia_chave is not null as ia, areas_ocultas from usuarios where id = $1', [request.user.sub]);
    if (!usuario) {
      // Conta apagada enquanto a sessão ainda valia.
      reply.clearCookie(COOKIE_SESSAO, { path: opcoesCookie.path });
      return reply.code(401).send({ erro: 'Sua sessão expirou. Entre de novo.', codigo: 'sem_sessao' });
    }
    if (Date.now() / 1000 - request.user.iat > RENOVAR_APOS_S) await abrirSessao(reply, usuario);
    return { usuario: publico(usuario) };
  });
}

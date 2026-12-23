import bcrypt from 'bcryptjs';
import { erroHttp, PARAM_ID } from '../util.js';
import { nomeDoAparelho } from '../sessoes.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/sessao: login, logout e "quem sou eu"; /sessoes: os aparelhos
 *
 *    POST   /sessao   { email, senha }  entra (201 { usuario })
 *    GET    /sessao                     a conta da sessão
 *    DELETE /sessao                     sai
 *    GET    /sessoes                    aparelhos conectados
 *    DELETE /sessoes                    derruba todos os outros
 *    DELETE /sessoes/:id                derruba um
 *
 *  O app não tem cadastro: as contas nascem com npm run criar-usuario
 *  ou pela rota POST /usuarios, que exige o token (rotas/usuarios.js).
 *  O usuário devolvido traz o tipo da conta (pessoal ou empresa): é
 *  por ele que o front sabe qual espaço abrir.
 *
 *  A sessão fica no banco (src/sessoes.js). O cookie é httpOnly (o
 *  JavaScript da página não consegue ler) e SameSite=Lax (outro site não
 *  consegue fazer pedidos com ele).
 * ------------------------------------------------------------------ */

export const COOKIE_SESSAO = 'cf_sessao';

const opcoesCookie = config => ({
  path: '/api',   // vale para /api/v1 e versões futuras
  httpOnly: true,
  secure: config.cookieSeguro,
  sameSite: 'lax',
});

/** Cookie da sessão: dura os dias parados permitidos, sem passar do prazo máximo dela. */
export function gravarCookie(reply, config, { cookie, venceEm }) {
  const resta = Math.floor((new Date(venceEm).getTime() - Date.now()) / 1000);
  const maxAge = Math.max(0, Math.min(config.duracaoSessaoDias * 24 * 60 * 60, resta));
  reply.setCookie(COOKIE_SESSAO, cookie, { ...opcoesCookie(config), maxAge });
}

export const aparelhoDe = request => nomeDoAparelho(request.headers['user-agent']);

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
  const limparCookie = reply => reply.clearCookie(COOKIE_SESSAO, opcoesCookie(config));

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
    gravarCookie(reply, config, await app.sessoes.abrir(usuario.id, aparelhoDe(request)));
    return reply.code(201).send({ usuario: publico(usuario) });
  });

  app.delete('/sessao', async (request, reply) => {
    await app.sessoes.sair(request.cookies[COOKIE_SESSAO]);
    limparCookie(reply);
    return reply.code(204).send();
  });

  app.get('/sessao', { onRequest: app.autenticar }, async (request, reply) => {
    const { rows: [usuario] } = await app.pool.query(
      'select id, email, nome, username, tipo, ia_chave is not null as ia, areas_ocultas from usuarios where id = $1', [request.user.sub]);
    if (!usuario) {
      // Conta apagada enquanto a sessão ainda valia.
      limparCookie(reply);
      return reply.code(401).send({ erro: 'Sua sessão expirou. Entre de novo.', codigo: 'sem_sessao' });
    }
    return { usuario: publico(usuario) };
  });

  app.get('/sessoes', { onRequest: app.autenticar }, async request => (
    (await app.sessoes.listar(request.user.sub)).map(s => ({ ...s, atual: s.id === request.user.sessao }))
  ));

  // Este navegador ganha uma sessão nova (com o mesmo prazo): uma cópia do cookie dele também cai.
  app.delete('/sessoes', { onRequest: app.autenticar }, async (request, reply) => {
    const { sub, venceEm } = request.user;
    gravarCookie(reply, config, await app.sessoes.sairDasOutras(sub, aparelhoDe(request), venceEm));
    return reply.code(204).send();
  });

  app.delete('/sessoes/:id', { onRequest: app.autenticar, schema: { params: PARAM_ID } }, async (request, reply) => {
    const { id } = request.params;
    if (!await app.sessoes.derrubar(request.user.sub, id)) {
      throw erroHttp(404, 'Este aparelho já saiu.', 'sessao_inexistente');
    }
    if (id === request.user.sessao) limparCookie(reply);
    return reply.code(204).send();
  });
}

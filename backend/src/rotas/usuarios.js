import { createHash, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { erroHttp, SENHA_MINIMA, TEXTO } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/usuarios: criação de contas, só com o token de cadastro
 *
 *    POST /usuarios  { nome, email, senha, tipo: pessoal|empresa }  → 201 { usuario }
 *    Cabeçalho obrigatório:  Authorization: Bearer <TOKEN_CADASTRO do .env>
 *
 *  Sem o token certo, nada acontece:
 *    - sem TOKEN_CADASTRO no servidor, a rota nem existe (404);
 *    - o token é conferido antes de o corpo ser lido (preParsing): quem
 *      tenta sem ele recebe 401 e não descobre nem quais campos a rota aceita;
 *    - a comparação é em tempo constante (não dá para adivinhar aos poucos);
 *    - cada tentativa errada vai para o log com o IP, e o limite é de
 *      10 pedidos por hora por IP (o limitador roda antes, no onRequest).
 *
 *  O app continua sem tela de cadastro. No servidor, npm run criar-usuario
 *  também cria contas: lá, quem entrou pelo SSH já é o dono da máquina.
 * ------------------------------------------------------------------ */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const resumo = texto => createHash('sha256').update(texto).digest();

/** Os resumos têm sempre 32 bytes: a comparação leva o mesmo tempo, certo ou errado. */
export const tokenConfere = (recebido, esperado) => timingSafeEqual(resumo(recebido), resumo(esperado));

export async function rotasUsuarios(app, { config }) {
  const esperado = config.tokenCadastro;
  if (!esperado) return;

  async function exigirToken(request, reply, payload) {
    const [, token] = /^Bearer\s+(\S+)$/.exec(request.headers.authorization ?? '') ?? [];
    if (!token || !tokenConfere(token, esperado)) {
      request.log.warn({ ip: request.ip }, 'Tentativa de criar usuário sem o token de cadastro');
      return reply.code(401).send({ erro: 'Token de cadastro ausente ou inválido.', codigo: 'token_invalido' });
    }
    return payload;
  }

  app.post('/usuarios', {
    preParsing: exigirToken,
    config: { vigia: 'criar_conta', rateLimit: { max: 10, timeWindow: '1 hour' } },
    schema: {
      body: {
        type: 'object',
        required: ['nome', 'email', 'senha', 'tipo'],
        additionalProperties: false,
        properties: {
          nome:  TEXTO(80),
          email: { type: 'string', minLength: 3, maxLength: 254 },
          senha: { type: 'string', minLength: 1, maxLength: 200 },
          tipo:  { type: 'string', enum: ['pessoal', 'empresa'] },
        },
      },
    },
  }, async (request, reply) => {
    const nome  = request.body.nome.replace(/\s+/g, ' ').trim();
    const email = request.body.email.trim().toLowerCase();
    const { senha, tipo } = request.body;
    if (!nome) throw erroHttp(400, 'Informe o nome.', 'nome_vazio');
    if (!EMAIL.test(email)) throw erroHttp(400, 'Informe um e-mail válido.', 'email_invalido');
    if (senha.length < SENHA_MINIMA) throw erroHttp(400, `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`, 'senha_curta');

    try {
      const { rows: [usuario] } = await app.pool.query(
        `insert into usuarios (email, nome, tipo, senha_hash) values ($1, $2, $3, $4)
         returning id, email, nome, username, tipo`,
        [email, nome, tipo, await bcrypt.hash(senha, 12)]);
      request.log.info({ usuario: usuario.id, tipo }, 'Conta criada pela API');
      return reply.code(201).send({ usuario: { ...usuario, username: usuario.username ?? null, ia: false } });
    } catch (falha) {
      if (falha.code === '23505') throw erroHttp(409, 'Já existe uma conta com este e-mail.', 'email_em_uso');
      throw falha;
    }
  });
}

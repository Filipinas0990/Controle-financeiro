import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { erroHttp } from '../util.js';
import { exigirSenha } from '../senha.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/telegram: o robô do Telegram
 *
 *    POST   /telegram/webhook   o Telegram avisa de cada mensagem (sem sessão;
 *                               protegido pelo cabeçalho secreto)
 *    POST   /telegram/vinculo   { senha_atual } gera o link de conexão (201; uso único, 10 min)
 *    GET    /telegram/vinculo   { ligado, conectado: { nome } | null, robo }
 *    DELETE /telegram/vinculo   desconecta a conta
 *
 *  O webhook responde 200 na hora e trata o aviso em seguida (o Telegram
 *  reenvia se a resposta demorar); update_id repetido é ignorado. Quem
 *  trata é o robô (src/telegram/robo.js), passado em `tratarAviso`.
 * ------------------------------------------------------------------ */

const VALIDADE_CODIGO_MIN = 10;

/** Compara o segredo em tempo constante (hash dos dois lados: mesmo tamanho sempre). */
function segredoConfere(recebido, esperado) {
  const a = createHash('sha256').update(String(recebido)).digest();
  const b = createHash('sha256').update(String(esperado)).digest();
  return timingSafeEqual(a, b);
}

export async function rotasTelegram(app, { config, telegram, tratarAviso }) {
  const ligado = () => !!(config.telegramToken && config.telegramSegredo);

  // Sem sessão: quem chama é o Telegram.
  app.post('/telegram/webhook', async (request, reply) => {
    if (!ligado()) return reply.code(404).send({ erro: 'O Telegram não está ligado neste servidor.', codigo: 'telegram_desligado' });
    if (!segredoConfere(request.headers['x-telegram-bot-api-secret-token'] ?? '', config.telegramSegredo)) {
      return reply.code(401).send({ erro: 'Não autorizado.', codigo: 'telegram_segredo' });
    }
    const aviso = request.body;
    const updateId = Number(aviso?.update_id);
    if (!Number.isSafeInteger(updateId)) return reply.code(200).send({});

    const { rowCount } = await app.pool.query(
      'insert into telegram_avisos (update_id) values ($1) on conflict do nothing', [updateId]);
    reply.code(200).send({});
    if (!rowCount) return reply;   // reenvio de um aviso já tratado

    setImmediate(() => {
      Promise.resolve(tratarAviso(aviso))
        .catch(falha => request.log.error({ erro: falha?.message }, 'Falha ao tratar aviso do Telegram'));
    });
    if (updateId % 50 === 0) {
      app.pool.query("delete from telegram_avisos where criado_em < now() - interval '2 days'").catch(() => {});
    }
    return reply;
  });

  // Com sessão: a tela de conexão do app.
  await app.register(async (rotas) => {
    rotas.addHook('onRequest', app.autenticar);

    rotas.post('/telegram/vinculo', {
      config: { rateLimit: { max: 10, timeWindow: '15 minutes' } },
      schema: {
        body: {
          type: 'object', required: ['senha_atual'], additionalProperties: false,
          properties: { senha_atual: { type: 'string', maxLength: 200 } },
        },
      },
    }, async (request, reply) => {
      if (!ligado()) throw erroHttp(503, 'O Telegram não está ligado neste servidor.', 'telegram_desligado');
      const userId = request.user.sub;
      await exigirSenha(app.pool, userId, request.body.senha_atual);
      const codigo = randomBytes(18).toString('base64url');   // 24 caracteres [A-Za-z0-9_-]
      await app.pool.query('delete from telegram_codigos where user_id = $1 or expira_em < now()', [userId]);
      await app.pool.query(
        `insert into telegram_codigos (codigo, user_id, expira_em) values ($1, $2, now() + interval '${VALIDADE_CODIGO_MIN} minutes')`,
        [codigo, userId]);
      const robo = (await telegram.eu()).username;
      return reply.code(201).send({ link: `https://t.me/${robo}?start=${codigo}`, validadeMinutos: VALIDADE_CODIGO_MIN });
    });

    rotas.get('/telegram/vinculo', async (request) => {
      if (!ligado()) return { ligado: false, conectado: null, robo: null };
      const { rows: [vinculo] } = await app.pool.query(
        'select chat_id, nome from telegram_vinculos where user_id = $1', [request.user.sub]);
      const robo = await telegram.eu().then(r => r.username).catch(() => null);
      return { ligado: true, conectado: vinculo ? { nome: vinculo.nome || 'Telegram' } : null, robo };
    });

    rotas.delete('/telegram/vinculo', async (request, reply) => {
      const userId = request.user.sub;
      const { rows: [saiu] } = await app.pool.query(
        'delete from telegram_vinculos where user_id = $1 returning chat_id, ativo', [userId]);
      if (saiu?.ativo) {
        // Outra conta da mesma conversa (pessoal/empresa) passa a ser a ativa.
        await app.pool.query(
          `update telegram_vinculos set ativo = true
            where user_id = (select user_id from telegram_vinculos where chat_id = $1 order by criado_em desc limit 1)`,
          [saiu.chat_id]);
      }
      if (saiu && ligado()) {
        telegram.enviar(saiu.chat_id, 'Esta conta foi desconectada pelo app. Para conectar de novo: Assistente IA → Conectar Telegram.')
          .catch(() => {});
      }
      return reply.code(204).send();
    });
  });
}

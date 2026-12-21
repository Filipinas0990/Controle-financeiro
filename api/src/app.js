import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyJwt from '@fastify/jwt';
import fastifyRateLimit from '@fastify/rate-limit';

import { rotasAuth, COOKIE_SESSAO } from './rotas/auth.js';
import { rotasMeses } from './rotas/meses.js';
import { rotasTransacoes } from './rotas/transacoes.js';
import { rotasLogs } from './rotas/logs.js';
import { rotasLimites } from './rotas/limites.js';
import { rotasCompromissos } from './rotas/compromissos.js';
import { rotasEventos } from './rotas/eventos.js';
import { rotasSaude } from './rotas/saude.js';
import { rotasExtratos } from './rotas/extratos.js';
import { rotasAssistente } from './rotas/assistente.js';
import { rotasCategorias } from './rotas/categorias.js';
import { rotasTarefas } from './rotas/tarefas.js';
import { rotasTelegram } from './rotas/telegram.js';
import { rotasConta } from './rotas/conta.js';
import { rotasMetas } from './rotas/metas.js';
import { criarClienteTelegram } from './telegram/api.js';
import { criarRobo } from './telegram/robo.js';
import { responder } from './assistente/nucleo.js';
import { lancarProposta } from './assistente/lancar.js';

/* ------------------------------------------------------------------ *
 *  Monta a aplicação Fastify
 *
 *  A API não guarda estado em memória (a sessão vai num JWT assinado,
 *  dentro de um cookie httpOnly): qualquer réplica atende qualquer
 *  pedido, então dá para rodar quantas forem precisas atrás do balanceador.
 * ------------------------------------------------------------------ */

export async function construirApp({ config, pool, central }) {
  const app = Fastify({
    logger: { level: config.nivelLog },
    // O nginx fica na frente: confia no X-Forwarded-For vindo da rede interna.
    trustProxy: 'loopback,uniquelocal',
    // Encerramento rápido: não espera conexões ociosas de keep-alive.
    forceCloseConnections: 'idle',
  });

  app.decorate('pool', pool);
  app.decorate('central', central);

  // Robô do Telegram: só existe com token (src/telegram/). Usa o mesmo núcleo do assistente do app.
  const telegram = config.telegramToken ? criarClienteTelegram(config.telegramToken) : null;
  const robo = telegram
    ? criarRobo({
      pool, config, log: app.log, telegram, responder, lancarProposta,
      urlApp: config.dominio ? `https://${config.dominio}/#/assistente` : null,
    })
    : { tratar: async () => {} };

  await app.register(fastifyCookie);
  await app.register(fastifyJwt, {
    secret: config.segredoJwt,
    cookie: { cookieName: COOKIE_SESSAO, signed: false },
    sign: { expiresIn: `${config.duracaoSessaoDias}d` },
  });
  // O limite é por réplica (fica em memória). Serve para frear tentativa
  // de senha; para um limite global, troque o store por Redis.
  await app.register(fastifyRateLimit, { global: false });

  /** preHandler das rotas protegidas: sem sessão válida, 401. */
  app.decorate('autenticar', async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ erro: 'Sua sessão expirou. Entre de novo.', codigo: 'sem_sessao' });
    }
  });

  app.setErrorHandler((erro, request, reply) => {
    const { status, corpo } = traduzirErro(erro);
    if (status >= 500) request.log.error({ err: erro }, 'Erro não tratado');
    else request.log.info({ codigo: corpo.codigo, msg: erro.message }, 'Pedido recusado');
    reply.code(status).send(corpo);
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({ erro: 'Rota não encontrada.', codigo: 'rota_inexistente' });
  });

  // Nenhuma resposta da API pode ficar em cache: um cache no caminho
  // poderia mostrar dados de uma conta para outra.
  app.addHook('onRequest', async (request, reply) => { reply.header('Cache-Control', 'no-store'); });

  app.addHook('preClose', async () => { await central.encerrar(); });

  await app.register(async api => {
    await api.register(rotasSaude);
    await api.register(rotasAuth, { config });
    await api.register(rotasConta, { config });
    await api.register(rotasMetas);
    await api.register(rotasMeses);
    await api.register(rotasTransacoes);
    await api.register(rotasLogs);
    await api.register(rotasLimites);
    await api.register(rotasCompromissos);
    await api.register(rotasEventos);
    await api.register(rotasExtratos, { config });
    await api.register(rotasAssistente, { config });
    await api.register(rotasCategorias);
    await api.register(rotasTarefas);
    await api.register(rotasTelegram, { config, telegram, tratarAviso: aviso => robo.tratar(aviso) });
  }, { prefix: '/api' });

  // Registra (ou confirma) o endereço do webhook no Telegram a cada subida.
  app.addHook('onReady', async () => {
    if (!telegram || !config.telegramSegredo || !config.dominio) return;
    telegram.definirWebhook(`https://${config.dominio}/api/telegram/webhook`, config.telegramSegredo)
      .then(() => app.log.info('Webhook do Telegram registrado'))
      .catch(falha => app.log.warn({ erro: falha.message }, 'Não deu para registrar o webhook do Telegram'));
  });

  return app;
}

/* ------------------------------------------------------------------ *
 *  Erros → resposta { erro, codigo } em português
 * ------------------------------------------------------------------ */

function traduzirErro(erro) {
  if (erro.validation) {
    return { status: 400, corpo: { erro: 'Dados inválidos: confira os campos enviados.', codigo: 'dados_invalidos', detalhes: erro.message } };
  }
  // 429 do limitador de tentativas; o limite mensal de IA (codigo 'limite_ia') mostra a própria mensagem.
  if (erro.statusCode === 429 && !erro.codigo) {
    return { status: 429, corpo: { erro: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.', codigo: 'muitas_tentativas' } };
  }
  switch (erro.code) {
    case '23503': // chave estrangeira: o mês/lançamento não existe ou é de outro usuário
      return { status: 404, corpo: { erro: 'Registro relacionado não encontrado.', codigo: 'relacionado_inexistente' } };
    case '23514': // check
    case '23502': // not null
    case '22P02': // texto inválido para o tipo (ex.: uuid malformado)
    case '22003': // número fora do limite
    case '22007': // data inválida
    case '22008':
      return { status: 400, corpo: { erro: 'Dados inválidos: confira os campos enviados.', codigo: 'dados_invalidos' } };
    case 'FST_ERR_CTP_INVALID_MEDIA_TYPE':
    case 'FST_ERR_CTP_EMPTY_JSON_BODY':
    case 'FST_ERR_CTP_INVALID_JSON_BODY':
      return { status: erro.statusCode || 400, corpo: { erro: 'Corpo do pedido inválido.', codigo: 'corpo_invalido' } };
  }
  // Erros criados de propósito com erroHttp (têm "codigo") mostram a própria
  // mensagem, mesmo os 5xx (ex.: a IA fora do ar); os outros 5xx ficam genéricos.
  if (erro.statusCode && (erro.statusCode < 500 || erro.codigo)) {
    return { status: erro.statusCode, corpo: { erro: erro.message, codigo: erro.codigo || 'pedido_invalido' } };
  }
  return { status: 500, corpo: { erro: 'Erro interno no servidor. Tente de novo em instantes.', codigo: 'erro_interno' } };
}

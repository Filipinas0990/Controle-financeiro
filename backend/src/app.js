import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';

import { rotasAuth, COOKIE_SESSAO, gravarCookie } from './rotas/auth.js';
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
import { rotasUsuarios } from './rotas/usuarios.js';
import { rotasTreinos } from './rotas/treinos.js';
import { rotasEstudos } from './rotas/estudos.js';
import { rotasEmpresa, rotasPdv } from './rotas/empresa.js';
import { criarClienteTelegram } from './telegram/api.js';
import { criarRobo } from './telegram/robo.js';
import { responder } from './assistente/nucleo.js';
import { lancarProposta } from './assistente/lancar.js';
import { instalarBloqueioDeIp } from './bloqueio-ip.js';
import { criarSessoes } from './sessoes.js';

/* ------------------------------------------------------------------ *
 *  Monta a aplicação Fastify
 *
 *  A API não guarda estado em memória (a sessão fica no banco, com o
 *  código num cookie httpOnly: src/sessoes.js): qualquer réplica atende
 *  qualquer pedido, então dá para rodar quantas forem precisas.
 *
 *  Padrão das rotas (vale para toda rota nova):
 *    - Tudo em /api/v1. Mudança que quebra o front vira /api/v2.
 *    - O caminho diz O QUÊ, nunca o verbo: substantivos em minúsculas,
 *      com hífen; coleções no plural (/transacoes/:id), coisas únicas da
 *      conta no singular (/conta, /sessao, /assistente/conversa).
 *    - O método diz a ação: GET lê, POST cria, PATCH altera parte, PUT
 *      grava inteiro (pode repetir sem efeito novo), DELETE apaga.
 *    - Ação que não é um cadastro vira um substantivo debaixo do dono:
 *      POST /transacoes/:id/abatimentos, PUT|DELETE /compromissos/:id/conclusoes/:data,
 *      POST /tarefas/renumeracao.
 *    - Respostas: 201 com o que foi criado (um objeto; lista só quando a
 *      rota aceita vários de uma vez), 200 com o resultado, 204 sem corpo.
 *      Erro é sempre { erro, codigo } (mensagem em português e um código
 *      fixo para o front decidir). Códigos repetidos têm forma fixa:
 *        404 <recurso>_inexistente  (singular: transacao_inexistente)
 *        409 limite_<recursos>      (chegou ao máximo: limite_tarefas)
 *        409 <recurso>_repetido(a)  (nome que já existe na conta)
 *        400 dados_invalidos        (campo fora do esquema)
 *    - Sessão no cookie httpOnly, conferida antes de tudo (onRequest:
 *      app.autenticar): sem sessão é 401, antes de qualquer validação, e
 *      quem não entrou não descobre nem os campos da rota. Rota sem sessão
 *      só com outra prova: segredo do webhook (Telegram) ou token (/usuarios, /pdv).
 *    - Rota que recebe senha ou token marca config: { vigia: '<acao>' }:
 *      o IP que passa do limite fica bloqueado (src/bloqueio-ip.js).
 * ------------------------------------------------------------------ */

export const PREFIXO_API = '/api/v1';

export async function construirApp({ config, pool, central, sessoes = criarSessoes({ pool, diasParada: config.duracaoSessaoDias }) }) {
  const app = Fastify({
    logger: { level: config.nivelLog },
    // O nginx fica na frente: confia no X-Forwarded-For vindo da rede interna.
    trustProxy: 'loopback,uniquelocal',
    // Encerramento rápido: não espera conexões ociosas de keep-alive.
    forceCloseConnections: 'idle',
  });

  app.decorate('pool', pool);
  app.decorate('central', central);
  app.decorate('sessoes', sessoes);

  // Robô do Telegram: só existe com token (src/telegram/). Usa o mesmo núcleo do assistente do app.
  const telegram = config.telegramToken ? criarClienteTelegram(config.telegramToken) : null;
  const robo = telegram
    ? criarRobo({
      pool, config, log: app.log, telegram, responder, lancarProposta,
      urlApp: config.dominio ? `https://${config.dominio}/#/assistente` : null,
    })
    : { tratar: async () => {} };

  await app.register(fastifyCookie);
  // O limite é por réplica (fica em memória). Serve para frear tentativa
  // de senha; para um limite global, troque o store por Redis.
  await app.register(fastifyRateLimit, { global: false });

  /** onRequest das rotas protegidas: sem sessão válida, 401 antes de ler o corpo. */
  app.decorate('autenticar', async (request, reply) => {
    // O SSE escreve a resposta por fora do Fastify: um cookie novo ali se perderia.
    const trocar = !request.routeOptions?.config?.semTrocaDeCookie;
    const sessao = await sessoes.conferir(request.cookies[COOKIE_SESSAO], { trocar });
    if (sessao?.copia) request.log.warn({ usuario: sessao.userId, ip: request.ip }, 'Cookie copiado em uso: sessão derrubada');
    if (!sessao || sessao.copia) {
      return reply.code(401).send({ erro: 'Sua sessão expirou. Entre de novo.', codigo: 'sem_sessao' });
    }
    if (sessao.cookieNovo) gravarCookie(reply, config, { cookie: sessao.cookieNovo, venceEm: sessao.venceEm });
    request.user = { sub: sessao.userId, sessao: sessao.id, venceEm: sessao.venceEm };
  });

  app.setErrorHandler((erro, request, reply) => {
    const { status, corpo } = traduzirErro(erro);
    if (status >= 500) request.log.error({ err: erro }, 'Erro não tratado');
    else request.log.info({ codigo: corpo.codigo, msg: erro.message }, 'Pedido recusado');
    reply.code(status).send(corpo);
  });

  app.setNotFoundHandler((request, reply) => {
    // Caminho antigo (antes do /api/v1): é uma aba aberta com a versão anterior do app.
    if (request.url.startsWith('/api/') && !request.url.startsWith(`${PREFIXO_API}/`)) {
      return reply.code(410).send({ erro: 'O app foi atualizado. Recarregue a página.', codigo: 'versao_antiga' });
    }
    reply.code(404).send({ erro: 'Rota não encontrada.', codigo: 'rota_inexistente' });
  });

  // Nenhuma resposta da API pode ficar em cache: um cache no caminho
  // poderia mostrar dados de uma conta para outra.
  app.addHook('onRequest', async (request, reply) => { reply.header('Cache-Control', 'no-store'); });

  // IP que passou do limite em entrar, trocar a senha ou criar conta fica
  // bloqueado na API inteira por um tempo (src/bloqueio-ip.js).
  instalarBloqueioDeIp(app, { pool });

  app.addHook('preClose', async () => { await central.encerrar(); });

  await app.register(async api => {
    await api.register(rotasSaude);
    await api.register(rotasAuth, { config });
    await api.register(rotasUsuarios, { config });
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
    await api.register(rotasTreinos);
    await api.register(rotasEstudos);
    await api.register(rotasEmpresa);
    await api.register(rotasPdv);
    await api.register(rotasTelegram, { config, telegram, tratarAviso: aviso => robo.tratar(aviso) });
  }, { prefix: PREFIXO_API });

  // Registra (ou confirma) o endereço do webhook no Telegram a cada subida.
  // Logo depois de o container subir, a rede às vezes ainda não responde:
  // tenta de novo (10 s, 20 s, 30 s, 40 s) sem segurar a subida da API.
  app.addHook('onReady', async () => {
    if (!telegram || !config.telegramSegredo || !config.dominio) return;
    const url = `https://${config.dominio}${PREFIXO_API}/telegram/webhook`;
    const tentar = tentativa => telegram.definirWebhook(url, config.telegramSegredo)
      .then(() => app.log.info({ tentativa }, 'Webhook do Telegram registrado'))
      .catch(falha => {
        if (tentativa >= 5) return app.log.error({ erro: falha.message }, 'Não deu para registrar o webhook do Telegram');
        app.log.warn({ erro: falha.message, tentativa }, 'Webhook do Telegram: tentando de novo');
        setTimeout(() => tentar(tentativa + 1), tentativa * 10_000).unref();
      });
    tentar(1);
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

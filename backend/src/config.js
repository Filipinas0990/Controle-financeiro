/* ------------------------------------------------------------------ *
 *  Configuração: tudo vem de variáveis de ambiente
 *
 *  Nada de segredo no código. Em produção (Docker) os valores vêm do
 *  arquivo api/.env lido pelo docker compose; com a API fora do Docker
 *  (npm run dev em api/), do mesmo arquivo (node --env-file=.env).
 * ------------------------------------------------------------------ */

import { chaveCifraValida } from './cifra.js';

function exigir(nome) {
  const valor = process.env[nome];
  if (!valor) {
    console.error(`Variável de ambiente ${nome} não definida. Veja o arquivo .env.example.`);
    process.exit(1);
  }
  return valor;
}

function lerChaveCifra() {
  const valor = process.env.CHAVE_CIFRA || '';
  if (!valor) return null;
  if (!chaveCifraValida(valor)) {
    console.error('CHAVE_CIFRA precisa ter 64 caracteres hexadecimais. Gere uma com: openssl rand -hex 32');
    process.exit(1);
  }
  return valor;
}

/** Token que libera POST /api/v1/usuarios. Vazio = a rota não existe. */
function lerTokenCadastro() {
  const valor = process.env.TOKEN_CADASTRO || '';
  if (!valor) return null;
  if (valor.length < 32 || /\s/.test(valor)) {
    console.error('TOKEN_CADASTRO precisa ter pelo menos 32 caracteres, sem espaços. Gere um com: openssl rand -hex 32');
    process.exit(1);
  }
  return valor;
}

function booleano(nome, padrao) {
  const valor = process.env[nome];
  if (valor == null || valor === '') return padrao;
  return ['1', 'true', 'sim', 'yes'].includes(valor.toLowerCase());
}

function numero(nome, padrao) {
  const valor = process.env[nome];
  if (valor == null || valor === '') return padrao;
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : padrao;
}

export function lerConfig() {
  const segredo = exigir('JWT_SECRET');
  if (segredo.length < 32) {
    console.error('JWT_SECRET precisa ter pelo menos 32 caracteres. Gere um com: openssl rand -hex 32');
    process.exit(1);
  }
  return {
    porta:        Number(process.env.PORT) || 3000,
    host:         process.env.HOST || '0.0.0.0',
    bancoUrl:     exigir('DATABASE_URL'),
    poolMax:      Number(process.env.PG_POOL_MAX) || 10,
    segredoJwt:   segredo,
    // Secure exige HTTPS; navegadores abrem exceção para http://localhost.
    cookieSeguro: booleano('COOKIE_SECURE', true),
    duracaoSessaoDias: Number(process.env.SESSAO_DIAS) || 7,
    nivelLog:     process.env.LOG_LEVEL || 'info',
    // IA: cada conta escolhe a IA e cadastra a própria chave (Ajustes). A
    // CHAVE_CIFRA cifra essas chaves no banco; sem ela, ninguém cadastra chave.
    chaveCifra:   lerChaveCifra(),
    xaiModelo:    process.env.XAI_MODELO || 'grok-4.3',
    // Limite mensal de custo de IA por conta, em dólares (0 = sem limite).
    limiteMensalUsd: numero('XAI_LIMITE_MENSAL_USD', 3),
    // Preço da transcrição de áudio por hora (a resposta da xAI não traz custo).
    sttUsdHora:   numero('XAI_STT_USD_HORA', 0.10),
    // Caminho do binário oficial do Claude Code CLI (provedor claude_cli).
    claudeCliBin: process.env.CLAUDE_CLI_BIN || 'claude',
    // Robô do Telegram (opcional: sem token, nada de Telegram liga).
    telegramToken:   process.env.TELEGRAM_BOT_TOKEN || null,
    telegramSegredo: process.env.TELEGRAM_SEGREDO || null,
    dominio:         process.env.DOMINIO || null,
    // Criar contas pela API (POST /api/v1/usuarios) exige este token.
    tokenCadastro:   lerTokenCadastro(),
  };
}

/** Só o que os comandos de terminal precisam (não exigem o segredo do JWT). */
export function lerConfigBanco() {
  return {
    bancoUrl: exigir('DATABASE_URL'),
    poolMax:  2,
  };
}

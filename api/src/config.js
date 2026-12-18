/* ------------------------------------------------------------------ *
 *  Configuração: tudo vem de variáveis de ambiente
 *
 *  Nada de segredo no código. Em produção (Docker) os valores vêm do
 *  arquivo api/.env lido pelo docker compose; com a API fora do Docker
 *  (npm run dev em api/), do mesmo arquivo (node --env-file=.env).
 * ------------------------------------------------------------------ */

function exigir(nome) {
  const valor = process.env[nome];
  if (!valor) {
    console.error(`Variável de ambiente ${nome} não definida. Veja o arquivo .env.example.`);
    process.exit(1);
  }
  return valor;
}

function booleano(nome, padrao) {
  const valor = process.env[nome];
  if (valor == null || valor === '') return padrao;
  return ['1', 'true', 'sim', 'yes'].includes(valor.toLowerCase());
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
    // Leitura de extratos com IA (opcional: sem chave, só o OFX funciona).
    xaiChave:     process.env.XAI_API_KEY || null,
    xaiModelo:    process.env.XAI_MODELO || 'grok-4.3',
  };
}

/** Só o que os comandos de terminal precisam (não exigem o segredo do JWT). */
export function lerConfigBanco() {
  return {
    bancoUrl: exigir('DATABASE_URL'),
    poolMax:  2,
  };
}

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

/* ------------------------------------------------------------------ *
 *  npm run criar-env: cria o .env a partir do .env.example, com senha
 *  do banco e segredo do JWT aleatórios. Não sobrescreve um .env existente.
 * ------------------------------------------------------------------ */

const DESTINO = new URL('../.env', import.meta.url);
const MODELO  = new URL('../.env.example', import.meta.url);

if (existsSync(DESTINO)) {
  console.log('O arquivo .env já existe; nada foi alterado.');
  process.exit(0);
}

const senha   = randomBytes(24).toString('hex');
const segredo = randomBytes(32).toString('hex');

const texto = readFileSync(MODELO, 'utf8')
  .replace(/^POSTGRES_PASSWORD=.*$/m, `POSTGRES_PASSWORD=${senha}`)
  .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${segredo}`)
  .replace(/^TELEGRAM_SEGREDO=.*$/m, `TELEGRAM_SEGREDO=${randomBytes(32).toString('hex')}`)
  .replace(/^CHAVE_CIFRA=.*$/m, `CHAVE_CIFRA=${randomBytes(32).toString('hex')}`)
  .replace(/^TOKEN_CADASTRO=.*$/m, `TOKEN_CADASTRO=${randomBytes(32).toString('hex')}`)
  .replace('SENHA_DO_POSTGRES', senha);

writeFileSync(DESTINO, texto, { mode: 0o600 });
console.log('✓ .env criado com senhas aleatórias. Agora: docker compose up -d --build');

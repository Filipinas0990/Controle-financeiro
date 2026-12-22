import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/* ------------------------------------------------------------------ *
 *  Cifra de segredos guardados no banco (as chaves de IA de cada conta)
 *
 *  AES-256-GCM com a CHAVE_CIFRA do .env (64 caracteres hexadecimais).
 *  Pacote: "v1:<iv>:<tag>:<dados>", em base64url. O `contexto` (o id da
 *  conta) entra como dado autenticado: o pacote copiado para outra conta
 *  não abre. Trocar a CHAVE_CIFRA invalida as chaves guardadas (cada
 *  pessoa cadastra a sua de novo).
 * ------------------------------------------------------------------ */

const VERSAO = 'v1';

export const chaveCifraValida = hex => /^[0-9a-f]{64}$/i.test(hex || '');

export function cifrar(chaveHex, texto, contexto) {
  const iv = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', Buffer.from(chaveHex, 'hex'), iv);
  cifra.setAAD(Buffer.from(String(contexto)));
  const dados = Buffer.concat([cifra.update(String(texto), 'utf8'), cifra.final()]);
  return [VERSAO, ...[iv, cifra.getAuthTag(), dados].map(b => b.toString('base64url'))].join(':');
}

/** Lança erro se o pacote foi mexido, é de outra conta ou de outra CHAVE_CIFRA. */
export function decifrar(chaveHex, pacote, contexto) {
  const [versao, iv, tag, dados] = String(pacote).split(':');
  if (versao !== VERSAO || !iv || !tag || !dados) throw new Error('Pacote cifrado inválido.');
  const decifra = createDecipheriv('aes-256-gcm', Buffer.from(chaveHex, 'hex'), Buffer.from(iv, 'base64url'));
  decifra.setAAD(Buffer.from(String(contexto)));
  decifra.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decifra.update(Buffer.from(dados, 'base64url')), decifra.final()]).toString('utf8');
}

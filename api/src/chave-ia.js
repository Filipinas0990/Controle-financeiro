import { erroHttp } from './util.js';
import { decifrar } from './cifra.js';
import { conferirLimite } from './uso-ia.js';

/* ------------------------------------------------------------------ *
 *  Chave da xAI de cada conta
 *
 *  Não existe chave compartilhada: cada pessoa cadastra a sua em
 *  Configurações (rotas/conta.js) e paga o próprio uso. Toda chamada de
 *  IA (extrato, assistente, Telegram, voz) passa por iaDaConta, que
 *  devolve a config com a chave daquela conta.
 * ------------------------------------------------------------------ */

const URL_MODELOS = 'https://api.x.ai/v1/language-models';

export const MENSAGEM_SEM_CHAVE = 'Para usar a IA, cadastre a sua chave da xAI em Configurações (no menu da sua conta, no app).';

/**
 * A config com `xaiChave` desta conta, já conferido o limite do mês.
 * Sem chave cadastrada, lança ia_sem_chave (a mensagem diz onde cadastrar).
 */
export async function iaDaConta(pool, config, userId) {
  const { rows: [linha] } = await pool.query('select xai_chave from usuarios where id = $1', [userId]);
  if (!linha?.xai_chave) throw erroHttp(409, MENSAGEM_SEM_CHAVE, 'ia_sem_chave');
  if (!config.chaveCifra) {
    throw erroHttp(503, 'O servidor está sem a CHAVE_CIFRA no .env: não dá para usar as chaves de IA.', 'ia_sem_cifra');
  }
  let chave;
  try {
    chave = decifrar(config.chaveCifra, linha.xai_chave, userId);
  } catch {
    throw erroHttp(409, 'Não consegui abrir a sua chave da xAI. Cadastre ela de novo em Configurações.', 'ia_chave_ilegivel');
  }
  await conferirLimite(pool, config, userId);
  return { ...config, xaiChave: chave };
}

/** Confere a chave na xAI antes de guardar (a lista de modelos não tem custo). */
export async function conferirChaveNaXai(chave, log) {
  let resposta;
  try {
    resposta = await fetch(URL_MODELOS, {
      headers: { Authorization: `Bearer ${chave}` },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw erroHttp(502, 'Não deu para conferir a chave com a xAI agora. Tente de novo em instantes.', 'ia_indisponivel');
  }
  if ([400, 401, 403].includes(resposta.status)) {
    throw erroHttp(400, 'A xAI recusou esta chave. Confira se ela foi copiada inteira, em console.x.ai.', 'chave_recusada');
  }
  if (!resposta.ok) {
    log?.warn({ status: resposta.status }, 'xAI não conferiu a chave');
    throw erroHttp(502, 'A xAI não respondeu direito agora. Tente de novo em instantes.', 'ia_indisponivel');
  }
}

import { erroHttp } from './util.js';
import { decifrar } from './cifra.js';
import { conferirLimite } from './uso-ia.js';
import { PROVEDORES, recursosPadrao } from './provedores-ia.js';

/* ------------------------------------------------------------------ *
 *  A IA de cada conta
 *
 *  Não existe chave compartilhada: cada pessoa escolhe a IA (provedor e
 *  modelo) e cadastra a própria chave em Ajustes (rotas/conta.js),
 *  pagando o próprio uso. Toda chamada de IA (extrato, assistente,
 *  Telegram, voz) passa por iaDaConta.
 * ------------------------------------------------------------------ */

export const MENSAGEM_SEM_CHAVE = 'Para usar a IA, escolha a sua IA e cadastre a chave em Ajustes (no menu da sua conta, no app).';

/**
 * A config com `ia: { provedor, chave, modelo, recursos }` desta conta, já
 * conferido o limite do mês. Sem chave, lança ia_sem_chave (a mensagem
 * diz onde cadastrar).
 */
export async function iaDaConta(pool, config, userId) {
  const { rows: [linha] } = await pool.query(
    'select ia_chave, ia_provedor, ia_modelo, ia_recursos from usuarios where id = $1', [userId]);
  if (!linha?.ia_chave) throw erroHttp(409, MENSAGEM_SEM_CHAVE, 'ia_sem_chave');
  if (!config.chaveCifra) {
    throw erroHttp(503, 'O servidor está sem a CHAVE_CIFRA no .env: não dá para usar as chaves de IA.', 'ia_sem_cifra');
  }
  let chave;
  try {
    chave = decifrar(config.chaveCifra, linha.ia_chave, userId);
  } catch {
    throw erroHttp(409, 'Não consegui abrir a chave da sua IA. Cadastre ela de novo em Ajustes.', 'ia_chave_ilegivel');
  }
  const provedor = PROVEDORES[linha.ia_provedor] ? linha.ia_provedor : 'xai';
  const modo = PROVEDORES[provedor].modo ?? 'chave';
  // Chaves antigas (só xAI) não têm modelo: vale o do .env.
  const modelo = linha.ia_modelo || (provedor === 'xai' ? config.xaiModelo : '');
  if (!modelo) throw erroHttp(409, 'Escolha o modelo da sua IA em Ajustes.', 'ia_sem_chave');
  // Claude CLI usa os tokens da assinatura: não aplica o limite em dólares (XAI_LIMITE_MENSAL_USD).
  if (modo !== 'cli') await conferirLimite(pool, config, userId);
  return { ...config, ia: { provedor, chave, modelo, recursos: { ...recursosPadrao(provedor), ...(linha.ia_recursos ?? {}) } } };
}

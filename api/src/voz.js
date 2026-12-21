import { erroHttp } from './util.js';

/* ------------------------------------------------------------------ *
 *  Transcrição de áudio (xAI, grok-voice-transcribe-2.0)
 *
 *  POST https://api.x.ai/v1/stt, multipart: model, language e file (o
 *  arquivo precisa ser o último campo). Aceita OGG/Opus, o formato da voz
 *  do Telegram. A resposta não traz custo: estimado pela duração
 *  (XAI_STT_USD_HORA). O áudio fica só na memória e nunca vai para o log.
 * ------------------------------------------------------------------ */

const URL_STT = 'https://api.x.ai/v1/stt';

/** { texto, duracao (s), custoUsd } */
export async function transcrever(config, buffer, nome = 'audio.ogg') {
  // xaiChave vem de iaDaConta (chave-ia.js): a da conta que mandou o áudio.
  if (!config.xaiChave) throw erroHttp(409, 'Para ouvir áudios, cadastre a sua chave da xAI em Configurações (no app).', 'ia_sem_chave');
  const form = new FormData();
  form.append('model', 'grok-voice-transcribe-2.0');
  form.append('language', 'pt');
  form.append('file', new Blob([buffer]), nome);

  let resposta;
  try {
    resposta = await fetch(URL_STT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.xaiChave}` },
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw erroHttp(502, 'Não deu para ouvir o áudio agora. Tente de novo em instantes.', 'voz_indisponivel');
  }
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw erroHttp(502, 'Não consegui ouvir este áudio. Pode mandar por texto?', 'voz_falhou');

  const duracao = Number(dados?.duration) || 0;
  return {
    texto: String(dados?.text ?? '').trim(),
    duracao,
    custoUsd: (duracao / 3600) * (Number(config.sttUsdHora) || 0),
  };
}

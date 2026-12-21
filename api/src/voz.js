import { erroHttp } from './util.js';
import { PROVEDORES } from './provedores-ia.js';

/* ------------------------------------------------------------------ *
 *  Transcrição de áudio, com a IA da conta
 *
 *  Só alguns provedores ouvem áudio; todos recebem multipart com model,
 *  language e file (o arquivo por último) e aceitam OGG/Opus, o formato
 *  da voz do Telegram. O áudio fica só na memória e nunca vai para o log.
 *    xAI     /v1/stt; a resposta traz a duração, e o custo é estimado
 *            por ela (XAI_STT_USD_HORA)
 *    OpenAI  /v1/audio/transcriptions
 *    Groq    /openai/v1/audio/transcriptions
 * ------------------------------------------------------------------ */

const TRANSCRICAO = {
  xai:    { url: 'https://api.x.ai/v1/stt', modelo: 'grok-voice-transcribe-2.0' },
  openai: { url: 'https://api.openai.com/v1/audio/transcriptions', modelo: 'gpt-4o-mini-transcribe' },
  groq:   { url: 'https://api.groq.com/openai/v1/audio/transcriptions', modelo: 'whisper-large-v3-turbo' },
};

const OUVEM = Object.keys(TRANSCRICAO).map(id => PROVEDORES[id].nome.split(' ')[0]).join(', ').replace(/, ([^,]+)$/, ' ou $1');

/** { texto, duracao (s), custoUsd } */
export async function transcrever(cfg, buffer, nome = 'audio.ogg') {
  // cfg.ia vem de iaDaConta (chave-ia.js): a IA da conta que mandou o áudio.
  if (!cfg.ia?.chave) throw erroHttp(409, 'Para ouvir áudios, cadastre a chave da sua IA em Ajustes (no app).', 'ia_sem_chave');
  const destino = TRANSCRICAO[cfg.ia.provedor];
  if (!destino) {
    throw erroHttp(409, `A IA da sua conta (${PROVEDORES[cfg.ia.provedor]?.nome ?? cfg.ia.provedor}) não ouve áudio. Mande por texto, ou escolha ${OUVEM} em Ajustes.`, 'voz_sem_suporte');
  }
  const form = new FormData();
  form.append('model', destino.modelo);
  form.append('language', 'pt');
  form.append('file', new Blob([buffer]), nome);

  let resposta;
  try {
    resposta = await fetch(destino.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.ia.chave}` },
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
    custoUsd: cfg.ia.provedor === 'xai' ? (duracao / 3600) * (Number(cfg.sttUsdHora) || 0) : null,
  };
}

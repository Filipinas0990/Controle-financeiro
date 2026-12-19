/* ------------------------------------------------------------------ *
 *  Cliente mínimo do Bot API do Telegram
 *
 *  Só o que o robô usa. Mensagens em HTML (o texto de fora já chega
 *  escapado). O token nunca aparece em erro nem em log: os erros dizem só
 *  o método e a descrição do Telegram.
 * ------------------------------------------------------------------ */

const BASE = 'https://api.telegram.org';

export function criarClienteTelegram(token) {
  async function chamar(metodo, corpo = {}) {
    let resposta;
    try {
      resposta = await fetch(`${BASE}/bot${token}/${metodo}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (falha) {
      throw new Error(`Telegram ${metodo}: sem resposta (${falha.name})`);
    }
    const dados = await resposta.json().catch(() => null);
    if (!dados?.ok) {
      const erro = new Error(`Telegram ${metodo}: ${String(dados?.description ?? resposta.status).slice(0, 200)}`);
      erro.codigoTelegram = dados?.error_code;
      throw erro;
    }
    return dados.result;
  }

  const teclado = botoes => ({ inline_keyboard: botoes?.length ? botoes : [] });
  let eu = null;

  return {
    /** Mensagem nova (HTML). botoes: [[{ text, callback_data } | { text, url }]] */
    enviar: (chatId, html, botoes) => chamar('sendMessage', {
      chat_id: chatId, text: html, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
      ...(botoes?.length && { reply_markup: teclado(botoes) }),
    }),
    /** Troca o texto (e os botões; sem botões, eles somem). */
    editar: (chatId, mensagemId, html, botoes) => chamar('editMessageText', {
      chat_id: chatId, message_id: mensagemId, text: html, parse_mode: 'HTML',
      link_preview_options: { is_disabled: true }, reply_markup: teclado(botoes),
    }),
    responderBotao: (id, texto) => chamar('answerCallbackQuery', { callback_query_id: id, ...(texto && { text: texto }) }),
    apagar: (chatId, mensagemId) => chamar('deleteMessage', { chat_id: chatId, message_id: mensagemId }),
    digitando: chatId => chamar('sendChatAction', { chat_id: chatId, action: 'typing' }),
    /** Baixa um arquivo (até 20 MB, limite do Telegram para robôs). */
    async baixar(fileId) {
      const arquivo = await chamar('getFile', { file_id: fileId });
      let resposta;
      try {
        resposta = await fetch(`${BASE}/file/bot${token}/${arquivo.file_path}`, { signal: AbortSignal.timeout(60_000) });
      } catch (falha) {
        throw new Error(`Telegram download: sem resposta (${falha.name})`);
      }
      if (!resposta.ok) throw new Error(`Telegram download: ${resposta.status}`);
      return Buffer.from(await resposta.arrayBuffer());
    },
    definirWebhook: (url, segredo) => chamar('setWebhook', {
      url, secret_token: segredo, allowed_updates: ['message', 'callback_query'],
    }),
    /** O próprio robô ({ username, ... }), guardado depois da primeira vez. */
    async eu() {
      eu ??= await chamar('getMe');
      return eu;
    },
  };
}

/* ------------------------------------------------------------------ *
 *  /api/v1/eventos: Server-Sent Events
 *
 *  A aba abre um EventSource aqui e recebe "mudanca" sempre que os
 *  dados do usuário mudam (em qualquer aba, aparelho ou réplica), e
 *  "sessao_encerrada" quando a sessão dela é derrubada.
 * ------------------------------------------------------------------ */

export async function rotasEventos(app) {
  app.get('/eventos', { onRequest: app.autenticar, config: { semTrocaDeCookie: true } }, (request, reply) => {
    reply.hijack(); // a partir daqui a resposta é nossa: o Fastify não a fecha
    const resposta = reply.raw;
    resposta.writeHead(200, {
      'Content-Type':      'text/event-stream; charset=utf-8',
      'Cache-Control':     'no-store, no-transform',
      'Connection':        'keep-alive',
      'X-Accel-Buffering': 'no', // proxies: não segurar os eventos no buffer
    });
    resposta.write('retry: 3000\n\n'); // se cair, o navegador tenta de novo em 3 s

    const cancelar = app.central.assinar(request.user.sub, resposta, request.user.sessao);
    // 'close' da resposta = a aba fechou ou a conexão caiu.
    resposta.on('close', cancelar);
  });
}

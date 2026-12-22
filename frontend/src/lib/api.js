/* ------------------------------------------------------------------ *
 *  Cliente HTTP da API (/api/v1)
 *
 *  O cookie de sessão é httpOnly: o navegador manda sozinho, o código
 *  nunca vê o token. Em desenvolvimento o Vite repassa /api para a API
 *  (vite.config.js); em produção, o nginx do servidor faz o mesmo
 *  (deploy/nginx.conf).
 * ------------------------------------------------------------------ */

export class ErroApi extends Error {
  constructor(mensagem, { status = 0, codigo = 'desconhecido' } = {}) {
    super(mensagem);
    this.name   = 'ErroApi';
    this.status = status;
    this.codigo = codigo;
  }
}

/** Versão da API (igual a PREFIXO_API em backend/src/app.js). */
export const PREFIXO = '/api/v1';

let aoPerderSessao = () => {};

/** Quem chamar fica sabendo quando a API responder 401 (sessão expirou). */
export function quandoPerderSessao(fn) {
  aoPerderSessao = fn;
}

export async function api(caminho, { metodo = 'GET', corpo, sinal } = {}) {
  let resposta;
  try {
    resposta = await fetch(`${PREFIXO}${caminho}`, {
      method:      metodo,
      credentials: 'same-origin',
      headers:     corpo !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body:        corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal:      sinal,
    });
  } catch (erro) {
    if (erro.name === 'AbortError') throw erro;
    throw new ErroApi('Sem conexão com o servidor.', { codigo: 'sem_conexao' });
  }

  if (resposta.status === 204) return null;
  const dados = await resposta.json().catch(() => null);
  if (resposta.ok) return dados;

  const erro = new ErroApi(dados?.erro || `Erro ${resposta.status} no servidor.`, {
    status: resposta.status,
    codigo: dados?.codigo,
  });
  if (resposta.status === 401 && erro.codigo === 'sem_sessao') aoPerderSessao();
  throw erro;
}

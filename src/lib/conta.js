import { api } from './api.js';
import { estado, avisarMudanca } from './estado.js';

/* ------------------------------------------------------------------ *
 *  Ajustes da conta (/api/conta)
 *
 *  Cada resposta traz { usuario, ia }: o usuario atualiza o estado na
 *  hora (nome e @ no menu, aviso de chave no assistente). A chave da
 *  xAI só vai (PUT); nunca volta, só "temChave" e os 4 últimos caracteres.
 * ------------------------------------------------------------------ */

export const SENHA_MINIMA = 8;   // igual à da API (api/src/util.js)

function aplicar(resposta) {
  if (resposta?.usuario && estado.usuario) {
    estado.usuario = { ...estado.usuario, ...resposta.usuario };
    avisarMudanca();
  }
  return resposta;
}

export const carregarConta = () => api('/conta').then(aplicar);

/** campos: { nome?, username?, email?, senha_atual? } (trocar o e-mail pede a senha atual). */
export const salvarPerfil = campos => api('/conta', { metodo: 'PATCH', corpo: campos }).then(aplicar);

export const trocarSenha = (atual, nova) => api('/conta/senha', { metodo: 'PUT', corpo: { senha_atual: atual, senha_nova: nova } });

export const salvarChaveIa = chave => api('/conta/chave-ia', { metodo: 'PUT', corpo: { chave } }).then(aplicar);

export const removerChaveIa = () => api('/conta/chave-ia', { metodo: 'DELETE' }).then(aplicar);

/** Para os avisos: a conta precisa cadastrar a chave para usar a IA? */
export const faltaChaveIa = () => !estado.demo && !!estado.usuario && !estado.usuario.ia;

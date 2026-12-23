import { api } from './api.js';
import { estado, avisarMudanca } from './estado.js';

/* ------------------------------------------------------------------ *
 *  Ajustes da conta (/api/v1/conta)
 *
 *  Cada resposta traz { usuario, ia }: o usuario atualiza o estado na
 *  hora (nome e @ no menu, aviso de chave no assistente). A chave da IA
 *  só vai (POST/PUT); nunca volta, só "temChave" e os 4 últimos caracteres.
 * ------------------------------------------------------------------ */

export const SENHA_MINIMA = 8;   // igual à da API (backend/src/util.js)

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

/** Aparelhos conectados: [{ id, aparelho, criada_em, usada_em, atual }] */
export const listarAparelhos = () => api('/sessoes');
export const derrubarAparelho = id => api(`/sessoes/${id}`, { metodo: 'DELETE' });
export const sairDosOutros = () => api('/sessoes', { metodo: 'DELETE' });

/** Confere a chave no provedor e lista os modelos. Sem chave, usa a guardada (mesmo provedor). → { modelos, sugerido } */
export const listarModelosIa = (provedor, chave) =>
  api('/conta/ia/verificacao', { metodo: 'POST', corpo: chave ? { provedor, chave } : { provedor } });

/** Escolhe provedor e modelo; com chave, cadastra (ou troca) a chave também, o que pede a senha. */
export const salvarIa = ({ provedor, modelo, chave, senha }) =>
  api('/conta/ia', { metodo: 'PUT', corpo: chave ? { provedor, modelo, chave, senha_atual: senha } : { provedor, modelo } }).then(aplicar);

export const removerIa = () => api('/conta/ia', { metodo: 'DELETE' }).then(aplicar);

/** Para os avisos: a conta precisa cadastrar a chave para usar a IA? */
export const faltaChaveIa = () => !estado.demo && !!estado.usuario && !estado.usuario.ia;

/* Sessão falsa para os testes de rota: COOKIE_TESTE é a conta 'u'. A de verdade é testada em sessoes.test.js. */

export const COOKIE_TESTE = 'cookie-de-teste';

export function sessoesFalsas() {
  const venceEm = new Date(Date.now() + 86_400_000);
  const nova = async () => ({ id: 's2', cookie: 'cookie-novo', venceEm });
  return {
    conferir: async cookie => (cookie === COOKIE_TESTE ? { id: 's', userId: 'u', venceEm } : null),
    abrir: nova, derrubarOutras: nova, sairDasOutras: nova,
    sair: async () => {}, derrubar: async () => true, listar: async () => [],
  };
}

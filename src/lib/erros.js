/* ------------------------------------------------------------------ *
 *  Erros
 *
 *  A API já responde em português ({ erro, codigo }); aqui só cobrimos
 *  o que não vem dela (rede fora do ar, erro de programação).
 * ------------------------------------------------------------------ */

export function traduzirErro(erro) {
  if (erro?.name === 'ErroApi') return erro.message;
  const msg = String(erro?.message || '').toLowerCase();
  if (msg.includes('failed to fetch') || msg.includes('networkerror')) return 'Sem conexão com o servidor.';
  return erro?.message || 'Erro inesperado. Tente novamente.';
}

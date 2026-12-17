/* ------------------------------------------------------------------ *
 *  Loja mínima: um valor + quem quer saber quando ele muda.
 *  Usada pelas janelas abertas e pelos toasts (ler com useLoja).
 * ------------------------------------------------------------------ */

export function criarLoja(inicial) {
  let valor = inicial;
  const ouvintes = new Set();
  return {
    ler: () => valor,
    definir(proximo) {
      valor = typeof proximo === 'function' ? proximo(valor) : proximo;
      ouvintes.forEach(fn => fn());
    },
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}

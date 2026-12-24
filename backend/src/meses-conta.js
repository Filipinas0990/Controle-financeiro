import { nomeContainer, chaveDoNome } from './compartilhado/meses.js';

/**
 * Linhas de "meses" da conta por chave de mês, criando as que faltam com o
 * mesmo nome que a tela usa ("Dezembro 2026"). Devolve Map(chave → id).
 */
export async function garantirMeses(cliente, userId, contexto, chaves) {
  // O primeiro de cada chave, se a versão antiga deixou nomes repetidos.
  const { rows: meses } = await cliente.query(
    'select id, nome from meses where user_id = $1 and contexto = $2 order by criado_em', [userId, contexto]);
  const porChave = new Map();
  for (const m of meses) {
    const chave = chaveDoNome(m.nome);
    if (chave != null && !porChave.has(chave)) porChave.set(chave, m.id);
  }
  for (const chave of new Set(chaves)) {
    if (porChave.has(chave)) continue;
    const { rows: [novo] } = await cliente.query(
      'insert into meses (user_id, nome, contexto) values ($1, $2, $3) returning id',
      [userId, nomeContainer(chave), contexto]);
    porChave.set(chave, novo.id);
  }
  return porChave;
}

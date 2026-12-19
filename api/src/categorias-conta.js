import { CATEGORIAS } from './compartilhado/categorias-prontas.js';

/* ------------------------------------------------------------------ *
 *  Categorias visíveis de uma conta, para a IA
 *
 *  O mesmo que a tela faz em src/lib/categorias.js (categoriasDe), na
 *  medida do que a IA precisa (id e nome): prontas do espaço da conta com
 *  os ajustes de nome, sem as escondidas, depois as criadas e "Outros" por
 *  último. Usado pelo assistente no app e no Telegram.
 * ------------------------------------------------------------------ */

export async function categoriasParaIa(pool, userId) {
  const { rows: [usuario] } = await pool.query('select tipo from usuarios where id = $1', [userId]);
  const contexto = usuario?.tipo === 'empresa' ? 'empresa' : 'pessoal';
  const { rows } = await pool.query(
    `select tipo, codigo, propria, rotulo, escondida, criado_em from categorias
      where user_id = $1 order by criado_em, id`, [userId]);

  const lista = (tipo) => {
    const linhas = rows.filter(l => l.tipo === tipo);
    const ajustes = new Map(linhas.filter(l => !l.propria).map(l => [l.codigo, l]));
    const prontas = CATEGORIAS[contexto][tipo]
      .map(c => ({ c, ajuste: ajustes.get(c.id) }))
      .filter(({ c, ajuste }) => c.id === 'outros' || !ajuste?.escondida)
      .map(({ c, ajuste }) => ({ id: c.id, rotulo: ajuste?.rotulo || c.rotulo }));
    const criadas = linhas.filter(l => l.propria).map(l => ({ id: l.codigo, rotulo: l.rotulo }));
    return [...prontas.filter(c => c.id !== 'outros'), ...criadas, ...prontas.filter(c => c.id === 'outros')];
  };

  return { contexto, saida: lista('saida'), entrada: lista('entrada') };
}

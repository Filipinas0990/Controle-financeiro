/* ------------------------------------------------------------------ *
 *  Ajudantes das rotas
 * ------------------------------------------------------------------ */

/** Erro com status HTTP, para lançar de dentro das rotas. */
export function erroHttp(status, mensagem, codigo) {
  return Object.assign(new Error(mensagem), { statusCode: status, codigo });
}

/**
 * INSERT de várias linhas com parâmetros ($1, $2…). As colunas vêm da
 * lista fixa `colunas` (nunca do corpo do pedido); a coluna que uma
 * linha não trouxer recebe o default do banco.
 */
export function montarInsert(tabela, colunas, linhas, fixos) {
  const usadas = colunas.filter(c => linhas.some(l => l[c] !== undefined));
  const todas  = [...Object.keys(fixos), ...usadas];
  const valores = [];
  const tuplas = linhas.map(linha => {
    const partes = todas.map(coluna => {
      const valor = coluna in fixos ? fixos[coluna] : linha[coluna];
      if (valor === undefined) return 'default';
      valores.push(valor);
      return `$${valores.length}`;
    });
    return `(${partes.join(', ')})`;
  });
  return {
    texto: `insert into ${tabela} (${todas.join(', ')}) values ${tuplas.join(', ')} returning *`,
    valores,
  };
}

/** UPDATE ... SET só com as colunas permitidas que vieram no corpo. */
export function montarUpdate(tabela, colunas, campos, { id, userId }) {
  const usadas = colunas.filter(c => campos[c] !== undefined);
  // O schema tira do corpo os campos desconhecidos: se não sobrou nada que
  // possa mudar, o pedido é inválido (e não um UPDATE sem SET).
  if (!usadas.length) throw erroHttp(400, 'Nada para alterar: confira os campos enviados.', 'dados_invalidos');
  const valores = usadas.map(c => campos[c]);
  const sets = usadas.map((c, i) => `${c} = $${i + 1}`);
  valores.push(id, userId);
  return {
    texto: `update ${tabela} set ${sets.join(', ')} where id = $${valores.length - 1} and user_id = $${valores.length} returning *`,
    valores,
  };
}

/** Senha mínima: vale para o criar-usuario e para a troca em Ajustes. */
export const SENHA_MINIMA = 8;

/** Tira user_id da resposta: o cliente não precisa dele. */
export const semDono = ({ user_id, ...resto }) => resto;

/* Pedaços de JSON Schema reaproveitados */

export const UUID = { type: 'string', format: 'uuid' };
export const DINHEIRO = { type: 'number', exclusiveMinimum: 0, maximum: 9_999_999_999.99 };
export const TEXTO = (max = 200) => ({ type: 'string', minLength: 1, maxLength: max });
export const TEXTO_OPCIONAL = (max = 200) => ({ type: ['string', 'null'], maxLength: max });

export const PARAM_ID = {
  type: 'object',
  required: ['id'],
  properties: { id: UUID },
};

/** Aceita um objeto ou uma lista deles; sempre devolve lista. */
export const umOuVarios = (item, maxItems = 120) => ({
  anyOf: [item, { type: 'array', items: item, minItems: 1, maxItems }],
});

/** "a,b,c" → ['a','b','c'] sem vazios nem repetidos. */
export function listaDeIds(texto) {
  return [...new Set(String(texto || '').split(',').map(s => s.trim()).filter(Boolean))];
}

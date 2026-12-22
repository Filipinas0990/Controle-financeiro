import { emTransacao } from '../banco.js';
import { erroHttp } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/categorias: categorias criadas e ajustes nas prontas
 *
 *    GET    /categorias                         as linhas da conta
 *    POST   /categorias                         cria { tipo, rotulo, cor, icone, palavras? }
 *    PATCH  /categorias/:tipo/:codigo           ajusta uma pronta ou edita uma criada
 *                                               (só os campos enviados)
 *    DELETE /categorias/:tipo/:codigo?mover_para=X
 *                                               apaga uma criada, movendo os lançamentos
 *
 *  As prontas vivem no app (src/lib/categorias.js); aqui só o que mudou
 *  (veja migracoes/007_categorias.sql).
 * ------------------------------------------------------------------ */

const MAX_CRIADAS = 40;
const SAIDA = 'id, tipo, codigo, propria, rotulo, cor, icone, palavras, escondida, criado_em';

const TIPO     = { type: 'string', enum: ['entrada', 'saida'] };
const CODIGO   = { type: 'string', pattern: '^[a-z0-9_-]{1,40}$' };
const ROTULO   = { type: 'string', minLength: 1, maxLength: 40, pattern: '\\S' };
const COR      = { type: 'string', pattern: '^#[0-9a-f]{6}$' };
const ICONE    = { type: 'string', pattern: '^[a-z-]{1,30}$' };
const PALAVRAS = { type: 'array', maxItems: 20, items: { type: 'string', minLength: 2, maxLength: 30 } };
const anulavel = esquema => ({ ...esquema, type: [esquema.type, 'null'] });

const PARAMS = {
  type: 'object',
  required: ['tipo', 'codigo'],
  properties: { tipo: TIPO, codigo: CODIGO },
};

const semAcento = texto => String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '');
const limparRotulo = rotulo => (rotulo == null ? null : String(rotulo).replace(/\s+/g, ' ').trim());
const limparPalavras = palavras => [...new Set(palavras.map(p => semAcento(p).toLowerCase().replace(/\s+/g, ' ').trim()).filter(p => p.length >= 2))];

/** "Alimentação Fora" → "c-alimentacao-fora"; repetido ganha -2, -3… */
export function gerarCodigo(rotulo, usados) {
  const slug = semAcento(rotulo).toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 30).replace(/-+$/, '') || 'categoria';
  const base = `c-${slug}`;
  if (!usados.has(base)) return base;
  for (let n = 2; ; n++) {
    const codigo = `${base}-${n}`;
    if (!usados.has(codigo)) return codigo;
  }
}

const naoAchou = () => erroHttp(404, 'Categoria não encontrada.', 'categoria_inexistente');

export async function rotasCategorias(app) {
  app.addHook('onRequest', app.autenticar);

  app.get('/categorias', async request => {
    const { rows } = await app.pool.query(
      `select ${SAIDA} from categorias where user_id = $1 order by criado_em, id`, [request.user.sub]);
    return rows;
  });

  app.post('/categorias', {
    schema: {
      body: {
        type: 'object',
        required: ['tipo', 'rotulo', 'cor', 'icone'],
        additionalProperties: false,
        properties: { tipo: TIPO, rotulo: ROTULO, cor: COR, icone: ICONE, palavras: PALAVRAS },
      },
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    const { tipo, rotulo, cor, icone, palavras = [] } = request.body;
    const linha = await emTransacao(app.pool, async cliente => {
      // Uma criação por conta de cada vez: o código e o limite não se atropelam.
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`categorias:${userId}`]);
      const { rows } = await cliente.query('select codigo from categorias where user_id = $1 and propria', [userId]);
      if (rows.length >= MAX_CRIADAS) {
        throw erroHttp(409, `Você chegou ao máximo de ${MAX_CRIADAS} categorias criadas.`, 'limite_categorias');
      }
      const codigo = gerarCodigo(rotulo, new Set(rows.map(r => r.codigo)));
      const { rows: [nova] } = await cliente.query(
        `insert into categorias (user_id, tipo, codigo, propria, rotulo, cor, icone, palavras)
         values ($1, $2, $3, true, $4, $5, $6, $7) returning ${SAIDA}`,
        [userId, tipo, codigo, limparRotulo(rotulo), cor, icone, limparPalavras(palavras)]);
      return nova;
    });
    return reply.code(201).send(linha);
  });

  app.patch('/categorias/:tipo/:codigo', {
    schema: {
      params: PARAMS,
      body: {
        type: 'object',
        minProperties: 1,
        additionalProperties: false,
        properties: {
          rotulo: anulavel(ROTULO), cor: anulavel(COR), icone: anulavel(ICONE),
          palavras: PALAVRAS, escondida: { type: 'boolean' },
        },
      },
    },
  }, async request => {
    const userId = request.user.sub;
    const { tipo, codigo } = request.params;
    const campos = { ...request.body };
    if ('rotulo' in campos) campos.rotulo = limparRotulo(campos.rotulo);
    if ('palavras' in campos) campos.palavras = limparPalavras(campos.palavras);
    if (codigo === 'outros' && campos.escondida === true) {
      throw erroHttp(400, '"Outros" não pode ser escondida: é para onde vai o que não tem lugar.', 'categoria_fixa');
    }

    const nomes = Object.keys(campos);
    if (codigo.startsWith('c-')) {
      // Criada: precisa existir; não se esconde (apaga-se) e não fica sem nome, cor ou ícone.
      const { rows: [atual] } = await app.pool.query(
        'select propria from categorias where user_id = $1 and tipo = $2 and codigo = $3', [userId, tipo, codigo]);
      if (!atual?.propria) throw naoAchou();
      if ('escondida' in campos) throw erroHttp(400, 'Categorias criadas são apagadas, não escondidas.', 'categoria_criada');
      if (['rotulo', 'cor', 'icone'].some(c => c in campos && campos[c] === null)) {
        throw erroHttp(400, 'Categoria criada precisa de nome, cor e ícone.', 'dados_invalidos');
      }
      const sets = nomes.map((c, i) => `${c} = $${i + 4}`);
      const { rows: [linha] } = await app.pool.query(
        `update categorias set ${sets.join(', ')} where user_id = $1 and tipo = $2 and codigo = $3 returning ${SAIDA}`,
        [userId, tipo, codigo, ...nomes.map(c => campos[c])]);
      if (!linha) throw naoAchou();
      return linha;
    }

    // Pronta: cria ou atualiza o ajuste, mexendo só nos campos enviados.
    const valores = {
      rotulo: campos.rotulo ?? null, cor: campos.cor ?? null, icone: campos.icone ?? null,
      palavras: campos.palavras ?? [], escondida: campos.escondida ?? false,
    };
    const { rows: [linha] } = await app.pool.query(
      `insert into categorias (user_id, tipo, codigo, propria, rotulo, cor, icone, palavras, escondida)
       values ($1, $2, $3, false, $4, $5, $6, $7, $8)
       on conflict (user_id, tipo, codigo) do update set ${nomes.map(c => `${c} = excluded.${c}`).join(', ')}
       returning ${SAIDA}`,
      [userId, tipo, codigo, valores.rotulo, valores.cor, valores.icone, valores.palavras, valores.escondida]);
    return linha;
  });

  app.delete('/categorias/:tipo/:codigo', {
    schema: {
      params: PARAMS,
      querystring: {
        type: 'object',
        properties: { mover_para: { type: 'string', pattern: '^([a-z0-9_-]{1,40})?$', default: '' } },
      },
    },
  }, async request => {
    const userId = request.user.sub;
    const { tipo, codigo } = request.params;
    const destino = request.query.mover_para || null;
    if (destino === codigo) throw erroHttp(400, 'Escolha outra categoria para os lançamentos.', 'dados_invalidos');

    return emTransacao(app.pool, async cliente => {
      const { rows: [atual] } = await cliente.query(
        'select propria from categorias where user_id = $1 and tipo = $2 and codigo = $3 and propria',
        [userId, tipo, codigo]);
      if (!atual) throw naoAchou();
      // O código de criada é único nas duas listas, mas um lançamento pode ter trocado de
      // tipo mantendo a categoria: os do mesmo tipo vão para o destino; os do outro, para
      // "sem categoria". Assim nenhum fica apontando para a categoria apagada.
      const { rowCount: movidos } = await cliente.query(
        `update transacoes set categoria = case when tipo = $2 then $4 else null end
          where user_id = $1 and categoria = $3`,
        [userId, tipo, codigo, destino]);
      await cliente.query('delete from limites where user_id = $1 and categoria = $2', [userId, codigo]);
      await cliente.query('delete from categorias where user_id = $1 and tipo = $2 and codigo = $3', [userId, tipo, codigo]);
      return { movidos };
    });
  });
}

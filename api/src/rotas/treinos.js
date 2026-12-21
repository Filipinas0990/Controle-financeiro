import { erroHttp, montarInsert, montarUpdate, semDono, PARAM_ID, TEXTO, TEXTO_OPCIONAL } from '../util.js';
import { GRUPOS, EQUIPAMENTOS, TIPOS_TREINO, PREFERENCIAS_TREINO_PADRAO } from '../compartilhado/treinos.js';

/* ------------------------------------------------------------------ *
 *  /api/v1: treinos
 *
 *    GET|POST          /exercicios          exercícios próprios (os prontos ficam no app)
 *    PATCH|DELETE      /exercicios/:id
 *    GET|POST          /fichas              modelos de treino
 *    PATCH|DELETE      /fichas/:id
 *    GET               /treinos?desde=AAAA-MM-DD   sessões feitas (padrão: último ano)
 *    POST              /treinos             registra uma sessão (ao vivo ou manual)
 *    PATCH|DELETE      /treinos/:id
 *    GET|PUT           /preferencias/treinos   metas do dia e descanso entre séries
 *
 *  As contas (anéis, sequência, evolução, recordes) ficam no app, a partir
 *  das sessões: o servidor só guarda e confere.
 * ------------------------------------------------------------------ */

const MAX_EXERCICIOS = 100;
const MAX_FICHAS = 30;

const GRUPO = { type: 'string', enum: Object.keys(GRUPOS) };
const DATA = { type: 'string', format: 'date' };
const ID_EXERCICIO = { type: 'string', minLength: 1, maxLength: 80 };   // id do catálogo ou uuid próprio
const CARGA = { type: ['number', 'null'], minimum: 0, maximum: 1000 };

const EXERCICIO = {
  nome:        TEXTO(60),
  grupo:       GRUPO,
  equipamento: { type: 'string', enum: Object.keys(EQUIPAMENTOS) },
};

const ITEM_FICHA = {
  type: 'object',
  required: ['exercicio', 'nome', 'series'],
  additionalProperties: false,
  properties: {
    exercicio:  ID_EXERCICIO,
    nome:       TEXTO(60),
    grupo:      GRUPO,
    series:     { type: 'integer', minimum: 1, maximum: 20 },
    reps:       { type: 'string', minLength: 1, maxLength: 15 },   // "10" ou "8-12"
    carga:      CARGA,
    descanso_s: { type: ['integer', 'null'], minimum: 15, maximum: 600 },
  },
};

const FICHA = {
  nome:  TEXTO(60),
  dias:  { type: 'array', maxItems: 7, uniqueItems: true, items: { type: 'integer', minimum: 1, maximum: 7 } },
  itens: { type: 'array', maxItems: 40, items: ITEM_FICHA },
};

const SERIE = {
  type: 'object',
  required: ['exercicio', 'nome', 'reps'],
  additionalProperties: false,
  properties: {
    exercicio: ID_EXERCICIO,
    nome:      TEXTO(60),
    grupo:     GRUPO,
    carga:     CARGA,
    reps:      { type: 'integer', minimum: 0, maximum: 1000 },
    feita:     { type: 'boolean' },
  },
};

const TREINO = {
  ficha_id:     { type: ['string', 'null'], format: 'uuid' },
  tipo:         { type: 'string', enum: Object.keys(TIPOS_TREINO) },
  nome:         TEXTO(60),
  data:         DATA,
  duracao_min:  { type: 'integer', minimum: 1, maximum: 1440 },
  distancia_km: { type: ['number', 'null'], minimum: 0, maximum: 1000 },
  esforco:      { type: ['integer', 'null'], minimum: 1, maximum: 10 },
  notas:        TEXTO_OPCIONAL(1000),
  series:       { type: 'array', maxItems: 300, items: SERIE },
};

const PREFERENCIAS = {
  meta_min:    { type: 'integer', minimum: 5, maximum: 600 },
  meta_series: { type: 'integer', minimum: 1, maximum: 200 },
  meta_km:     { type: 'number', exclusiveMinimum: 0, maximum: 500 },
  descanso_s:  { type: 'integer', minimum: 15, maximum: 600 },
};

const corpo = (propriedades, obrigatorios = []) => ({
  type: 'object', additionalProperties: false, required: obrigatorios, properties: propriedades,
  ...(obrigatorios.length ? {} : { minProperties: 1 }),
});

const limpo = (texto, oque) => {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (!t) throw erroHttp(400, `Dê um nome para ${oque}.`, 'nome_vazio');
  return t;
};

/** jsonb vai como texto: o driver mandaria uma lista JS como array do Postgres. */
const comJson = (campos, ...chaves) => {
  const saida = { ...campos };
  for (const c of chaves) if (saida[c] !== undefined) saida[c] = JSON.stringify(saida[c]);
  return saida;
};

const naoAchou = (oque, codigo) => erroHttp(404, `${oque} não existe mais.`, `${codigo}_inexistente`);

export async function rotasTreinos(app) {
  app.addHook('onRequest', app.autenticar);

  const contar = async (tabela, userId) =>
    (await app.pool.query(`select count(*)::int as n from ${tabela} where user_id = $1`, [userId])).rows[0].n;

  /* ---------- Exercícios próprios ---------- */

  app.get('/exercicios', async request => {
    const { rows } = await app.pool.query('select * from exercicios where user_id = $1 order by lower(nome)', [request.user.sub]);
    return rows.map(semDono);
  });

  const exercicioRepetido = falha => {
    if (falha.code === '23505') throw erroHttp(409, 'Você já tem um exercício com esse nome.', 'exercicio_repetido');
    throw falha;
  };

  app.post('/exercicios', { schema: { body: corpo(EXERCICIO, ['nome', 'grupo']) } }, async (request, reply) => {
    const userId = request.user.sub;
    if (await contar('exercicios', userId) >= MAX_EXERCICIOS) {
      throw erroHttp(409, `Dá para ter até ${MAX_EXERCICIOS} exercícios próprios.`, 'limite_exercicios');
    }
    const dados = { ...request.body, nome: limpo(request.body.nome, 'o exercício') };
    const { texto, valores } = montarInsert('exercicios', ['nome', 'grupo', 'equipamento'], [dados], { user_id: userId });
    const { rows: [criado] } = await app.pool.query(texto, valores).catch(exercicioRepetido);
    return reply.code(201).send(semDono(criado));
  });

  app.patch('/exercicios/:id', { schema: { params: PARAM_ID, body: corpo(EXERCICIO) } }, async request => {
    const campos = { ...request.body };
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'o exercício');
    const { texto, valores } = montarUpdate('exercicios', ['nome', 'grupo', 'equipamento'], campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [exercicio] } = await app.pool.query(texto, valores).catch(exercicioRepetido);
    if (!exercicio) throw naoAchou('Esse exercício', 'exercicio');
    return semDono(exercicio);
  });

  // O histórico guarda o nome de cada série: apagar o exercício não estraga os treinos antigos.
  app.delete('/exercicios/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from exercicios where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Esse exercício', 'exercicio');
    return reply.code(204).send();
  });

  /* ---------- Fichas ---------- */

  app.get('/fichas', async request => {
    const { rows } = await app.pool.query('select * from fichas where user_id = $1 order by criado_em', [request.user.sub]);
    return rows.map(semDono);
  });

  app.post('/fichas', { schema: { body: corpo(FICHA, ['nome', 'itens']) } }, async (request, reply) => {
    const userId = request.user.sub;
    if (await contar('fichas', userId) >= MAX_FICHAS) {
      throw erroHttp(409, `Dá para ter até ${MAX_FICHAS} fichas. Apague uma que não usa mais.`, 'limite_fichas');
    }
    const dados = comJson({ ...request.body, nome: limpo(request.body.nome, 'a ficha') }, 'itens');
    const { texto, valores } = montarInsert('fichas', ['nome', 'dias', 'itens'], [dados], { user_id: userId });
    const { rows: [criada] } = await app.pool.query(texto, valores);
    return reply.code(201).send(semDono(criada));
  });

  app.patch('/fichas/:id', { schema: { params: PARAM_ID, body: corpo(FICHA) } }, async request => {
    const campos = comJson({ ...request.body }, 'itens');
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'a ficha');
    const { texto, valores } = montarUpdate('fichas', ['nome', 'dias', 'itens'], campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [ficha] } = await app.pool.query(texto, valores);
    if (!ficha) throw naoAchou('Essa ficha', 'ficha');
    return semDono(ficha);
  });

  app.delete('/fichas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from fichas where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Essa ficha', 'ficha');
    return reply.code(204).send();
  });

  /* ---------- Sessões ---------- */

  app.get('/treinos', {
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { desde: DATA } } },
  }, async request => {
    const desde = request.query.desde ?? null;
    const { rows } = await app.pool.query(
      `select * from treinos where user_id = $1 and data >= coalesce($2::date, current_date - 366)
        order by data desc, criado_em desc limit 2000`, [request.user.sub, desde]);
    return rows.map(semDono);
  });

  /** Só musculação tem séries; atividade sem séries precisa de tempo (já exigido). */
  function conferirTreino(dados) {
    if (dados.tipo && dados.tipo !== 'forca' && dados.series?.length) {
      throw erroHttp(400, 'Só musculação tem séries.', 'series_fora_de_lugar');
    }
  }

  // Ficha de outra conta: a chave estrangeira composta recusa (vira 404 no tratamento de erros).
  app.post('/treinos', {
    config: { rateLimit: { max: 120, timeWindow: '1 hour' } },
    schema: { body: corpo(TREINO, ['tipo', 'nome', 'data', 'duracao_min']) },
  }, async (request, reply) => {
    conferirTreino(request.body);
    const dados = comJson({ ...request.body, nome: limpo(request.body.nome, 'o treino') }, 'series');
    const colunas = ['ficha_id', 'tipo', 'nome', 'data', 'duracao_min', 'distancia_km', 'esforco', 'notas', 'series'];
    const { texto, valores } = montarInsert('treinos', colunas, [dados], { user_id: request.user.sub });
    const { rows: [criado] } = await app.pool.query(texto, valores);
    return reply.code(201).send(semDono(criado));
  });

  app.patch('/treinos/:id', { schema: { params: PARAM_ID, body: corpo(TREINO) } }, async request => {
    conferirTreino(request.body);
    const campos = comJson({ ...request.body }, 'series');
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'o treino');
    const colunas = ['ficha_id', 'tipo', 'nome', 'data', 'duracao_min', 'distancia_km', 'esforco', 'notas', 'series'];
    const { texto, valores } = montarUpdate('treinos', colunas, campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [treino] } = await app.pool.query(texto, valores);
    if (!treino) throw naoAchou('Esse treino', 'treino');
    return semDono(treino);
  });

  app.delete('/treinos/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from treinos where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Esse treino', 'treino');
    return reply.code(204).send();
  });

  /* ---------- Preferências ---------- */

  app.get('/preferencias/treinos', async request => {
    const { rows: [p] } = await app.pool.query(
      'select meta_min, meta_series, meta_km, descanso_s from preferencias_treino where user_id = $1', [request.user.sub]);
    return p ?? PREFERENCIAS_TREINO_PADRAO;
  });

  app.put('/preferencias/treinos', {
    schema: { body: corpo(PREFERENCIAS, Object.keys(PREFERENCIAS)) },
  }, async request => {
    const { meta_min, meta_series, meta_km, descanso_s } = request.body;
    const { rows: [p] } = await app.pool.query(
      `insert into preferencias_treino (user_id, meta_min, meta_series, meta_km, descanso_s) values ($1, $2, $3, $4, $5)
       on conflict (user_id) do update set meta_min = $2, meta_series = $3, meta_km = $4, descanso_s = $5
       returning meta_min, meta_series, meta_km, descanso_s`,
      [request.user.sub, meta_min, meta_series, meta_km, descanso_s]);
    return p;
  });
}

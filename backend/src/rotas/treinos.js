import { erroHttp, montarInsert, montarUpdate, semDono, PARAM_ID, TEXTO, TEXTO_OPCIONAL } from '../util.js';
import {
  GRUPOS, MUSCULOS_DO_MAPA, EQUIPAMENTOS, NIVEIS, OBJETIVOS, MEDICOES, TIPOS_SERIE, TIPOS_TREINO, MODALIDADES,
  TODAS_MODALIDADES, TIPOS_COM_GPS, MODALIDADES_PROGRAMA, FOCOS, PREFERENCIAS_TREINO_PADRAO,
} from '../compartilhado/treinos.js';

/* ------------------------------------------------------------------ *
 *  /api/v1: treinos
 *
 *    GET|POST          /exercicios          exercícios próprios (os prontos ficam no app)
 *    PATCH|DELETE      /exercicios/:id
 *    GET|POST          /fichas              modelos de treino
 *    PATCH|DELETE      /fichas/:id
 *    GET               /treinos?desde=AAAA-MM-DD   sessões feitas (padrão: último ano)
 *    POST              /treinos             registra uma sessão (ao vivo, manual ou GPS)
 *    PATCH|DELETE      /treinos/:id
 *    GET|POST          /treinos-planejados  calendário do plano (?desde&ate)
 *    PATCH|DELETE      /treinos-planejados/:id
 *    GET|POST          /programas           programa com as sessões planejadas dele
 *    PATCH|DELETE      /programas/:id       apagar leva as sessões planejadas junto
 *    GET               /checkins-treino?desde   check-ins de prontidão (padrão: 90 dias)
 *    PUT               /checkins-treino/:data   o check-in do dia (pede autorização de saúde)
 *    DELETE            /checkins-treino     apaga todos e tira a autorização
 *    GET|PUT|PATCH     /preferencias/treinos   metas, perfil, treino ao vivo, prontidão
 *    DELETE            /modulos/treinos?confirmar=excluir-tudo   apaga tudo de Treinos
 *
 *  As contas (anéis, sequência, prontidão, evolução, recordes) ficam no
 *  app, a partir dos dados: o servidor só guarda e confere.
 * ------------------------------------------------------------------ */

const MAX_EXERCICIOS = 100;
const MAX_FICHAS = 30;
const MAX_PLANEJADOS = 1500;
const MAX_PROGRAMAS = 20;

const GRUPO = { type: 'string', enum: Object.keys(GRUPOS) };
const MUSCULOS = max => ({ type: 'array', maxItems: max, uniqueItems: true, items: { type: 'string', enum: MUSCULOS_DO_MAPA } });
const DATA = { type: 'string', format: 'date' };
const ID_EXERCICIO = { type: 'string', minLength: 1, maxLength: 80 };   // id do catálogo ou uuid próprio
const CARGA = { type: ['number', 'null'], minimum: 0, maximum: 1000 };
const ouNulo = (lista) => ({ type: ['string', 'null'], enum: [...lista, null] });

const EXERCICIO = {
  nome:        TEXTO(60),
  grupo:       GRUPO,
  equipamento: { type: 'string', enum: Object.keys(EQUIPAMENTOS) },
  auxiliares:  { type: 'array', maxItems: 6, uniqueItems: true, items: GRUPO },
  medicao:     { type: 'string', enum: Object.keys(MEDICOES) },
};
const COLUNAS_EXERCICIO = Object.keys(EXERCICIO);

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
    notas:      TEXTO_OPCIONAL(200),
  },
};

const FICHA = {
  nome:  TEXTO(60),
  dias:  { type: 'array', maxItems: 7, uniqueItems: true, items: { type: 'integer', minimum: 1, maximum: 7 } },
  itens: { type: 'array', maxItems: 40, items: ITEM_FICHA },
};

const SERIE = {
  type: 'object',
  required: ['exercicio', 'nome'],
  additionalProperties: false,
  properties: {
    exercicio:   ID_EXERCICIO,
    nome:        TEXTO(60),
    grupo:       GRUPO,
    tipo:        { type: 'string', enum: Object.keys(TIPOS_SERIE) },
    carga:       CARGA,
    reps:        { type: 'integer', minimum: 0, maximum: 1000 },
    tempo_s:     { type: 'integer', minimum: 0, maximum: 86400 },
    distancia_m: { type: 'number', minimum: 0, maximum: 100000 },
    feita:       { type: 'boolean' },
  },
};

const PARCIAL = {
  type: 'object', required: ['metros', 'segundos'], additionalProperties: false,
  properties: { metros: { type: 'integer', minimum: 0, maximum: 100000 }, segundos: { type: 'integer', minimum: 0, maximum: 86400 } },
};

/** Linha simplificada do GPS: [[lat, lon], …] com 5 casas (cerca de 1 m). */
const PERCURSO = {
  type: ['object', 'null'], required: ['linha'], additionalProperties: false,
  properties: {
    linha: {
      type: 'array', minItems: 2, maxItems: 3000,
      items: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number', minimum: -180, maximum: 180 } },
    },
    trechos_sem_sinal: { type: 'integer', minimum: 0, maximum: 1000 },
  },
};

const TREINO = {
  ficha_id:     { type: ['string', 'null'], format: 'uuid' },
  tipo:         { type: 'string', enum: Object.keys(TIPOS_TREINO) },
  modalidade:   ouNulo(TODAS_MODALIDADES),
  nome:         TEXTO(60),
  data:         DATA,
  duracao_min:  { type: 'integer', minimum: 1, maximum: 1440 },
  distancia_km: { type: ['number', 'null'], minimum: 0, maximum: 1000 },
  esforco:      { type: ['integer', 'null'], minimum: 1, maximum: 10 },
  notas:        TEXTO_OPCIONAL(1000),
  series:       { type: 'array', maxItems: 300, items: SERIE },
  piscina_m:    { type: ['integer', 'null'], minimum: 10, maximum: 100 },
  parciais:     { type: 'array', maxItems: 200, items: PARCIAL },
  percurso:     PERCURSO,
};
const COLUNAS_TREINO = Object.keys(TREINO);

const TIPO_PLANEJADO = { type: 'string', enum: [...Object.keys(TIPOS_TREINO), 'descanso'] };

const PLANEJADO = {
  data:         { type: ['string', 'null'], format: 'date' },
  tipo:         TIPO_PLANEJADO,
  nome:         TEXTO(60),
  ficha_id:     { type: ['string', 'null'], format: 'uuid' },
  foco:         ouNulo(Object.keys(FOCOS)),
  distancia_km: { type: ['number', 'null'], minimum: 0, maximum: 1000 },
  duracao_min:  { type: ['integer', 'null'], minimum: 1, maximum: 1440 },
  estado:       { type: 'string', enum: ['planejado', 'pulado'] },
  prova:        { type: 'boolean' },
  notas:        TEXTO_OPCIONAL(500),
};
const COLUNAS_PLANEJADO = Object.keys(PLANEJADO);

const PROGRAMA = {
  nome:       TEXTO(60),
  modalidade: { type: 'string', enum: Object.keys(MODALIDADES_PROGRAMA) },
  inicio:     DATA,
  semanas:    { type: 'integer', minimum: 1, maximum: 26 },
  dias:       { type: 'array', minItems: 1, maxItems: 7, uniqueItems: true, items: { type: 'integer', minimum: 1, maximum: 7 } },
  prova_data: { type: ['string', 'null'], format: 'date' },
  prova_nome: TEXTO_OPCIONAL(60),
};

const PREFERENCIAS = {
  meta_min:          { type: 'integer', minimum: 5, maximum: 600 },
  meta_series:       { type: 'integer', minimum: 1, maximum: 200 },
  meta_km:           { type: 'number', exclusiveMinimum: 0, maximum: 500 },
  descanso_s:        { type: 'integer', minimum: 15, maximum: 600 },
  objetivo:          ouNulo(Object.keys(OBJETIVOS)),
  nivel:             ouNulo(Object.keys(NIVEIS)),
  equipamentos:      { type: 'array', maxItems: 20, uniqueItems: true, items: { type: 'string', enum: Object.keys(EQUIPAMENTOS) } },
  dias_semana:       { type: ['integer', 'null'], minimum: 1, maximum: 7 },
  minutos_sessao:    { type: ['integer', 'null'], minimum: 10, maximum: 240 },
  descanso_auto:     { type: 'boolean' },
  som:               { type: 'boolean' },
  vibrar:            { type: 'boolean' },
  tela_ligada:       { type: 'boolean' },
  serie_padrao:      { type: 'string', enum: Object.keys(TIPOS_SERIE) },
  mostrar_prontidao: { type: 'boolean' },
  prontidao_agenda:  { type: 'boolean' },
  aneis:             { type: 'boolean' },
  poupar:            MUSCULOS(16),
  favoritos:         { type: 'array', maxItems: 300, uniqueItems: true, items: ID_EXERCICIO },
};
const COLUNAS_PREFERENCIAS = Object.keys(PREFERENCIAS);
const METAS = ['meta_min', 'meta_series', 'meta_km', 'descanso_s'];
const LER_PREFERENCIAS = [...COLUNAS_PREFERENCIAS, 'saude_autorizada_em'].join(', ');

const CHECKIN = {
  sono:     { type: ['integer', 'null'], minimum: 1, maximum: 5 },
  energia:  { type: ['integer', 'null'], minimum: 1, maximum: 5 },
  estresse: { type: ['integer', 'null'], minimum: 1, maximum: 5 },
  dores:    MUSCULOS(16),
  autorizo: { type: 'boolean' },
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
  for (const c of chaves) if (saida[c] !== undefined && saida[c] !== null) saida[c] = JSON.stringify(saida[c]);
  return saida;
};

const naoAchou = (oque, codigo) => erroHttp(404, `${oque} não existe mais.`, `${codigo}_inexistente`);

/** Hoje em UTC, com um dia de folga para cada lado (fuso de quem usa). */
function conferirHoje(data) {
  const agora = Date.now();
  const dia = 86_400_000;
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  if (data < iso(agora - dia) || data > iso(agora + dia)) {
    throw erroHttp(400, 'O check-in é só do dia de hoje.', 'data_fora_de_hoje');
  }
}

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
    const { texto, valores } = montarInsert('exercicios', COLUNAS_EXERCICIO, [dados], { user_id: userId });
    const { rows: [criado] } = await app.pool.query(texto, valores).catch(exercicioRepetido);
    return reply.code(201).send(semDono(criado));
  });

  app.patch('/exercicios/:id', { schema: { params: PARAM_ID, body: corpo(EXERCICIO) } }, async request => {
    const campos = { ...request.body };
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'o exercício');
    const { texto, valores } = montarUpdate('exercicios', COLUNAS_EXERCICIO, campos, { id: request.params.id, userId: request.user.sub });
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
        order by data desc, criado_em desc limit 5000`, [request.user.sub, desde]);
    return rows.map(semDono);
  });

  /**
   * Cada tipo com os seus campos: séries só em musculação, piscina e
   * parciais só em natação, percurso só em corrida, caminhada e bike, e a
   * modalidade tem que ser do tipo. No PATCH sem tipo, confere o que der.
   */
  function conferirTreino(dados) {
    const { tipo } = dados;
    if (!tipo) return;
    if (tipo !== 'forca' && dados.series?.length) throw erroHttp(400, 'Só musculação tem séries.', 'series_fora_de_lugar');
    if (tipo !== 'natacao' && (dados.piscina_m != null || dados.parciais?.length)) {
      throw erroHttp(400, 'Piscina e parciais são só de natação.', 'natacao_fora_de_lugar');
    }
    if (!TIPOS_COM_GPS.includes(tipo) && dados.percurso) {
      throw erroHttp(400, 'Percurso é só de corrida, caminhada ou bike.', 'percurso_fora_de_lugar');
    }
    if (dados.modalidade && !(dados.modalidade in MODALIDADES[tipo])) {
      throw erroHttp(400, 'Essa modalidade não é desse tipo de atividade.', 'modalidade_fora_de_lugar');
    }
  }

  // Ficha de outra conta: a chave estrangeira composta recusa (vira 404 no tratamento de erros).
  app.post('/treinos', {
    config: { rateLimit: { max: 120, timeWindow: '1 hour' } },
    schema: { body: corpo(TREINO, ['tipo', 'nome', 'data', 'duracao_min']) },
  }, async (request, reply) => {
    conferirTreino(request.body);
    const dados = comJson({ ...request.body, nome: limpo(request.body.nome, 'o treino') }, 'series', 'parciais', 'percurso');
    const { texto, valores } = montarInsert('treinos', COLUNAS_TREINO, [dados], { user_id: request.user.sub });
    const { rows: [criado] } = await app.pool.query(texto, valores);
    return reply.code(201).send(semDono(criado));
  });

  app.patch('/treinos/:id', { schema: { params: PARAM_ID, body: corpo(TREINO) } }, async request => {
    conferirTreino(request.body);
    const campos = comJson({ ...request.body }, 'series', 'parciais', 'percurso');
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'o treino');
    const { texto, valores } = montarUpdate('treinos', COLUNAS_TREINO, campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [treino] } = await app.pool.query(texto, valores);
    if (!treino) throw naoAchou('Esse treino', 'treino');
    return semDono(treino);
  });

  app.delete('/treinos/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from treinos where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Esse treino', 'treino');
    return reply.code(204).send();
  });

  /* ---------- Plano: treinos planejados ---------- */

  app.get('/treinos-planejados', {
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { desde: DATA, ate: DATA } } },
  }, async request => {
    const { rows } = await app.pool.query(
      `select * from treinos_planejados where user_id = $1
          and (data is null or data between coalesce($2::date, current_date - 70) and coalesce($3::date, current_date + 400))
        order by data nulls first, criado_em limit 3000`,
      [request.user.sub, request.query.desde ?? null, request.query.ate ?? null]);
    return rows.map(semDono);
  });

  /** Descanso não tem ficha nem distância. */
  function conferirPlanejado(dados) {
    if (dados.tipo === 'descanso' && (dados.ficha_id || dados.distancia_km || dados.foco)) {
      throw erroHttp(400, 'Descanso não tem ficha, foco nem distância.', 'descanso_com_treino');
    }
    if (dados.foco && dados.tipo && dados.tipo !== 'forca') {
      throw erroHttp(400, 'Foco é só de musculação.', 'foco_fora_de_lugar');
    }
  }

  app.post('/treinos-planejados', {
    config: { rateLimit: { max: 300, timeWindow: '1 hour' } },
    schema: { body: corpo(PLANEJADO, ['tipo', 'nome']) },
  }, async (request, reply) => {
    const userId = request.user.sub;
    conferirPlanejado(request.body);
    if (await contar('treinos_planejados', userId) >= MAX_PLANEJADOS) {
      throw erroHttp(409, `Dá para ter até ${MAX_PLANEJADOS} treinos planejados. Apague os antigos.`, 'limite_planejados');
    }
    const dados = { ...request.body, nome: limpo(request.body.nome, 'o treino') };
    const { texto, valores } = montarInsert('treinos_planejados', COLUNAS_PLANEJADO, [dados], { user_id: userId });
    const { rows: [criado] } = await app.pool.query(texto, valores);
    return reply.code(201).send(semDono(criado));
  });

  app.patch('/treinos-planejados/:id', { schema: { params: PARAM_ID, body: corpo(PLANEJADO) } }, async request => {
    conferirPlanejado(request.body);
    const campos = { ...request.body };
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'o treino');
    const { texto, valores } = montarUpdate('treinos_planejados', COLUNAS_PLANEJADO, campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [planejado] } = await app.pool.query(texto, valores);
    if (!planejado) throw naoAchou('Esse treino planejado', 'planejado');
    return semDono(planejado);
  });

  app.delete('/treinos-planejados/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from treinos_planejados where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Esse treino planejado', 'planejado');
    return reply.code(204).send();
  });

  /* ---------- Plano: programas ---------- */

  app.get('/programas', async request => {
    const { rows } = await app.pool.query('select * from programas where user_id = $1 order by inicio desc, criado_em desc', [request.user.sub]);
    return rows.map(semDono);
  });

  // O app monta as semanas; aqui o programa e as sessões entram juntos (ou nada entra).
  app.post('/programas', {
    config: { rateLimit: { max: 30, timeWindow: '1 hour' } },
    schema: {
      body: corpo({ ...PROGRAMA, sessoes: { type: 'array', minItems: 1, maxItems: 400, items: corpo(PLANEJADO, ['tipo', 'nome', 'data']) } },
        ['nome', 'modalidade', 'inicio', 'semanas', 'dias', 'sessoes']),
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    const { sessoes, ...programa } = request.body;
    sessoes.forEach(conferirPlanejado);
    if (await contar('programas', userId) >= MAX_PROGRAMAS) {
      throw erroHttp(409, `Dá para ter até ${MAX_PROGRAMAS} programas. Apague um antigo.`, 'limite_programas');
    }
    if (await contar('treinos_planejados', userId) + sessoes.length > MAX_PLANEJADOS) {
      throw erroHttp(409, `Dá para ter até ${MAX_PLANEJADOS} treinos planejados. Apague os antigos.`, 'limite_planejados');
    }
    const cliente = await app.pool.connect();
    try {
      await cliente.query('begin');
      const ins = montarInsert('programas', Object.keys(PROGRAMA), [{ ...programa, nome: limpo(programa.nome, 'o programa') }], { user_id: userId });
      const { rows: [criado] } = await cliente.query(ins.texto, ins.valores);
      const linhas = sessoes.map(s => ({ ...s, nome: limpo(s.nome, 'o treino') }));
      const insS = montarInsert('treinos_planejados', COLUNAS_PLANEJADO, linhas, { user_id: userId, programa_id: criado.id });
      const { rows: criadas } = await cliente.query(insS.texto, insS.valores);
      await cliente.query('commit');
      return reply.code(201).send({ programa: semDono(criado), sessoes: criadas.map(semDono) });
    } catch (falha) {
      await cliente.query('rollback').catch(() => {});
      throw falha;
    } finally {
      cliente.release();
    }
  });

  app.patch('/programas/:id', {
    schema: { params: PARAM_ID, body: corpo({ nome: PROGRAMA.nome, prova_nome: PROGRAMA.prova_nome }) },
  }, async request => {
    const campos = { ...request.body };
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'o programa');
    const { texto, valores } = montarUpdate('programas', ['nome', 'prova_nome'], campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [programa] } = await app.pool.query(texto, valores);
    if (!programa) throw naoAchou('Esse programa', 'programa');
    return semDono(programa);
  });

  app.delete('/programas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from programas where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Esse programa', 'programa');
    return reply.code(204).send();
  });

  /* ---------- Check-in de prontidão ---------- */

  app.get('/checkins-treino', {
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { desde: DATA } } },
  }, async request => {
    const { rows } = await app.pool.query(
      `select data, sono, energia, estresse, dores from checkins_treino
        where user_id = $1 and data >= coalesce($2::date, current_date - 90) order by data desc`,
      [request.user.sub, request.query.desde ?? null]);
    return rows;
  });

  // Dado de saúde: sem autorização guardada, só entra com "autorizo" no pedido (e ela fica guardada).
  app.put('/checkins-treino/:data', {
    config: { rateLimit: { max: 60, timeWindow: '1 hour' } },
    schema: {
      params: { type: 'object', required: ['data'], properties: { data: DATA } },
      body: corpo(CHECKIN),
    },
  }, async request => {
    const userId = request.user.sub;
    const { data } = request.params;
    conferirHoje(data);
    const { autorizo = false, ...respostas } = request.body;
    const { sono = null, energia = null, estresse = null, dores = [] } = respostas;
    if (sono == null && energia == null && estresse == null && !dores.length) {
      throw erroHttp(400, 'Responda pelo menos uma pergunta.', 'checkin_vazio');
    }
    const { rows: [p] } = await app.pool.query('select saude_autorizada_em from preferencias_treino where user_id = $1', [userId]);
    if (!p?.saude_autorizada_em) {
      if (!autorizo) throw erroHttp(400, 'Autorize guardar os dados de saúde para salvar o check-in.', 'autorizacao_necessaria');
      await app.pool.query(
        `insert into preferencias_treino (user_id, saude_autorizada_em) values ($1, now())
         on conflict (user_id) do update set saude_autorizada_em = now()`, [userId]);
    }
    const { rows: [c] } = await app.pool.query(
      `insert into checkins_treino (user_id, data, sono, energia, estresse, dores) values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id, data) do update set sono = $3, energia = $4, estresse = $5, dores = $6, criado_em = now()
       returning data, sono, energia, estresse, dores`,
      [userId, data, sono, energia, estresse, dores]);
    return c;
  });

  app.delete('/checkins-treino', async (request, reply) => {
    const userId = request.user.sub;
    await app.pool.query('delete from checkins_treino where user_id = $1', [userId]);
    await app.pool.query('update preferencias_treino set saude_autorizada_em = null where user_id = $1', [userId]);
    return reply.code(204).send();
  });

  /* ---------- Preferências ---------- */

  const lerPreferencias = async userId => {
    const { rows: [p] } = await app.pool.query(`select ${LER_PREFERENCIAS} from preferencias_treino where user_id = $1`, [userId]);
    return { ...PREFERENCIAS_TREINO_PADRAO, ...p };
  };

  /** Grava só as colunas que vieram (as outras ficam como estão, ou no padrão do banco). */
  async function gravarPreferencias(userId, campos) {
    const colunas = COLUNAS_PREFERENCIAS.filter(c => campos[c] !== undefined);
    // O schema tira os campos desconhecidos: se não sobrou nada, o pedido é inválido.
    if (!colunas.length) throw erroHttp(400, 'Nada para alterar: confira os campos enviados.', 'dados_invalidos');
    const valores = [userId, ...colunas.map(c => campos[c])];
    const { rows: [p] } = await app.pool.query(
      `insert into preferencias_treino (user_id, ${colunas.join(', ')}) values ($1, ${colunas.map((_, i) => `$${i + 2}`).join(', ')})
       on conflict (user_id) do update set ${colunas.map(c => `${c} = excluded.${c}`).join(', ')}
       returning ${LER_PREFERENCIAS}`, valores);
    return { ...PREFERENCIAS_TREINO_PADRAO, ...p };
  }

  app.get('/preferencias/treinos', async request => lerPreferencias(request.user.sub));

  // PUT: as metas do dia vêm sempre (o resto é opcional); PATCH: só o que mudou.
  app.put('/preferencias/treinos', { schema: { body: corpo(PREFERENCIAS, METAS) } },
    async request => gravarPreferencias(request.user.sub, request.body));
  app.patch('/preferencias/treinos', { schema: { body: corpo(PREFERENCIAS) } },
    async request => gravarPreferencias(request.user.sub, request.body));

  /* ---------- Apagar tudo de Treinos ---------- */

  // Sessões, fichas, exercícios, plano, check-ins e ajustes. Tarefas, estudos e o resto da conta ficam.
  app.delete('/modulos/treinos', {
    config: { rateLimit: { max: 5, timeWindow: '1 hour' } },
    schema: {
      querystring: {
        type: 'object', required: ['confirmar'], additionalProperties: false,
        properties: { confirmar: { type: 'string', const: 'excluir-tudo' } },
      },
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    const cliente = await app.pool.connect();
    try {
      await cliente.query('begin');
      for (const tabela of ['treinos_planejados', 'programas', 'treinos', 'fichas', 'exercicios', 'checkins_treino', 'preferencias_treino']) {
        await cliente.query(`delete from ${tabela} where user_id = $1`, [userId]);
      }
      await cliente.query('commit');
    } catch (falha) {
      await cliente.query('rollback').catch(() => {});
      throw falha;
    } finally {
      cliente.release();
    }
    return reply.code(204).send();
  });
}


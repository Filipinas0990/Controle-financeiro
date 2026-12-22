import { erroHttp, montarInsert, montarUpdate, semDono, PARAM_ID, TEXTO, TEXTO_OPCIONAL, UUID } from '../util.js';
import {
  CORES_MATERIA, ORIGENS_ESTUDO, NOTAS, PREFERENCIAS_ESTUDO_PADRAO, agendarCartao, somarDiasIso,
} from '../compartilhado/estudos.js';

/* ------------------------------------------------------------------ *
 *  /api/v1: estudos
 *
 *    GET|POST          /materias
 *    PATCH|DELETE      /materias/:id
 *    GET               /sessoes-estudo?desde=AAAA-MM-DD   (padrão: último ano)
 *    POST              /sessoes-estudo        foco terminado ou registro manual
 *    PATCH|DELETE      /sessoes-estudo/:id
 *    GET|POST          /baralhos              GET traz total e quantos vencem ?hoje=
 *    PATCH|DELETE      /baralhos/:id          apagar leva os cartões junto
 *    GET|POST          /baralhos/:id/cartoes  POST aceita vários de uma vez (importar)
 *    GET               /cartoes-revisao?hoje=&baralho_id=   os que vencem até hoje
 *    PATCH|DELETE      /cartoes-revisao/:id
 *    POST              /cartoes-revisao/:id/respostas   errei|dificil|bom|facil
 *    GET               /revisoes?desde=       placar por dia
 *    GET|PUT           /preferencias/estudos  foco, pausa e metas do dia
 *
 *  "hoje" vem do app (a data do aparelho, no fuso da pessoa); o servidor
 *  só aceita um dia de diferença da data dele.
 * ------------------------------------------------------------------ */

const MAX_MATERIAS = 40;
const MAX_BARALHOS = 60;
const MAX_CARTOES_BARALHO = 2000;

const DATA = { type: 'string', format: 'date' };
const ID_OPCIONAL = { type: ['string', 'null'], format: 'uuid' };

const MATERIA = {
  nome:            TEXTO(60),
  cor:             { type: 'string', enum: Object.keys(CORES_MATERIA) },
  meta_semana_min: { type: ['integer', 'null'], minimum: 10, maximum: 10080 },
  arquivada:       { type: 'boolean' },
};

const SESSAO = {
  materia_id: ID_OPCIONAL,
  origem:     { type: 'string', enum: Object.keys(ORIGENS_ESTUDO) },
  data:       DATA,
  minutos:    { type: 'integer', minimum: 1, maximum: 1440 },
  assunto:    TEXTO_OPCIONAL(120),
  notas:      TEXTO_OPCIONAL(1000),
};

const BARALHO = { nome: TEXTO(60), materia_id: ID_OPCIONAL };

const CARTAO = { frente: TEXTO(500), verso: TEXTO(1000) };
const CARTAO_NOVO = { type: 'object', additionalProperties: false, required: ['frente', 'verso'], properties: CARTAO };

const PREFERENCIAS = {
  foco_min:     { type: 'integer', minimum: 5, maximum: 120 },
  pausa_min:    { type: 'integer', minimum: 1, maximum: 60 },
  meta_min:     { type: 'integer', minimum: 5, maximum: 600 },
  meta_cartoes: { type: 'integer', minimum: 1, maximum: 500 },
};

const corpo = (propriedades, obrigatorios = []) => ({
  type: 'object', additionalProperties: false, required: obrigatorios, properties: propriedades,
  ...(obrigatorios.length ? {} : { minProperties: 1 }),
});

const consulta = propriedades => ({ type: 'object', additionalProperties: false, properties: propriedades });

const limpo = (texto, oque) => {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (!t) throw erroHttp(400, `Dê um nome para ${oque}.`, 'nome_vazio');
  return t;
};

/** Frente e verso: tira espaço das pontas, mas mantém as quebras de linha. */
const textoCartao = (texto, lado) => {
  const t = texto.trim();
  if (!t) throw erroHttp(400, `O cartão precisa de ${lado}.`, 'cartao_vazio');
  return t;
};

/** 404 no padrão da API: "<recurso>_inexistente". */
const naoAchou = (oque, recurso) => erroHttp(404, `${oque} não existe mais.`, `${recurso}_inexistente`);

const hojeUtc = () => new Date().toISOString().slice(0, 10);

/** A data do aparelho pode estar um dia à frente ou atrás da do servidor (fuso). */
function conferirHoje(data) {
  const servidor = hojeUtc();
  if (data < somarDiasIso(servidor, -1) || data > somarDiasIso(servidor, 1)) {
    throw erroHttp(400, 'A data do aparelho parece errada. Confira o relógio e tente de novo.', 'data_fora_de_hoje');
  }
  return data;
}

export async function rotasEstudos(app) {
  app.addHook('onRequest', app.autenticar);

  const contar = async (tabela, userId) =>
    (await app.pool.query(`select count(*)::int as n from ${tabela} where user_id = $1`, [userId])).rows[0].n;

  /* ---------- Matérias ---------- */

  app.get('/materias', async request => {
    const { rows } = await app.pool.query('select * from materias where user_id = $1 order by arquivada, lower(nome)', [request.user.sub]);
    return rows.map(semDono);
  });

  const materiaRepetida = falha => {
    if (falha.code === '23505') throw erroHttp(409, 'Você já tem uma matéria com esse nome.', 'materia_repetida');
    throw falha;
  };

  app.post('/materias', { schema: { body: corpo(MATERIA, ['nome']) } }, async (request, reply) => {
    const userId = request.user.sub;
    if (await contar('materias', userId) >= MAX_MATERIAS) {
      throw erroHttp(409, `Dá para ter até ${MAX_MATERIAS} matérias. Arquive ou apague uma que não estuda mais.`, 'limite_materias');
    }
    const dados = { ...request.body, nome: limpo(request.body.nome, 'a matéria') };
    const { texto, valores } = montarInsert('materias', ['nome', 'cor', 'meta_semana_min', 'arquivada'], [dados], { user_id: userId });
    const { rows: [criada] } = await app.pool.query(texto, valores).catch(materiaRepetida);
    return reply.code(201).send(semDono(criada));
  });

  app.patch('/materias/:id', { schema: { params: PARAM_ID, body: corpo(MATERIA) } }, async request => {
    const campos = { ...request.body };
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'a matéria');
    const { texto, valores } = montarUpdate('materias', ['nome', 'cor', 'meta_semana_min', 'arquivada'], campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [materia] } = await app.pool.query(texto, valores).catch(materiaRepetida);
    if (!materia) throw naoAchou('Essa matéria', 'materia');
    return semDono(materia);
  });

  // As sessões e os baralhos ficam, sem matéria.
  app.delete('/materias/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from materias where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Essa matéria', 'materia');
    return reply.code(204).send();
  });

  /* ---------- Sessões de estudo ---------- */

  app.get('/sessoes-estudo', { schema: { querystring: consulta({ desde: DATA }) } }, async request => {
    const { rows } = await app.pool.query(
      `select * from sessoes_estudo where user_id = $1 and data >= coalesce($2::date, current_date - 366)
        order by data desc, criado_em desc limit 3000`, [request.user.sub, request.query.desde ?? null]);
    return rows.map(semDono);
  });

  const COLUNAS_SESSAO = ['materia_id', 'origem', 'data', 'minutos', 'assunto', 'notas'];
  const textoOpcional = (campos, chave) => {
    if (typeof campos[chave] === 'string') campos[chave] = campos[chave].replace(/\s+/g, ' ').trim() || null;
  };

  // Matéria de outra conta: a chave estrangeira composta recusa (vira 404).
  app.post('/sessoes-estudo', {
    config: { rateLimit: { max: 200, timeWindow: '1 hour' } },
    schema: { body: corpo(SESSAO, ['data', 'minutos']) },
  }, async (request, reply) => {
    const dados = { ...request.body };
    textoOpcional(dados, 'assunto');
    const { texto, valores } = montarInsert('sessoes_estudo', COLUNAS_SESSAO, [dados], { user_id: request.user.sub });
    const { rows: [criada] } = await app.pool.query(texto, valores);
    return reply.code(201).send(semDono(criada));
  });

  app.patch('/sessoes-estudo/:id', { schema: { params: PARAM_ID, body: corpo(SESSAO) } }, async request => {
    const campos = { ...request.body };
    textoOpcional(campos, 'assunto');
    const { texto, valores } = montarUpdate('sessoes_estudo', COLUNAS_SESSAO, campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [sessao] } = await app.pool.query(texto, valores);
    if (!sessao) throw naoAchou('Essa sessão', 'sessao');
    return semDono(sessao);
  });

  app.delete('/sessoes-estudo/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from sessoes_estudo where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Essa sessão', 'sessao');
    return reply.code(204).send();
  });

  /* ---------- Baralhos ---------- */

  app.get('/baralhos', { schema: { querystring: consulta({ hoje: DATA }) } }, async request => {
    const hoje = request.query.hoje ? conferirHoje(request.query.hoje) : null;
    const { rows } = await app.pool.query(
      `select b.*, count(c.id)::int as total,
              count(c.id) filter (where c.vence_em <= coalesce($2::date, current_date))::int as para_hoje,
              count(c.id) filter (where c.revisado_em is null)::int as novos
         from baralhos b left join cartoes_revisao c on c.baralho_id = b.id
        where b.user_id = $1
        group by b.id order by b.criado_em`, [request.user.sub, hoje]);
    return rows.map(semDono);
  });

  const comContagem = b => ({ ...semDono(b), total: 0, para_hoje: 0, novos: 0 });

  app.post('/baralhos', { schema: { body: corpo(BARALHO, ['nome']) } }, async (request, reply) => {
    const userId = request.user.sub;
    if (await contar('baralhos', userId) >= MAX_BARALHOS) {
      throw erroHttp(409, `Dá para ter até ${MAX_BARALHOS} baralhos.`, 'limite_baralhos');
    }
    const dados = { ...request.body, nome: limpo(request.body.nome, 'o baralho') };
    const { texto, valores } = montarInsert('baralhos', ['nome', 'materia_id'], [dados], { user_id: userId });
    const { rows: [criado] } = await app.pool.query(texto, valores);
    return reply.code(201).send(comContagem(criado));
  });

  // Devolve só o baralho: o app mantém as contagens que já tinha.
  app.patch('/baralhos/:id', { schema: { params: PARAM_ID, body: corpo(BARALHO) } }, async request => {
    const campos = { ...request.body };
    if (campos.nome !== undefined) campos.nome = limpo(campos.nome, 'o baralho');
    const { texto, valores } = montarUpdate('baralhos', ['nome', 'materia_id'], campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [baralho] } = await app.pool.query(texto, valores);
    if (!baralho) throw naoAchou('Esse baralho', 'baralho');
    return semDono(baralho);
  });

  app.delete('/baralhos/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from baralhos where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Esse baralho', 'baralho');
    return reply.code(204).send();
  });

  /* ---------- Cartões ---------- */

  async function conferirBaralho(id, userId) {
    const { rows } = await app.pool.query('select id from baralhos where id = $1 and user_id = $2', [id, userId]);
    if (!rows.length) throw naoAchou('Esse baralho', 'baralho');
  }

  app.get('/baralhos/:id/cartoes', { schema: { params: PARAM_ID } }, async request => {
    await conferirBaralho(request.params.id, request.user.sub);
    const { rows } = await app.pool.query(
      `select * from cartoes_revisao where baralho_id = $1 and user_id = $2 order by criado_em, id limit ${MAX_CARTOES_BARALHO}`,
      [request.params.id, request.user.sub]);
    return rows.map(semDono);
  });

  // Cartão novo já vence "ontem": entra na revisão de hoje em qualquer fuso.
  app.post('/baralhos/:id/cartoes', {
    config: { rateLimit: { max: 300, timeWindow: '1 hour' } },
    schema: {
      params: PARAM_ID,
      body: corpo({ cartoes: { type: 'array', minItems: 1, maxItems: 200, items: CARTAO_NOVO } }, ['cartoes']),
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    const baralhoId = request.params.id;
    const { rows: [{ n }] } = await app.pool.query(
      'select count(*)::int as n from cartoes_revisao where baralho_id = $1 and user_id = $2', [baralhoId, userId]);
    if (n + request.body.cartoes.length > MAX_CARTOES_BARALHO) {
      throw erroHttp(409, `Um baralho tem até ${MAX_CARTOES_BARALHO} cartões. Divida em outro baralho.`, 'limite_cartoes');
    }
    const linhas = request.body.cartoes.map(c => ({ frente: textoCartao(c.frente, 'frente'), verso: textoCartao(c.verso, 'verso') }));
    const { texto, valores } = montarInsert('cartoes_revisao', ['frente', 'verso'], linhas,
      { user_id: userId, baralho_id: baralhoId, vence_em: somarDiasIso(hojeUtc(), -1) });
    const { rows } = await app.pool.query(texto, valores);
    return reply.code(201).send(rows.map(semDono));
  });

  app.get('/cartoes-revisao', {
    schema: {
      querystring: consulta({
        hoje: DATA, baralho_id: UUID, limite: { type: 'integer', minimum: 1, maximum: 500, default: 200 },
      }),
    },
  }, async request => {
    const { hoje, baralho_id: baralhoId = null, limite } = request.query;
    const { rows } = await app.pool.query(
      `select * from cartoes_revisao
        where user_id = $1 and vence_em <= coalesce($2::date, current_date) and ($3::uuid is null or baralho_id = $3)
        order by vence_em, random() limit $4`,
      [request.user.sub, hoje ? conferirHoje(hoje) : null, baralhoId, limite]);
    return rows.map(semDono);
  });

  app.patch('/cartoes-revisao/:id', {
    schema: { params: PARAM_ID, body: corpo({ ...CARTAO, baralho_id: UUID }) },
  }, async request => {
    const campos = { ...request.body };
    if (campos.frente !== undefined) campos.frente = textoCartao(campos.frente, 'frente');
    if (campos.verso !== undefined) campos.verso = textoCartao(campos.verso, 'verso');
    const { texto, valores } = montarUpdate('cartoes_revisao', ['frente', 'verso', 'baralho_id'], campos, { id: request.params.id, userId: request.user.sub });
    const { rows: [cartao] } = await app.pool.query(texto, valores);
    if (!cartao) throw naoAchou('Esse cartão', 'cartao');
    return semDono(cartao);
  });

  app.delete('/cartoes-revisao/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from cartoes_revisao where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('Esse cartão', 'cartao');
    return reply.code(204).send();
  });

  /**
   * Resposta da revisão: o servidor calcula quando o cartão volta e soma no
   * placar do dia (na mesma consulta, para um não andar sem o outro).
   */
  app.post('/cartoes-revisao/:id/respostas', {
    config: { rateLimit: { max: 1500, timeWindow: '1 hour' } },
    schema: {
      params: PARAM_ID,
      body: corpo({ nota: { type: 'string', enum: Object.keys(NOTAS) }, data: DATA }, ['nota', 'data']),
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    const { nota } = request.body;
    const data = conferirHoje(request.body.data);
    const { rows: [atual] } = await app.pool.query(
      'select intervalo_dias, facilidade, repeticoes from cartoes_revisao where id = $1 and user_id = $2', [request.params.id, userId]);
    if (!atual) throw naoAchou('Esse cartão', 'cartao');

    const proximo = agendarCartao(atual, nota);
    const { rows: [cartao] } = await app.pool.query(
      `with c as (
         update cartoes_revisao set intervalo_dias = $3, facilidade = $4, repeticoes = $5, vence_em = $6, revisado_em = now()
          where id = $1 and user_id = $2 returning *
       ), placar as (
         insert into revisoes_dia (user_id, data, total, acertos)
         select user_id, $7::date, 1, $8 from c
         on conflict (user_id, data) do update
           set total = revisoes_dia.total + 1, acertos = revisoes_dia.acertos + excluded.acertos
       )
       select * from c`,
      [request.params.id, userId, proximo.intervalo_dias, proximo.facilidade, proximo.repeticoes,
        somarDiasIso(data, proximo.intervalo_dias), data, nota === 'errei' ? 0 : 1]);
    if (!cartao) throw naoAchou('Esse cartão', 'cartao');
    return reply.code(201).send(semDono(cartao));
  });

  app.get('/revisoes', { schema: { querystring: consulta({ desde: DATA }) } }, async request => {
    const { rows } = await app.pool.query(
      `select data, total, acertos from revisoes_dia
        where user_id = $1 and data >= coalesce($2::date, current_date - 366) order by data desc`,
      [request.user.sub, request.query.desde ?? null]);
    return rows;
  });

  /* ---------- Preferências ---------- */

  app.get('/preferencias/estudos', async request => {
    const { rows: [p] } = await app.pool.query(
      'select foco_min, pausa_min, meta_min, meta_cartoes from preferencias_estudo where user_id = $1', [request.user.sub]);
    return p ?? PREFERENCIAS_ESTUDO_PADRAO;
  });

  app.put('/preferencias/estudos', {
    schema: { body: corpo(PREFERENCIAS, Object.keys(PREFERENCIAS)) },
  }, async request => {
    const { foco_min, pausa_min, meta_min, meta_cartoes } = request.body;
    const { rows: [p] } = await app.pool.query(
      `insert into preferencias_estudo (user_id, foco_min, pausa_min, meta_min, meta_cartoes) values ($1, $2, $3, $4, $5)
       on conflict (user_id) do update set foco_min = $2, pausa_min = $3, meta_min = $4, meta_cartoes = $5
       returning foco_min, pausa_min, meta_min, meta_cartoes`,
      [request.user.sub, foco_min, pausa_min, meta_min, meta_cartoes]);
    return p;
  });
}

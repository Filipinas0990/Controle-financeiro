import { emTransacao } from '../banco.js';
import { hojeNoBrasil } from '../ia.js';
import { erroHttp, montarInsert, montarUpdate, semDono, PARAM_ID, UUID } from '../util.js';
import { TIPOS_TREINO } from '../compartilhado/treinos.js';
import {
  CONTEXTOS_META, FORMATOS_META, HORIZONTES, ESTADOS_META, ESTADOS_ABERTOS, AREAS_RODA, FONTES, METRICAS, MOVIMENTOS,
  LIMITES_METAS as LIMITE, periodoDe, prazoDoPeriodo, segundaDe,
} from '../compartilhado/metas.js';

/* ------------------------------------------------------------------ *
 *  /api/v1: metas (com número e prazo), roda da vida e revisões
 *
 *    GET|POST       /metas                 tudo da conta; cada meta vem com
 *                                          resultados (OKR) e marcos. Com fonte,
 *                                          o atual é calculado na hora.
 *    PATCH|DELETE   /metas/:id             { …, estado?, fonte? }
 *    GET            /metas/:id/atividades  histórico (os 60 mais novos)
 *    GET            /metas/andamento?de=&ate=   o que andou no período (revisões)
 *    POST           /metas/:id/resultados  PATCH|DELETE /metas/:id/resultados/:item
 *    POST           /metas/:id/marcos      PATCH|DELETE /metas/:id/marcos/:item
 *    GET            /roda-da-vida          fotos das notas, da mais nova
 *    PUT            /roda-da-vida/:data    { notas: { carreira: 7, … } }
 *    GET            /revisoes-metas
 *    PUT            /revisoes-metas/:tipo/:periodo   { estado, respostas?, adiada_ate? }
 *    GET|PATCH      /preferencias/metas
 *
 *  Contam no limite as abertas (ativas e pausadas); concluir ou arquivar
 *  libera vaga. A fonte só lê dados da própria conta (user_id em toda
 *  consulta); ao concluir, arquivar ou desligar a fonte, o número calculado
 *  fica gravado na meta.
 * ------------------------------------------------------------------ */

const FUSO = 'America/Sao_Paulo';
const NOME = max => ({ type: 'string', minLength: 1, maxLength: max, pattern: '\\S' });
const TEXTO_LIVRE = max => ({ anyOf: [{ type: 'string', maxLength: max }, { type: 'null' }] });
const DATA = { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] };
const NUMERO = { type: 'number', exclusiveMinimum: 0, maximum: 999_999_999_999 };
const ATUAL = { type: 'number', minimum: 0, maximum: 999_999_999_999 };
const UNIDADE = { anyOf: [{ type: 'string', maxLength: 30 }, { type: 'null' }] };
const enumDe = obj => ({ type: 'string', enum: Object.keys(obj) });
const lista = (itens, max) => ({ type: 'array', maxItems: max, uniqueItems: true, items: itens });

const TODAS_METRICAS = [...new Set(Object.values(METRICAS).flatMap(Object.keys))];
const FONTE = {
  anyOf: [{ type: 'null' }, {
    type: 'object', additionalProperties: false, required: ['tipo'],
    properties: {
      tipo: enumDe(FONTES),
      metrica: { type: 'string', enum: TODAS_METRICAS },
      listas: lista(UUID, 20),
      projetos: lista(UUID, 20),
      tipos: lista(enumDe(TIPOS_TREINO), 8),
      materias: lista(UUID, 30),
      movimento: enumDe(MOVIMENTOS),
      categorias: lista({ type: 'string', minLength: 1, maxLength: 40 }, 40),
      espaco: { type: 'string', enum: ['pessoal', 'empresa'] },
    },
  }],
};
const SMART = {
  anyOf: [{ type: 'null' }, {
    type: 'object', additionalProperties: false,
    properties: { especifica: TEXTO_LIVRE(800), atingivel: TEXTO_LIVRE(800), relevante: TEXTO_LIVRE(800) },
  }],
};
const RESULTADO = {
  titulo: { anyOf: [NOME(120), { type: 'null' }] },
  alvo: NUMERO,
  unidade: UNIDADE,
  dinheiro: { type: 'boolean' },
};
const META = {
  titulo: NOME(120),
  contexto: enumDe(CONTEXTOS_META),
  formato: enumDe(FORMATOS_META),
  alvo: NUMERO,
  unidade: UNIDADE,
  dinheiro: { type: 'boolean' },
  atual: ATUAL,
  smart: SMART,
  descricao: TEXTO_LIVRE(5000),
  area: { anyOf: [enumDe(AREAS_RODA), { type: 'null' }] },
  horizonte: enumDe(HORIZONTES),
  periodo: { anyOf: [{ type: 'string', maxLength: 7 }, { type: 'null' }] },
  prazo: DATA,
  inicio: { type: 'string', format: 'date' },
};

const corpo = (propriedades, obrigatorios = []) => ({
  type: 'object', additionalProperties: false, required: obrigatorios, properties: propriedades,
  ...(obrigatorios.length ? {} : { minProperties: 1 }),
});
const PARAM_ITEM = { type: 'object', required: ['id', 'item'], properties: { id: UUID, item: UUID } };

const limpar = texto => (typeof texto === 'string' ? texto.replace(/\s+/g, ' ').trim() : texto);
const limparOpcional = (texto) => {
  if (texto == null) return null;
  const t = String(texto).trim();
  return t || null;
};

const naoAchou = (oque = 'meta') => ({
  meta: erroHttp(404, 'Essa meta não existe mais.', 'meta_inexistente'),
  resultado: erroHttp(404, 'Esse resultado-chave não existe mais.', 'resultado_inexistente'),
  marco: erroHttp(404, 'Esse marco não existe mais.', 'marco_inexistente'),
}[oque]);

/* ---------- Fontes ---------- */

/** Só os campos que valem para o tipo, com a métrica padrão quando falta. */
export function normalizarFonte(f) {
  if (!f) return null;
  const metricas = Object.keys(METRICAS[f.tipo]);
  const metrica = metricas.includes(f.metrica) ? f.metrica : metricas[0];
  if (f.metrica && f.metrica !== metrica) throw erroHttp(400, 'Essa medida não vale para esta fonte.', 'fonte_invalida');
  if (f.tipo === 'tarefas') return { tipo: 'tarefas', metrica, listas: f.listas ?? [], projetos: f.projetos ?? [] };
  if (f.tipo === 'treinos') return { tipo: 'treinos', metrica, tipos: f.tipos ?? [] };
  if (f.tipo === 'estudos') return { tipo: 'estudos', metrica, materias: f.materias ?? [] };
  return { tipo: 'financas', metrica, movimento: f.movimento ?? 'saida', categorias: f.categorias ?? [], espaco: f.espaco ?? 'pessoal' };
}

const arred = (n, casas = 2) => Math.round(Number(n || 0) * 10 ** casas) / 10 ** casas;

/** Quanto a fonte soma de `desde` até `ate` (inclusive; ate nulo = até hoje). Sempre da conta. */
export async function valorDaFonte(db, userId, fonte, desde, ate = null) {
  const f = normalizarFonte(fonte);
  if (f.tipo === 'tarefas') {
    const { rows: [r] } = await db.query(
      `select count(*)::int as valor from tarefas
        where user_id = $1 and estado = 'feita' and excluida_em is null and concluida_em is not null
          and (concluida_em at time zone '${FUSO}')::date >= $2::date
          and ($3::date is null or (concluida_em at time zone '${FUSO}')::date <= $3::date)
          and ((cardinality($4::uuid[]) = 0 and cardinality($5::uuid[]) = 0)
               or lista_id = any($4::uuid[]) or projeto_id = any($5::uuid[]))`,
      [userId, desde, ate, f.listas, f.projetos]);
    return r.valor;
  }
  if (f.tipo === 'treinos') {
    const soma = { sessoes: 'count(*)', minutos: 'coalesce(sum(duracao_min), 0)', km: 'coalesce(sum(distancia_km), 0)' }[f.metrica];
    const { rows: [r] } = await db.query(
      `select ${soma} as valor from treinos
        where user_id = $1 and data >= $2::date and ($3::date is null or data <= $3::date)
          and (cardinality($4::text[]) = 0 or tipo = any($4::text[]))`,
      [userId, desde, ate, f.tipos]);
    return arred(r.valor);
  }
  if (f.tipo === 'estudos') {
    const soma = { minutos: 'coalesce(sum(minutos), 0)', horas: 'coalesce(sum(minutos), 0) / 60.0', sessoes: 'count(*)' }[f.metrica];
    const { rows: [r] } = await db.query(
      `select ${soma} as valor from sessoes_estudo
        where user_id = $1 and data >= $2::date and ($3::date is null or data <= $3::date)
          and (cardinality($4::uuid[]) = 0 or materia_id = any($4::uuid[]))`,
      [userId, desde, ate, f.materias]);
    return arred(r.valor, f.metrica === 'horas' ? 1 : 2);
  }
  const { rows: [r] } = await db.query(
    `select coalesce(sum(t.valor), 0) as valor
       from transacoes t join meses m on m.id = t.mes_id and m.user_id = t.user_id
      where t.user_id = $1 and t.data >= $2::date and ($3::date is null or t.data <= $3::date)
        and t.tipo = $4 and t.status = 'pago' and m.contexto = $5
        and (cardinality($6::text[]) = 0 or t.categoria = any($6::text[]))`,
    [userId, desde, ate, f.movimento, f.espaco, f.categorias]);
  return arred(r.valor);
}

/* ---------- Montar a resposta ---------- */

const aberta = m => ESTADOS_ABERTOS.includes(m.estado);

/** Metas com resultados e marcos; o atual das que têm fonte (e estão abertas) vem calculado. */
async function montar(db, userId, metas, resultados, marcos) {
  const porMeta = (linhas, id) => linhas.filter(x => x.meta_id === id).map(semDono);
  return Promise.all(metas.map(async (m) => {
    const calcular = aberta(m);
    const meta = { ...semDono(m), calculado: !!(m.fonte && calcular) };
    if (meta.calculado) meta.atual = await valorDaFonte(db, userId, m.fonte, m.inicio);
    meta.resultados = await Promise.all(porMeta(resultados, m.id).map(async r => (
      r.fonte && calcular ? { ...r, atual: await valorDaFonte(db, userId, r.fonte, m.inicio), calculado: true } : { ...r, calculado: false }
    )));
    meta.marcos = porMeta(marcos, m.id);
    return meta;
  }));
}

async function lerMetas(db, userId, id = null) {
  const filtro = id ? ' and id = $2' : '';
  const filtroFilho = id ? ' and meta_id = $2' : '';
  const params = id ? [userId, id] : [userId];
  const [{ rows: metas }, { rows: resultados }, { rows: marcos }] = await Promise.all([
    db.query(`select * from metas where user_id = $1${filtro} order by criado_em`, params),
    db.query(`select * from metas_resultados where user_id = $1${filtroFilho} order by ordem, criado_em`, params),
    db.query(`select * from metas_marcos where user_id = $1${filtroFilho} order by ordem, criado_em`, params),
  ]);
  return montar(db, userId, metas, resultados, marcos);
}

async function lerMeta(db, userId, id) {
  const [meta] = await lerMetas(db, userId, id);
  if (!meta) throw naoAchou();
  return meta;
}

const anotar = (db, metaId, userId, tipo, dados = {}) =>
  db.query('insert into metas_atividades (meta_id, user_id, tipo, dados) values ($1, $2, $3, $4)', [metaId, userId, tipo, dados]);

async function conferirAbertas(db, userId) {
  const { rows: [{ abertas, total }] } = await db.query(
    `select count(*) filter (where estado in ('ativa', 'pausada'))::int as abertas, count(*)::int as total
       from metas where user_id = $1`, [userId]);
  if (abertas >= LIMITE.abertas) {
    throw erroHttp(409, `Dá para ter até ${LIMITE.abertas} metas abertas. Conclua ou arquive uma para abrir vaga.`, 'limite_metas');
  }
  if (total >= LIMITE.total) throw erroHttp(409, `Você chegou ao máximo de ${LIMITE.total} metas guardadas.`, 'limite_metas');
}

const PERIODO = {
  ano: /^\d{4}$/,
  trimestre: /^\d{4}-T[1-4]$/,
  mes: /^\d{4}-(0[1-9]|1[0-2])$/,
};

/** Horizonte e período coerentes; sem período, vale o atual. */
function acertarHorizonte(horizonte, periodo, hoje) {
  if (horizonte === 'personalizado') return { horizonte, periodo: null };
  const p = periodo ?? periodoDe(horizonte, hoje);
  if (!PERIODO[horizonte].test(p)) throw erroHttp(400, 'Esse período não combina com o horizonte.', 'periodo_invalido');
  return { horizonte, periodo: p };
}

const SMART_LIMPO = s => (s ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, limparOpcional(v)]).filter(([, v]) => v)) : null);

/* ---------- Rotas ---------- */

export async function rotasMetas(app) {
  app.addHook('onRequest', app.autenticar);

  app.get('/metas', async request => lerMetas(app.pool, request.user.sub));

  app.post('/metas', {
    config: { rateLimit: { max: 120, timeWindow: '15 minutes' } },
    schema: {
      body: corpo({
        ...META,
        resultados: { type: 'array', maxItems: LIMITE.resultadosMax, items: corpo(RESULTADO, ['alvo']) },
      }, ['titulo']),
    },
  }, async (request, reply) => {
    const userId = request.user.sub;
    const b = request.body;
    const hoje = hojeNoBrasil();
    const formato = b.formato ?? 'personalizado';
    const okr = formato === 'okr';
    if (okr && !(b.resultados?.length >= LIMITE.resultadosMin)) {
      throw erroHttp(400, `Um OKR tem de ${LIMITE.resultadosMin} a ${LIMITE.resultadosMax} resultados-chave.`, 'resultados_invalidos');
    }
    if (!okr && b.alvo == null) throw erroHttp(400, 'Diga o alvo: o número que fecha a meta.', 'alvo_vazio');
    const contexto = b.contexto ?? 'vida';
    const h = acertarHorizonte(b.horizonte ?? 'personalizado', b.periodo, hoje);
    const meta = {
      titulo: limpar(b.titulo),
      contexto,
      formato,
      alvo: okr ? null : b.alvo,
      unidade: okr ? null : limparOpcional(b.unidade),
      dinheiro: !okr && !!b.dinheiro,
      atual: okr ? 0 : (b.atual ?? 0),
      smart: formato === 'smart' ? SMART_LIMPO(b.smart) : null,
      descricao: limparOpcional(b.descricao),
      area: contexto === 'vida' ? (b.area ?? null) : null,
      ...h,
      prazo: b.prazo !== undefined ? b.prazo : (h.periodo ? prazoDoPeriodo(h.horizonte, h.periodo) : null),
      inicio: b.inicio ?? hoje,
    };
    const id = await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`metas:${userId}`]);
      await conferirAbertas(cliente, userId);
      const ins = montarInsert('metas', Object.keys(meta), [meta], { user_id: userId });
      const { rows: [criada] } = await cliente.query(ins.texto, ins.valores);
      if (okr) {
        const linhas = b.resultados.map((r, i) => ({
          meta_id: criada.id, titulo: limparOpcional(r.titulo), alvo: r.alvo, unidade: limparOpcional(r.unidade), dinheiro: !!r.dinheiro, ordem: i + 1,
        }));
        const insR = montarInsert('metas_resultados', ['meta_id', 'titulo', 'alvo', 'unidade', 'dinheiro', 'ordem'], linhas, { user_id: userId });
        await cliente.query(insR.texto, insR.valores);
      }
      await anotar(cliente, criada.id, userId, 'criou');
      return criada.id;
    });
    return reply.code(201).send(await lerMeta(app.pool, userId, id));
  });

  app.patch('/metas/:id', {
    schema: {
      params: PARAM_ID,
      body: corpo({ ...META, estado: enumDe(ESTADOS_META), fonte: FONTE }),
    },
  }, async (request) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const b = request.body;
    const hoje = hojeNoBrasil();
    await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`metas:${userId}`]);
      const { rows: [atual] } = await cliente.query('select * from metas where id = $1 and user_id = $2 for update', [id, userId]);
      if (!atual) throw naoAchou();

      const campos = {};
      const notas = [];
      const okr = atual.formato === 'okr';

      if (b.formato !== undefined && b.formato !== atual.formato) {
        if (okr || b.formato === 'okr') throw erroHttp(400, 'Para virar OKR (ou deixar de ser), crie uma meta nova.', 'formato_invalido');
        campos.formato = b.formato;
        if (b.formato !== 'smart') campos.smart = null;
      }
      const formatoFinal = campos.formato ?? atual.formato;
      if (b.titulo !== undefined) campos.titulo = limpar(b.titulo);
      if (b.descricao !== undefined) campos.descricao = limparOpcional(b.descricao);
      if (b.smart !== undefined) campos.smart = formatoFinal === 'smart' ? SMART_LIMPO(b.smart) : null;
      if (b.contexto !== undefined) {
        campos.contexto = b.contexto;
        if (b.contexto === 'trabalho') campos.area = null;
      }
      const contextoFinal = campos.contexto ?? atual.contexto;
      if (b.area !== undefined) campos.area = contextoFinal === 'vida' ? b.area : null;
      if (!okr) {
        if (b.unidade !== undefined) campos.unidade = limparOpcional(b.unidade);
        if (b.dinheiro !== undefined) campos.dinheiro = b.dinheiro;
        if (b.alvo !== undefined && b.alvo !== atual.alvo) { campos.alvo = b.alvo; notas.push(['ajustou', { campo: 'alvo', de: atual.alvo, para: b.alvo }]); }
      }
      if (b.prazo !== undefined && b.prazo !== atual.prazo) { campos.prazo = b.prazo; notas.push(['ajustou', { campo: 'prazo', de: atual.prazo, para: b.prazo }]); }
      if (b.horizonte !== undefined || b.periodo !== undefined) {
        Object.assign(campos, acertarHorizonte(b.horizonte ?? atual.horizonte, b.periodo !== undefined ? b.periodo : (b.horizonte ? null : atual.periodo), hoje));
      }
      if (b.inicio !== undefined) campos.inicio = b.inicio;

      // Fonte: ligar, trocar ou desligar. Ao desligar, o número fica onde estava.
      if (b.fonte !== undefined) {
        if (okr) throw erroHttp(400, 'Num OKR, cada resultado-chave liga a própria fonte.', 'fonte_invalida');
        const nova = normalizarFonte(b.fonte);
        if (!nova && atual.fonte) {
          campos.atual = await valorDaFonte(cliente, userId, atual.fonte, campos.inicio ?? atual.inicio);
          campos.atual_em = new Date();
          notas.push(['desligou_fonte', { tipo: atual.fonte.tipo }]);
        } else if (nova) {
          notas.push(['ligou_fonte', { tipo: nova.tipo }]);
        }
        campos.fonte = nova;
      }
      const fonteFinal = campos.fonte !== undefined ? campos.fonte : atual.fonte;

      if (b.atual !== undefined && !okr) {
        if (fonteFinal) throw erroHttp(400, 'O número desta meta vem da fonte. Desligue a fonte para atualizar à mão.', 'meta_com_fonte');
        if (b.atual !== atual.atual) {
          campos.atual = b.atual;
          campos.atual_em = new Date();
          notas.push(['atualizou', { de: atual.atual, para: b.atual }]);
        }
      }

      if (b.estado !== undefined && b.estado !== atual.estado) {
        const abrindo = ESTADOS_ABERTOS.includes(b.estado) && !ESTADOS_ABERTOS.includes(atual.estado);
        const fechando = !ESTADOS_ABERTOS.includes(b.estado) && ESTADOS_ABERTOS.includes(atual.estado);
        if (abrindo) await conferirAbertas(cliente, userId);
        if (fechando) {
          campos.fechada_em = new Date();
          // Congela o número calculado: depois de fechada, a meta não lê mais a fonte.
          if (fonteFinal) campos.atual = await valorDaFonte(cliente, userId, fonteFinal, campos.inicio ?? atual.inicio);
          const { rows: krs } = await cliente.query('select id, fonte from metas_resultados where meta_id = $1 and user_id = $2 and fonte is not null', [id, userId]);
          for (const k of krs) {
            const valor = await valorDaFonte(cliente, userId, k.fonte, campos.inicio ?? atual.inicio);
            await cliente.query('update metas_resultados set atual = $1 where id = $2 and user_id = $3', [valor, k.id, userId]);
          }
        }
        if (abrindo) campos.fechada_em = null;
        campos.estado = b.estado;
        notas.push(['estado', { de: atual.estado, para: b.estado }]);
      }

      if (!Object.keys(campos).length) return;
      campos.atualizado_em = new Date();
      const { texto, valores } = montarUpdate('metas', Object.keys(campos), campos, { id, userId });
      await cliente.query(texto, valores);
      for (const [tipo, dados] of notas) await anotar(cliente, id, userId, tipo, dados);
    });
    return lerMeta(app.pool, userId, id);
  });

  app.delete('/metas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from metas where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou();
    return reply.code(204).send();
  });

  app.get('/metas/:id/atividades', { schema: { params: PARAM_ID } }, async (request) => {
    const { rows } = await app.pool.query(
      `select id, tipo, dados, criado_em from metas_atividades
        where meta_id = $1 and user_id = $2 order by criado_em desc limit 60`, [request.params.id, request.user.sub]);
    return rows;
  });

  /* ---------- O que andou num período (revisão) ---------- */

  app.get('/metas/andamento', {
    schema: {
      querystring: {
        type: 'object', required: ['de', 'ate'], additionalProperties: false,
        properties: { de: { type: 'string', format: 'date' }, ate: { type: 'string', format: 'date' } },
      },
    },
  }, async (request) => {
    const userId = request.user.sub;
    const { de, ate } = request.query;
    if (de > ate) throw erroHttp(400, 'O início vem antes do fim.', 'periodo_invalido');
    const [{ rows: metas }, { rows: krs }, { rows: manuais }, { rows: marcos }] = await Promise.all([
      app.pool.query(`select id, fonte, inicio from metas where user_id = $1 and estado in ('ativa', 'pausada')`, [userId]),
      app.pool.query(`select r.id, r.meta_id, r.fonte, m.inicio from metas_resultados r join metas m on m.id = r.meta_id
                       where r.user_id = $1 and m.estado in ('ativa', 'pausada')`, [userId]),
      app.pool.query(
        `select meta_id, dados->>'resultado' as resultado,
                sum((dados->>'para')::numeric - (dados->>'de')::numeric) as delta
           from metas_atividades
          where user_id = $1 and tipo = 'atualizou'
            and (criado_em at time zone '${FUSO}')::date between $2::date and $3::date
          group by meta_id, dados->>'resultado'`, [userId, de, ate]),
      app.pool.query(
        `select meta_id, count(*)::int as n from metas_marcos
          where user_id = $1 and concluido_em is not null
            and (concluido_em at time zone '${FUSO}')::date between $2::date and $3::date
          group by meta_id`, [userId, de, ate]),
    ]);
    const desdeDe = inicio => (inicio > de ? inicio : de);
    const saida = new Map();
    const pegar = id => saida.get(id) ?? saida.set(id, { meta_id: id, delta: 0, resultados: {}, marcos: 0 }).get(id);
    for (const m of metas) {
      if (m.fonte && desdeDe(m.inicio) <= ate) pegar(m.id).delta += await valorDaFonte(app.pool, userId, m.fonte, desdeDe(m.inicio), ate);
    }
    for (const k of krs) {
      if (k.fonte && desdeDe(k.inicio) <= ate) {
        const v = await valorDaFonte(app.pool, userId, k.fonte, desdeDe(k.inicio), ate);
        pegar(k.meta_id).resultados[k.id] = (pegar(k.meta_id).resultados[k.id] ?? 0) + v;
      }
    }
    const abertas = new Set(metas.map(m => m.id));
    for (const a of manuais) {
      if (!abertas.has(a.meta_id)) continue;
      if (a.resultado) pegar(a.meta_id).resultados[a.resultado] = (pegar(a.meta_id).resultados[a.resultado] ?? 0) + Number(a.delta);
      else pegar(a.meta_id).delta += Number(a.delta);
    }
    for (const c of marcos) if (abertas.has(c.meta_id)) pegar(c.meta_id).marcos += c.n;
    return [...saida.values()]
      .map(x => ({ ...x, delta: arred(x.delta) }))
      .filter(x => x.delta > 0 || x.marcos > 0 || Object.values(x.resultados).some(v => v > 0));
  });

  /* ---------- Resultados-chave ---------- */

  const metaDoDono = async (db, id, userId) => {
    const { rows: [m] } = await db.query('select id, formato, inicio from metas where id = $1 and user_id = $2 for update', [id, userId]);
    if (!m) throw naoAchou();
    return m;
  };

  app.post('/metas/:id/resultados', { schema: { params: PARAM_ID, body: corpo(RESULTADO, ['alvo']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    await emTransacao(app.pool, async (cliente) => {
      const m = await metaDoDono(cliente, id, userId);
      if (m.formato !== 'okr') throw erroHttp(400, 'Só OKR tem resultados-chave.', 'formato_invalido');
      const { rows: [{ total, ordem }] } = await cliente.query(
        'select count(*)::int as total, coalesce(max(ordem), 0) + 1 as ordem from metas_resultados where meta_id = $1 and user_id = $2', [id, userId]);
      if (total >= LIMITE.resultadosMax) throw erroHttp(409, `Use de ${LIMITE.resultadosMin} a ${LIMITE.resultadosMax} resultados-chave.`, 'limite_resultados');
      const b = request.body;
      const ins = montarInsert('metas_resultados', ['meta_id', 'titulo', 'alvo', 'unidade', 'dinheiro', 'ordem'],
        [{ meta_id: id, titulo: limparOpcional(b.titulo), alvo: b.alvo, unidade: limparOpcional(b.unidade), dinheiro: !!b.dinheiro, ordem }], { user_id: userId });
      await cliente.query(ins.texto, ins.valores);
    });
    return reply.code(201).send(await lerMeta(app.pool, userId, id));
  });

  app.patch('/metas/:id/resultados/:item', {
    schema: { params: PARAM_ITEM, body: corpo({ ...RESULTADO, atual: ATUAL, fonte: FONTE, ordem: { type: 'number' } }) },
  }, async (request) => {
    const userId = request.user.sub;
    const { id, item } = request.params;
    const b = request.body;
    await emTransacao(app.pool, async (cliente) => {
      const m = await metaDoDono(cliente, id, userId);
      const { rows: [r] } = await cliente.query('select * from metas_resultados where id = $1 and meta_id = $2 and user_id = $3 for update', [item, id, userId]);
      if (!r) throw naoAchou('resultado');
      const campos = {};
      const notas = [];
      const nome = limparOpcional(b.titulo ?? r.titulo) ?? `${r.alvo}${r.unidade ? ` ${r.unidade}` : ''}`;
      if (b.titulo !== undefined) campos.titulo = limparOpcional(b.titulo);
      if (b.alvo !== undefined) campos.alvo = b.alvo;
      if (b.unidade !== undefined) campos.unidade = limparOpcional(b.unidade);
      if (b.dinheiro !== undefined) campos.dinheiro = b.dinheiro;
      if (b.ordem !== undefined) campos.ordem = b.ordem;
      if (b.fonte !== undefined) {
        const nova = normalizarFonte(b.fonte);
        if (!nova && r.fonte) {
          campos.atual = await valorDaFonte(cliente, userId, r.fonte, m.inicio);
          campos.atual_em = new Date();
          notas.push(['desligou_fonte', { tipo: r.fonte.tipo, resultado: item, nome }]);
        } else if (nova) notas.push(['ligou_fonte', { tipo: nova.tipo, resultado: item, nome }]);
        campos.fonte = nova;
      }
      const fonteFinal = campos.fonte !== undefined ? campos.fonte : r.fonte;
      if (b.atual !== undefined) {
        if (fonteFinal) throw erroHttp(400, 'O número deste resultado vem da fonte. Desligue a fonte para atualizar à mão.', 'meta_com_fonte');
        if (b.atual !== r.atual) {
          campos.atual = b.atual;
          campos.atual_em = new Date();
          notas.push(['atualizou', { de: r.atual, para: b.atual, resultado: item, nome }]);
        }
      }
      if (!Object.keys(campos).length) return;
      const sets = Object.keys(campos).map((c, i) => `${c} = $${i + 1}`);
      await cliente.query(`update metas_resultados set ${sets.join(', ')} where id = $${sets.length + 1} and user_id = $${sets.length + 2}`,
        [...Object.values(campos), item, userId]);
      await cliente.query('update metas set atualizado_em = now() where id = $1 and user_id = $2', [id, userId]);
      for (const [tipo, dados] of notas) await anotar(cliente, id, userId, tipo, dados);
    });
    return lerMeta(app.pool, userId, id);
  });

  app.delete('/metas/:id/resultados/:item', { schema: { params: PARAM_ITEM } }, async (request) => {
    const userId = request.user.sub;
    const { id, item } = request.params;
    await emTransacao(app.pool, async (cliente) => {
      await metaDoDono(cliente, id, userId);
      const { rows: [{ total }] } = await cliente.query('select count(*)::int as total from metas_resultados where meta_id = $1 and user_id = $2', [id, userId]);
      if (total <= LIMITE.resultadosMin) throw erroHttp(409, `Um OKR precisa de pelo menos ${LIMITE.resultadosMin} resultados-chave.`, 'minimo_resultados');
      const { rowCount } = await cliente.query('delete from metas_resultados where id = $1 and meta_id = $2 and user_id = $3', [item, id, userId]);
      if (!rowCount) throw naoAchou('resultado');
    });
    return lerMeta(app.pool, userId, id);
  });

  /* ---------- Marcos ---------- */

  app.post('/metas/:id/marcos', { schema: { params: PARAM_ID, body: corpo({ titulo: NOME(120) }, ['titulo']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    await emTransacao(app.pool, async (cliente) => {
      await metaDoDono(cliente, id, userId);
      const { rows: [{ total, ordem }] } = await cliente.query(
        'select count(*)::int as total, coalesce(max(ordem), 0) + 1 as ordem from metas_marcos where meta_id = $1 and user_id = $2', [id, userId]);
      if (total >= LIMITE.marcos) throw erroHttp(409, `Dá para ter até ${LIMITE.marcos} marcos por meta.`, 'limite_marcos');
      await cliente.query('insert into metas_marcos (meta_id, user_id, titulo, ordem) values ($1, $2, $3, $4)', [id, userId, limpar(request.body.titulo), ordem]);
    });
    return reply.code(201).send(await lerMeta(app.pool, userId, id));
  });

  app.patch('/metas/:id/marcos/:item', {
    schema: { params: PARAM_ITEM, body: corpo({ titulo: NOME(120), concluido: { type: 'boolean' }, ordem: { type: 'number' } }) },
  }, async (request) => {
    const userId = request.user.sub;
    const { id, item } = request.params;
    const b = request.body;
    await emTransacao(app.pool, async (cliente) => {
      await metaDoDono(cliente, id, userId);
      const { rows: [mc] } = await cliente.query('select * from metas_marcos where id = $1 and meta_id = $2 and user_id = $3 for update', [item, id, userId]);
      if (!mc) throw naoAchou('marco');
      const campos = {};
      if (b.titulo !== undefined) campos.titulo = limpar(b.titulo);
      if (b.ordem !== undefined) campos.ordem = b.ordem;
      if (b.concluido !== undefined && b.concluido !== !!mc.concluido_em) {
        campos.concluido_em = b.concluido ? new Date() : null;
        await anotar(cliente, id, userId, 'marco', { titulo: campos.titulo ?? mc.titulo, concluido: b.concluido });
      }
      if (!Object.keys(campos).length) return;
      const sets = Object.keys(campos).map((c, i) => `${c} = $${i + 1}`);
      await cliente.query(`update metas_marcos set ${sets.join(', ')} where id = $${sets.length + 1} and user_id = $${sets.length + 2}`,
        [...Object.values(campos), item, userId]);
    });
    return lerMeta(app.pool, userId, id);
  });

  app.delete('/metas/:id/marcos/:item', { schema: { params: PARAM_ITEM } }, async (request) => {
    const userId = request.user.sub;
    const { id, item } = request.params;
    const { rowCount } = await app.pool.query('delete from metas_marcos where id = $1 and meta_id = $2 and user_id = $3', [item, id, userId]);
    if (!rowCount) throw naoAchou('marco');
    return lerMeta(app.pool, userId, id);
  });

  /* ---------- Roda da vida ---------- */

  app.get('/roda-da-vida', async (request) => {
    const { rows } = await app.pool.query(
      'select id, data, notas, criado_em from roda_notas where user_id = $1 order by data desc limit 120', [request.user.sub]);
    return rows;
  });

  const NOTAS = {
    type: 'object', additionalProperties: false, minProperties: 1,
    properties: Object.fromEntries(Object.keys(AREAS_RODA).map(k => [k, { type: 'integer', minimum: 1, maximum: 10 }])),
  };

  app.put('/roda-da-vida/:data', {
    schema: {
      params: { type: 'object', required: ['data'], properties: { data: { type: 'string', format: 'date' } } },
      body: corpo({ notas: NOTAS }, ['notas']),
    },
  }, async (request) => {
    const { data } = request.params;
    if (data > hojeNoBrasil()) throw erroHttp(400, 'A nota é de hoje ou de um dia que já passou.', 'data_invalida');
    if (!Object.keys(request.body.notas).length) throw erroHttp(400, 'Dê nota a pelo menos uma área.', 'dados_invalidos');
    const { rows: [linha] } = await app.pool.query(
      `insert into roda_notas (user_id, data, notas) values ($1, $2, $3)
         on conflict (user_id, data) do update set notas = excluded.notas
       returning id, data, notas, criado_em`, [request.user.sub, data, request.body.notas]);
    return linha;
  });

  /* ---------- Revisões ---------- */

  app.get('/revisoes-metas', async (request) => {
    const { rows } = await app.pool.query(
      `select id, tipo, periodo, estado, respostas, adiada_ate, feita_em, criado_em, atualizado_em
         from revisoes_metas where user_id = $1 order by periodo desc, tipo limit 200`, [request.user.sub]);
    return rows;
  });

  app.put('/revisoes-metas/:tipo/:periodo', {
    schema: {
      params: {
        type: 'object', required: ['tipo', 'periodo'],
        properties: { tipo: { type: 'string', enum: ['semana', 'mes'] }, periodo: { type: 'string', maxLength: 10 } },
      },
      body: corpo({
        estado: { type: 'string', enum: ['rascunho', 'adiada', 'feita', 'dispensada'] },
        respostas: {
          type: 'object', additionalProperties: false,
          properties: { andou: TEXTO_LIVRE(1500), travou: TEXTO_LIVRE(1500), ajuste: TEXTO_LIVRE(1500) },
        },
        adiada_ate: DATA,
      }, ['estado']),
    },
  }, async (request) => {
    const { tipo, periodo } = request.params;
    const valido = tipo === 'semana'
      ? /^\d{4}-\d{2}-\d{2}$/.test(periodo) && segundaDe(periodo) === periodo
      : PERIODO.mes.test(periodo);
    if (!valido) throw erroHttp(400, 'Esse período não existe para esta revisão.', 'periodo_invalido');
    const b = request.body;
    const respostas = b.respostas
      ? Object.fromEntries(Object.entries(b.respostas).map(([k, v]) => [k, limparOpcional(v)]).filter(([, v]) => v))
      : null;
    const adiada = b.estado === 'adiada' ? (b.adiada_ate ?? null) : null;
    if (b.estado === 'adiada' && !adiada) throw erroHttp(400, 'Diga até quando adiar.', 'dados_invalidos');
    const { rows: [linha] } = await app.pool.query(
      `insert into revisoes_metas (user_id, tipo, periodo, estado, respostas, adiada_ate, feita_em)
            values ($1, $2, $3, $4::text, coalesce($5::jsonb, '{}'::jsonb), $6, case when $4::text = 'feita' then now() end)
       on conflict (user_id, tipo, periodo) do update set
            estado = excluded.estado,
            respostas = coalesce($5::jsonb, revisoes_metas.respostas),
            adiada_ate = excluded.adiada_ate,
            feita_em = case when excluded.estado = 'feita' then now() else null end,
            atualizado_em = now()
       returning id, tipo, periodo, estado, respostas, adiada_ate, feita_em, criado_em, atualizado_em`,
      [request.user.sub, tipo, periodo, b.estado, respostas ? JSON.stringify(respostas) : null, adiada]);
    return linha;
  });

  /* ---------- Preferências ---------- */

  const PADRAO = { formato_padrao: 'personalizado', dia_semana: 0, dia_mes: 'ultimo', areas: {}, atalhos: true };
  const COLUNAS_PREF = Object.keys(PADRAO);

  app.get('/preferencias/metas', async (request) => {
    const { rows: [p] } = await app.pool.query(`select ${COLUNAS_PREF.join(', ')} from preferencias_metas where user_id = $1`, [request.user.sub]);
    return p ?? PADRAO;
  });

  const AREA_PREF = {
    type: 'object', additionalProperties: false,
    properties: { nome: TEXTO_LIVRE(40), oculta: { type: 'boolean' } },
  };

  app.patch('/preferencias/metas', {
    schema: {
      body: corpo({
        formato_padrao: enumDe(FORMATOS_META),
        dia_semana: { type: 'integer', minimum: 0, maximum: 6 },
        dia_mes: { type: 'string', enum: ['ultimo', '1', '5', '15'] },
        areas: { type: 'object', additionalProperties: false, properties: Object.fromEntries(Object.keys(AREAS_RODA).map(k => [k, AREA_PREF])) },
        atalhos: { type: 'boolean' },
      }),
    },
  }, async (request) => {
    const b = { ...request.body };
    if (b.areas) {
      b.areas = Object.fromEntries(Object.entries(b.areas).map(([k, v]) => {
        const nome = limparOpcional(v.nome);
        return [k, { ...(nome && nome !== AREAS_RODA[k] && { nome }), ...(v.oculta && { oculta: true }) }];
      }).filter(([, v]) => Object.keys(v).length));
      if (Object.keys(b.areas).filter(k => b.areas[k].oculta).length >= Object.keys(AREAS_RODA).length) {
        throw erroHttp(400, 'Deixe pelo menos uma área aparecendo.', 'dados_invalidos');
      }
    }
    const usadas = COLUNAS_PREF.filter(c => b[c] !== undefined);
    const valores = usadas.map(c => (c === 'areas' ? JSON.stringify(b[c]) : b[c]));
    const { rows: [p] } = await app.pool.query(
      `insert into preferencias_metas (user_id, ${usadas.join(', ')}) values ($1, ${usadas.map((_, i) => `$${i + 2}`).join(', ')})
         on conflict (user_id) do update set ${usadas.map(c => `${c} = excluded.${c}`).join(', ')}, atualizado_em = now()
       returning ${COLUNAS_PREF.join(', ')}`,
      [request.user.sub, ...valores]);
    return p;
  });
}

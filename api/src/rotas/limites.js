import { emTransacao } from '../banco.js';
import { DINHEIRO } from '../util.js';

/* ------------------------------------------------------------------ *
 *  /api/v1/limites: limite de gastos por categoria
 *
 *  O limite tem vigência: cada linha vale do mês dela até a próxima
 *  linha da mesma categoria (veja migracoes/003_limites.sql). Por isso
 *  mudar o limite de um mês não reescreve os meses anteriores.
 *
 *    GET    /limites                              todas as linhas da conta
 *    PUT    /limites/:categoria                   define (cria ou altera) a partir de um mês
 *    DELETE /limites/:categoria?mes=AAAA-MM       remove a partir de um mês
 *
 *  Com so_este_mes, PUT e DELETE mudam só aquele mês: no seguinte volta
 *  o limite que valia antes.
 * ------------------------------------------------------------------ */

const MES = { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' };   // "2026-12"

const PARAM_CATEGORIA = {
  type: 'object',
  required: ['categoria'],
  properties: { categoria: { type: 'string', pattern: '^[a-z0-9_-]{1,40}$' } },
};

/** "2026-12" → "2027-01" */
function mesSeguinte(mes) {
  const [ano, m] = mes.split('-').map(Number);
  return m === 12 ? `${ano + 1}-01` : `${ano}-${String(m + 1).padStart(2, '0')}`;
}

/**
 * Linha do tempo de uma categoria depois de mudar o limite de `mes`.
 *
 * pontos: [{ mes: 'AAAA-MM', valor: number | null }], em qualquer ordem.
 * Devolve a lista em ordem e enxuta: sem um ponto que repete o valor do
 * anterior, nem "sem limite" no começo (os dois não mudam nada).
 */
export function novaLinhaDoTempo(pontos, mes, valor, soEsteMes = false) {
  const mapa = new Map(pontos.map(p => [p.mes, p.valor]));
  const vigente = alvo => {
    let achado = null;
    for (const m of mapa.keys()) if (m <= alvo && (achado == null || m > achado)) achado = m;
    return achado == null ? null : mapa.get(achado);
  };

  // O mês seguinte fica com o limite de antes da mudança (lido antes de mudar).
  if (soEsteMes) {
    const seguinte = mesSeguinte(mes);
    if (!mapa.has(seguinte)) mapa.set(seguinte, vigente(mes));
  }
  mapa.set(mes, valor);

  const enxuta = [];
  let anterior = null;
  for (const [m, v] of [...mapa].sort(([a], [b]) => a.localeCompare(b))) {
    if (v === anterior) continue;
    enxuta.push({ mes: m, valor: v });
    anterior = v;
  }
  return enxuta;
}

/** Aplica a mudança no banco, numa transação só, e devolve a linha do tempo nova. */
async function aplicar(pool, userId, categoria, { mes, valor, soEsteMes }) {
  return emTransacao(pool, async cliente => {
    // Uma mudança por categoria de cada vez: duas abas salvando juntas não se atropelam.
    await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`limites:${userId}:${categoria}`]);

    const { rows } = await cliente.query(
      `select to_char(mes, 'YYYY-MM') as mes, valor from limites
        where user_id = $1 and categoria = $2`, [userId, categoria]);
    const pontos = novaLinhaDoTempo(rows, mes, valor, soEsteMes);

    const ficam = new Set(pontos.map(p => p.mes));
    const saem = rows.filter(r => !ficam.has(r.mes)).map(r => `${r.mes}-01`);
    if (saem.length) {
      await cliente.query(
        'delete from limites where user_id = $1 and categoria = $2 and mes = any($3::date[])',
        [userId, categoria, saem]);
    }

    if (pontos.length) {
      const valores = [userId, categoria];
      const tuplas = pontos.map(p => {
        valores.push(`${p.mes}-01`, p.valor);
        return `($1, $2, $${valores.length - 1}, $${valores.length})`;
      });
      await cliente.query(
        `insert into limites (user_id, categoria, mes, valor) values ${tuplas.join(', ')}
         on conflict (user_id, categoria, mes) do update set valor = excluded.valor
         where limites.valor is distinct from excluded.valor`, valores);
    }
    return { categoria, pontos };
  });
}

export async function rotasLimites(app) {
  app.addHook('onRequest', app.autenticar);

  app.get('/limites', async request => {
    const { rows } = await app.pool.query(
      `select id, categoria, to_char(mes, 'YYYY-MM') as mes, valor, criado_em
         from limites where user_id = $1
        order by categoria, mes`, [request.user.sub]);
    return rows;
  });

  app.put('/limites/:categoria', {
    schema: {
      params: PARAM_CATEGORIA,
      body: {
        type: 'object',
        required: ['mes', 'valor'],
        additionalProperties: false,
        properties: { mes: MES, valor: DINHEIRO, so_este_mes: { type: 'boolean', default: false } },
      },
    },
  }, async request => {
    const { mes, valor, so_este_mes: soEsteMes } = request.body;
    return aplicar(app.pool, request.user.sub, request.params.categoria, { mes, valor, soEsteMes });
  });

  app.delete('/limites/:categoria', {
    schema: {
      params: PARAM_CATEGORIA,
      querystring: {
        type: 'object',
        required: ['mes'],
        properties: { mes: MES, so_este_mes: { type: 'boolean', default: false } },
      },
    },
  }, async request => {
    const { mes, so_este_mes: soEsteMes } = request.query;
    return aplicar(app.pool, request.user.sub, request.params.categoria, { mes, valor: null, soEsteMes });
  });
}

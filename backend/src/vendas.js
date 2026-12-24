import { chaveDoIso } from './compartilhado/meses.js';
import { nomeSimples } from './compartilhado/empresa.js';
import { garantirMeses } from './meses-conta.js';

/* ------------------------------------------------------------------ *
 *  Vendas → banco e caixa
 *
 *  A venda (manual, planilha ou PDV) fica em "vendas". No caixa entra uma
 *  receita por dia e loja com o total, refeita a cada mudança. Tudo na
 *  mesma transação, com a conta travada: duas vendas ao mesmo tempo não
 *  deixam o total errado.
 * ------------------------------------------------------------------ */

/** Uma escrita de vendas por vez em cada conta (até o fim da transação). */
export const travarVendas = (cliente, userId) =>
  cliente.query("select pg_advisory_xact_lock(hashtextextended('vendas:' || $1::text, 0))", [userId]);

/** Refaz a receita do dia de cada { data, loja_id }. */
export async function sincronizarCaixa(cliente, userId, pares) {
  const unicos = [...new Map(pares.map(p => [`${p.data}|${p.loja_id ?? ''}`, p])).values()];
  if (!unicos.length) return;
  const { rows: [perfil] } = await cliente.query('select vendas_no_caixa from empresa_perfil where user_id = $1', [userId]);
  const ligado = perfil?.vendas_no_caixa !== false;
  const datas = unicos.map(p => p.data);
  const lojas = unicos.map(p => p.loja_id ?? null);

  const { rows: totais } = ligado ? await cliente.query(
    `select p.data::text as data, p.loja_id, sum(v.valor) as total, count(*)::int as qtd
       from unnest($2::date[], $3::uuid[]) as p(data, loja_id)
       join vendas v on v.user_id = $1 and v.data = p.data and v.loja_id is not distinct from p.loja_id and v.situacao = 'concluida'
      group by p.data, p.loja_id`, [userId, datas, lojas]) : { rows: [] };

  // Dias que ficaram sem venda perdem a receita.
  await cliente.query(
    `delete from transacoes t using unnest($2::date[], $3::uuid[]) as p(data, loja_id)
      where t.user_id = $1 and t.origem = 'vendas' and t.data = p.data and t.loja_id is not distinct from p.loja_id
        and not exists (select 1 from unnest($4::date[], $5::uuid[]) as f(data, loja_id)
                         where f.data = p.data and f.loja_id is not distinct from p.loja_id)`,
    [userId, datas, lojas, totais.map(t => t.data), totais.map(t => t.loja_id)]);
  if (!totais.length) return;

  const meses = await garantirMeses(cliente, userId, 'empresa', totais.map(t => chaveDoIso(t.data)));
  await cliente.query(
    `insert into transacoes (user_id, mes_id, descricao, valor, valor_restante, tipo, categoria, data, status, loja_id, origem)
     select $1, x.mes_id, x.descricao, x.total, x.total, 'entrada', 'vendas', x.data, 'pago', x.loja_id, 'vendas'
       from unnest($2::uuid[], $3::text[], $4::numeric[], $5::date[], $6::uuid[]) as x(mes_id, descricao, total, data, loja_id)
     on conflict (user_id, data, coalesce(loja_id, '00000000-0000-0000-0000-000000000000'::uuid)) where origem = 'vendas'
     do update set valor = excluded.valor, valor_restante = excluded.valor, descricao = excluded.descricao, mes_id = excluded.mes_id`,
    [userId, totais.map(t => meses.get(chaveDoIso(t.data))),
      totais.map(t => `Vendas do dia (${t.qtd})`), totais.map(t => t.total), totais.map(t => t.data), totais.map(t => t.loja_id)]);
}

/**
 * Grava vendas já normalizadas (normalizarVenda), achando loja, vendedor e
 * cliente pelo nome. Com integração, o mesmo código atualiza a venda; sem
 * ela (planilha), venda igual com o mesmo código é pulada.
 * Nome desconhecido não derruba a venda: vira aviso.
 */
export async function gravarVendas(cliente, userId, vendas, { integracao = null, lojaPadrao = null } = {}) {
  await travarVendas(cliente, userId);
  const [{ rows: lojas }, { rows: equipe }] = [
    await cliente.query('select id, nome from lojas where user_id = $1', [userId]),
    await cliente.query('select id, nome from equipe where user_id = $1 order by ativo, criado_em desc', [userId]),
  ];
  const lojaDe = new Map(lojas.map(l => [nomeSimples(l.nome), l.id]));
  const pessoaDe = new Map(equipe.map(p => [nomeSimples(p.nome), p.id]));   // homônimos: fica a ativa mais antiga
  const avisos = new Set();
  const clientes = new Map();

  async function clienteDe(v) {
    if (!v.cliente && !v.documento) return null;
    const chave = v.documento ?? nomeSimples(v.cliente);
    if (clientes.has(chave)) return clientes.get(chave);
    let { rows: [achado] } = v.documento
      ? await cliente.query('select id from clientes where user_id = $1 and documento = $2', [userId, v.documento])
      : await cliente.query('select id from clientes where user_id = $1 and lower(nome) = lower($2) order by criado_em limit 1', [userId, v.cliente]);
    if (!achado && v.cliente) {
      ({ rows: [achado] } = await cliente.query(
        'insert into clientes (user_id, nome, documento) values ($1, $2, $3) returning id', [userId, v.cliente, v.documento]));
    }
    clientes.set(chave, achado?.id ?? null);
    return achado?.id ?? null;
  }

  const tocados = [];
  const r = { novas: 0, atualizadas: 0, repetidas: 0 };
  for (const v of vendas) {
    let lojaId = lojaPadrao;
    if (v.loja) {
      const achada = lojaDe.get(nomeSimples(v.loja));
      if (achada) lojaId = achada;
      else avisos.add(`Loja "${v.loja}" não está cadastrada${lojaPadrao ? ': usei a loja padrão' : ''}.`);
    }
    const vendedorId = v.vendedor ? pessoaDe.get(nomeSimples(v.vendedor)) ?? null : null;
    if (v.vendedor && !vendedorId) avisos.add(`"${v.vendedor}" não está na Equipe: a venda ficou sem comissão.`);
    const clienteId = await clienteDe(v);

    let antiga = null;
    if (v.codigo) {
      ({ rows: [antiga] } = integracao
        ? await cliente.query('select id, data, loja_id from vendas where integracao_id = $1 and user_id = $2 and codigo = $3', [integracao, userId, v.codigo])
        : await cliente.query(
          `select id from vendas where user_id = $1 and integracao_id is null and codigo = $2 and data = $3 and loja_id is not distinct from $4`,
          [userId, v.codigo, v.data, lojaId]));
    }
    if (antiga && !integracao) { r.repetidas++; continue; }
    const campos = [v.data, v.valor, v.descricao, v.pagamento, v.situacao, lojaId, vendedorId, clienteId];
    if (antiga) {
      await cliente.query(
        `update vendas set data = $3, valor = $4, descricao = $5, pagamento = $6, situacao = $7, loja_id = $8, vendedor_id = $9, cliente_id = $10
          where id = $1 and user_id = $2`, [antiga.id, userId, ...campos]);
      tocados.push(antiga);
      r.atualizadas++;
    } else {
      await cliente.query(
        `insert into vendas (user_id, integracao_id, codigo, data, valor, descricao, pagamento, situacao, loja_id, vendedor_id, cliente_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`, [userId, integracao, v.codigo, ...campos]);
      r.novas++;
    }
    tocados.push({ data: v.data, loja_id: lojaId });
  }
  await sincronizarCaixa(cliente, userId, tocados);
  return { ...r, avisos: [...avisos].slice(0, 20) };
}

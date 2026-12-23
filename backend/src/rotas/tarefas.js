import { emTransacao } from '../banco.js';
import { erroHttp, montarInsert, montarUpdate, semDono, PARAM_ID, UUID, TEXTO_OPCIONAL } from '../util.js';
import {
  ESTADOS, CONJUNTOS, PRIORIDADES, CONTEXTOS, ESTADOS_PROJETO, ESTADOS_INICIATIVA, TIPOS_RELACAO, REPETICOES,
  LIMITES_TAREFAS as LIMITE, DIAS_NA_LIXEIRA, DIAS_DE_ATIVIDADE, CHAVE_LISTA, COLUNAS_PADRAO, estadoNoConjunto, estaFechada, proximoPrazo,
} from '../compartilhado/tarefas.js';

/* ------------------------------------------------------------------ *
 *  /api/v1: tarefas (listas, tarefas, projetos, marcos, iniciativas)
 *
 *    GET|POST          /listas-tarefas       { nome, chave, contexto?, estados?, inicial? }
 *    PATCH|DELETE      /listas-tarefas/:id   apagar leva as tarefas da lista
 *    GET               /tarefas              tudo da conta (antes, some de vez o que
 *                                            passou 30 dias na lixeira)
 *    POST              /tarefas              { lista_id, titulo, … } ganha o próximo número da lista
 *    PATCH             /tarefas/:id          { …, arquivada?, excluida? } (lixeira = excluida)
 *    DELETE            /tarefas/:id          apaga de vez
 *    DELETE            /tarefas/lixeira      esvazia a lixeira
 *    POST              /tarefas/renumeracao  ordens 1, 2, 3… (quando ficam coladas)
 *    GET               /tarefas/:id/atividades   histórico dos últimos 30 dias
 *    GET|POST          /tarefas/:id/comentarios
 *    PATCH|DELETE      /tarefas/:id/comentarios/:comentario
 *    GET|POST          /relacoes-tarefas     { origem_id, destino_id, tipo }
 *    DELETE            /relacoes-tarefas/:id
 *    GET|POST          /projetos             PATCH|DELETE /projetos/:id (as tarefas ficam, sem projeto)
 *    GET               /projetos/:id/atividades
 *    GET|POST          /marcos               PATCH|DELETE /marcos/:id
 *    GET|POST          /iniciativas          PATCH|DELETE /iniciativas/:id
 *    GET|POST          /visoes-tarefas       PATCH|DELETE /visoes-tarefas/:id
 *    GET|POST          /colunas-tarefas      { nome, estado } (a primeira leitura cria as padrão)
 *    PATCH|DELETE      /colunas-tarefas/:id  { nome?, ordem? }; a última não sai
 *
 *  Tudo filtrado pela conta da sessão; as chaves estrangeiras compostas
 *  impedem ligar dados de contas diferentes (migracoes/018). O número da
 *  tarefa sai da própria linha da lista (update … returning), então dois
 *  pedidos juntos nunca pegam o mesmo código.
 * ------------------------------------------------------------------ */

const NOME = max => ({ type: 'string', minLength: 1, maxLength: max, pattern: '\\S' });
const DATA = { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] };
const ORDEM = { type: 'number' };
const COR = { type: 'string', pattern: '^#[0-9a-f]{6}$' };
const ID_OU_NULO = { anyOf: [UUID, { type: 'null' }] };
const enumDe = obj => ({ type: 'string', enum: Object.keys(obj) });

const ROTULOS = { type: 'array', maxItems: 10, items: { type: 'string', minLength: 1, maxLength: 30, pattern: '\\S' } };
const LINKS = {
  type: 'array', maxItems: 20,
  items: {
    type: 'object', additionalProperties: false, required: ['url'],
    properties: { url: { type: 'string', maxLength: 2000, pattern: '^https?://\\S+$' }, titulo: TEXTO_OPCIONAL(120) },
  },
};

const corpo = (propriedades, obrigatorios = []) => ({
  type: 'object', additionalProperties: false, required: obrigatorios, properties: propriedades,
  ...(obrigatorios.length ? {} : { minProperties: 1 }),
});

const PARAM_COMENTARIO = {
  type: 'object', required: ['id', 'comentario'],
  properties: { id: UUID, comentario: UUID },
};

const limpar = texto => (typeof texto === 'string' ? texto.replace(/\s+/g, ' ').trim() : texto);

/** Rótulos sem espaço sobrando e sem repetir (maiúscula/minúscula conta igual). */
function limparRotulos(lista) {
  const vistos = new Set();
  return lista.map(limpar).filter((r) => {
    const k = r.toLocaleLowerCase('pt-BR');
    if (!r || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

const naoAchou = (oque) => {
  const textos = {
    lista: ['Lista não encontrada.', 'lista_inexistente'],
    tarefa: ['Tarefa não encontrada.', 'tarefa_inexistente'],
    projeto: ['Projeto não encontrado.', 'projeto_inexistente'],
    marco: ['Marco não encontrado.', 'marco_inexistente'],
    iniciativa: ['Iniciativa não encontrada.', 'iniciativa_inexistente'],
    visao: ['Visão não encontrada.', 'visao_inexistente'],
    relacao: ['Relação não encontrada.', 'relacao_inexistente'],
    comentario: ['Comentário não encontrado.', 'comentario_inexistente'],
    coluna: ['Coluna não encontrada.', 'coluna_inexistente'],
  };
  return erroHttp(404, ...textos[oque]);
};

/* ---------- Campos de cada cadastro ---------- */

const LISTA = {
  nome: NOME(40),
  chave: { type: 'string', pattern: CHAVE_LISTA },
  contexto: enumDe(CONTEXTOS),
  estados: enumDe(CONJUNTOS),
  ordem: ORDEM,
};

const TAREFA = {
  lista_id: UUID,
  titulo: NOME(200),
  descricao: TEXTO_OPCIONAL(10000),
  estado: enumDe(ESTADOS),
  prioridade: enumDe(PRIORIDADES),
  prazo: DATA,
  inicio: DATA,
  projeto_id: ID_OU_NULO,
  marco_id: ID_OU_NULO,
  pai_id: ID_OU_NULO,
  rotulos: ROTULOS,
  links: LINKS,
  repetir: enumDe(REPETICOES),
  coluna_id: ID_OU_NULO,
  ordem: ORDEM,
};
const COLUNAS_TAREFA = [...Object.keys(TAREFA), 'numero', 'concluida_em', 'arquivada_em', 'excluida_em', 'atualizado_em', 'origem'];

const PROJETO = {
  nome: NOME(80),
  descricao: TEXTO_OPCIONAL(10000),
  estado: enumDe(ESTADOS_PROJETO),
  lista_id: ID_OU_NULO,
  iniciativa_id: ID_OU_NULO,
  inicio: DATA,
  entrega: DATA,
  cor: COR,
  ordem: ORDEM,
};

const MARCO = { projeto_id: UUID, nome: NOME(80), data: DATA, ordem: ORDEM };

const INICIATIVA = {
  nome: NOME(80),
  descricao: TEXTO_OPCIONAL(5000),
  estado: enumDe(ESTADOS_INICIATIVA),
  inicio: DATA,
  fim: DATA,
  cor: COR,
  ordem: ORDEM,
};

const VISAO = { nome: NOME(60), config: { type: 'object' }, ordem: ORDEM };

// O estado da coluna não muda depois de criada (as tarefas dela dependem dele).
const COLUNA = { nome: NOME(40), estado: enumDe(ESTADOS), ordem: ORDEM };
const EDITA_COLUNA = { nome: NOME(40), ordem: ORDEM };

// O que entra no histórico quando muda (descrição só registra que mudou).
const ACOMPANHADOS = ['titulo', 'estado', 'prioridade', 'prazo', 'inicio', 'projeto_id', 'marco_id', 'lista_id', 'pai_id', 'rotulos', 'repetir'];
const ACOMPANHADOS_PROJETO = ['nome', 'estado', 'inicio', 'entrega', 'lista_id', 'iniciativa_id'];

const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const data10 = v => (v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null);

/** jsonb: o pg manda array JS como array do Postgres; para jsonb vai em texto. */
const paraBanco = campos => ('links' in campos ? { ...campos, links: JSON.stringify(campos.links) } : campos);

async function registrar(cliente, userId, linhas) {
  if (!linhas.length) return;
  const ins = montarInsert('atividades_tarefas', ['tarefa_id', 'projeto_id', 'tipo', 'dados'], linhas, { user_id: userId });
  await cliente.query(ins.texto, ins.valores);
}

async function conferirTotal(cliente, sql, valores, limite, mensagem, codigo) {
  const { rows: [{ total }] } = await cliente.query(sql, valores);
  if (total >= limite) throw erroHttp(409, mensagem, codigo);
}

/** Pega o próximo número da lista (e trava a linha dela até o fim da transação). */
async function proximoNumero(cliente, listaId, userId) {
  const { rows: [lista] } = await cliente.query(
    `update listas_tarefas set proximo_numero = proximo_numero + 1
      where id = $1 and user_id = $2 returning proximo_numero - 1 as numero, estados`, [listaId, userId]);
  if (!lista) throw naoAchou('lista');
  return lista;
}

/** Subtarefa vai um nível só: o pai não pode ser subtarefa, nem a tarefa ter subtarefas. */
async function conferirPai(cliente, paiId, tarefaId, userId) {
  if (paiId === tarefaId) throw erroHttp(400, 'Uma tarefa não pode ser subtarefa dela mesma.', 'subtarefa_invalida');
  const { rows: [pai] } = await cliente.query('select pai_id from tarefas where id = $1 and user_id = $2', [paiId, userId]);
  if (!pai) throw naoAchou('tarefa');
  if (pai.pai_id) throw erroHttp(400, 'Subtarefa não pode ter subtarefas.', 'subtarefa_invalida');
  if (tarefaId) {
    const { rows: [{ total }] } = await cliente.query(
      'select count(*)::int as total from tarefas where pai_id = $1 and user_id = $2', [tarefaId, userId]);
    if (total) throw erroHttp(400, 'Esta tarefa já tem subtarefas: ela não pode virar subtarefa.', 'subtarefa_invalida');
  }
}

const estadoInvalido = () => erroHttp(400, 'Este estado não existe nesta lista.', 'estado_invalido');
const marcoSemProjeto = () => erroHttp(400, 'Escolha o projeto antes do marco.', 'marco_sem_projeto');

/** Cria a tarefa (dentro de uma transação). */
async function inserirTarefa(cliente, userId, dados) {
  await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`tarefas:${userId}`]);
  await conferirTotal(cliente,
    'select count(*)::int as total from tarefas where user_id = $1 and excluida_em is null', [userId],
    LIMITE.tarefas, `Você chegou ao máximo de ${LIMITE.tarefas} tarefas. Esvazie a lixeira ou apague as que não usa mais.`, 'limite_tarefas');
  const { numero, estados } = await proximoNumero(cliente, dados.lista_id, userId);
  const estado = dados.estado ?? 'a_fazer';
  if (!CONJUNTOS[estados].estados.includes(estado)) throw estadoInvalido();
  if (dados.pai_id) await conferirPai(cliente, dados.pai_id, null, userId);
  if (dados.marco_id && !dados.projeto_id) throw marcoSemProjeto();
  let { ordem } = dados;
  if (ordem == null) {
    ({ rows: [{ proxima: ordem }] } = await cliente.query(
      'select coalesce(max(ordem), 0) + 1 as proxima from tarefas where user_id = $1', [userId]));
  }
  const linha = {
    ...dados, estado, numero, ordem,
    ...(dados.titulo && { titulo: limpar(dados.titulo) }),
    ...(dados.rotulos && { rotulos: limparRotulos(dados.rotulos) }),
    concluida_em: estaFechada(estado) ? new Date() : undefined,
  };
  const ins = montarInsert('tarefas', COLUNAS_TAREFA, [paraBanco(linha)], { user_id: userId });
  const { rows: [nova] } = await cliente.query(ins.texto, ins.valores);
  return nova;
}

// O assistente cria tarefas pelo mesmo caminho (assistente/acoes.js).
export { inserirTarefa, registrar as registrarAtividadesTarefa };

/** Plugin genérico para os cadastros simples (iniciativas, visões). */
function cadastro(app, { rota, tabela, campos, obrigatorios, limite, oque, mensagemLimite, codigoLimite }) {
  app.get(`/${rota}`, async (request) => {
    const { rows } = await app.pool.query(`select * from ${tabela} where user_id = $1 order by ordem, criado_em`, [request.user.sub]);
    return rows.map(semDono);
  });

  app.post(`/${rota}`, { schema: { body: corpo(campos, obrigatorios) } }, async (request, reply) => {
    const userId = request.user.sub;
    const nova = await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`${tabela}:${userId}`]);
      await conferirTotal(cliente, `select count(*)::int as total from ${tabela} where user_id = $1`, [userId], limite, mensagemLimite, codigoLimite);
      let { ordem } = request.body;
      if (ordem == null) {
        ({ rows: [{ proxima: ordem }] } = await cliente.query(
          `select coalesce(max(ordem), 0) + 1 as proxima from ${tabela} where user_id = $1`, [userId]));
      }
      const ins = montarInsert(tabela, Object.keys(campos), [{ ...request.body, nome: limpar(request.body.nome), ordem }], { user_id: userId });
      const { rows: [linha] } = await cliente.query(ins.texto, ins.valores);
      return linha;
    });
    return reply.code(201).send(semDono(nova));
  });

  app.patch(`/${rota}/:id`, { schema: { params: PARAM_ID, body: corpo(campos) } }, async (request) => {
    const dados = { ...request.body, ...(request.body.nome && { nome: limpar(request.body.nome) }) };
    const { texto, valores } = montarUpdate(tabela, Object.keys(campos), dados, { id: request.params.id, userId: request.user.sub });
    const { rows: [linha] } = await app.pool.query(texto, valores);
    if (!linha) throw naoAchou(oque);
    return semDono(linha);
  });

  app.delete(`/${rota}/:id`, { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query(`delete from ${tabela} where id = $1 and user_id = $2`, [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou(oque);
    return reply.code(204).send();
  });
}

export async function rotasTarefas(app) {
  app.addHook('onRequest', app.autenticar);

  /* ---------- Listas ---------- */

  app.get('/listas-tarefas', async (request) => {
    const { rows } = await app.pool.query('select * from listas_tarefas where user_id = $1 order by ordem, criado_em', [request.user.sub]);
    return rows.map(semDono);
  });

  const chaveRepetida = (falha) => {
    if (falha?.code === '23505') throw erroHttp(409, 'Já existe uma lista com esta chave.', 'chave_repetida');
    throw falha;
  };

  app.post('/listas-tarefas', { schema: { body: corpo({ ...LISTA, inicial: { type: 'boolean' } }, ['nome', 'chave']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const lista = await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`listas_tarefas:${userId}`]);
      const { rows: [{ total }] } = await cliente.query('select count(*)::int as total from listas_tarefas where user_id = $1', [userId]);
      // Lista da primeira visita: só se a conta ainda não tem nenhuma (duas abas não criam duas).
      if (request.body.inicial && total > 0) throw erroHttp(409, 'A conta já tem uma lista.', 'lista_existente');
      if (total >= LIMITE.listas) throw erroHttp(409, `Você chegou ao máximo de ${LIMITE.listas} listas.`, 'limite_listas');
      let { ordem } = request.body;
      if (ordem == null) {
        ({ rows: [{ proxima: ordem }] } = await cliente.query(
          'select coalesce(max(ordem), 0) + 1 as proxima from listas_tarefas where user_id = $1', [userId]));
      }
      const ins = montarInsert('listas_tarefas', Object.keys(LISTA), [{ ...request.body, nome: limpar(request.body.nome), ordem }], { user_id: userId });
      const { rows: [linha] } = await cliente.query(ins.texto, ins.valores);
      return linha;
    }).catch(chaveRepetida);
    return reply.code(201).send(semDono(lista));
  });

  app.patch('/listas-tarefas/:id', { schema: { params: PARAM_ID, body: corpo(LISTA) } }, async (request) => {
    const userId = request.user.sub;
    const dados = { ...request.body, ...(request.body.nome && { nome: limpar(request.body.nome) }) };
    return emTransacao(app.pool, async (cliente) => {
      const { texto, valores } = montarUpdate('listas_tarefas', Object.keys(LISTA), dados, { id: request.params.id, userId });
      const { rows: [lista] } = await cliente.query(texto, valores);
      if (!lista) throw naoAchou('lista');
      // Lista que ficou enxuta: tarefas em backlog, revisão ou duplicada vão para o estado equivalente.
      if (dados.estados === 'enxuto') {
        for (const estado of CONJUNTOS.completo.estados.filter(e => !CONJUNTOS.enxuto.estados.includes(e))) {
          await cliente.query(
            'update tarefas set estado = $1, atualizado_em = now() where lista_id = $2 and user_id = $3 and estado = $4',
            [estadoNoConjunto(estado, 'enxuto'), lista.id, userId, estado]);
        }
      }
      return semDono(lista);
    }).catch(chaveRepetida);
  });

  app.delete('/listas-tarefas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from listas_tarefas where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('lista');
    return reply.code(204).send();
  });

  /* ---------- Tarefas ---------- */

  app.get('/tarefas', async (request) => {
    const userId = request.user.sub;
    // Limpeza na leitura: lixeira com mais de 30 dias e histórico velho somem de vez.
    await app.pool.query(
      `delete from tarefas where user_id = $1 and excluida_em < now() - make_interval(days => $2::int)`, [userId, DIAS_NA_LIXEIRA]);
    await app.pool.query(
      `delete from atividades_tarefas where user_id = $1
          and (criado_em < now() - make_interval(days => $2::int) or (tarefa_id is null and projeto_id is null))`, [userId, DIAS_DE_ATIVIDADE]);
    const { rows } = await app.pool.query('select * from tarefas where user_id = $1 order by ordem, criado_em, id', [userId]);
    return rows.map(semDono);
  });

  app.post('/tarefas', { schema: { body: corpo(TAREFA, ['lista_id', 'titulo']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const nova = await emTransacao(app.pool, async (cliente) => {
      const linha = await inserirTarefa(cliente, userId, request.body);
      await registrar(cliente, userId, [{ tarefa_id: linha.id, projeto_id: linha.projeto_id, tipo: 'criou', dados: {} }]);
      return linha;
    });
    return reply.code(201).send(semDono(nova));
  });

  app.delete('/tarefas/lixeira', async (request) => {
    const { rowCount } = await app.pool.query(
      'delete from tarefas where user_id = $1 and excluida_em is not null', [request.user.sub]);
    return { apagadas: rowCount };
  });

  app.post('/tarefas/renumeracao', async (request, reply) => {
    const userId = request.user.sub;
    await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`tarefas:${userId}`]);
      await cliente.query(
        `update tarefas t set ordem = n.posicao
           from (select id, row_number() over (order by ordem, criado_em, id) as posicao
                   from tarefas where user_id = $1) n
          where t.id = n.id`, [userId]);
    });
    return reply.code(204).send();
  });

  const EDITA_TAREFA = { ...TAREFA, arquivada: { type: 'boolean' }, excluida: { type: 'boolean' } };

  app.patch('/tarefas/:id', { schema: { params: PARAM_ID, body: corpo(EDITA_TAREFA) } }, async (request) => {
    const userId = request.user.sub;
    const { id } = request.params;
    return emTransacao(app.pool, async (cliente) => {
      const { rows: [antes] } = await cliente.query('select * from tarefas where id = $1 and user_id = $2 for update', [id, userId]);
      if (!antes) throw naoAchou('tarefa');

      const { arquivada, excluida, ...resto } = request.body;
      const campos = { ...resto, atualizado_em: new Date() };
      if ('titulo' in campos) campos.titulo = limpar(campos.titulo);
      if ('rotulos' in campos) campos.rotulos = limparRotulos(campos.rotulos);
      if (arquivada !== undefined) campos.arquivada_em = arquivada ? (antes.arquivada_em ?? new Date()) : null;
      if (excluida !== undefined) campos.excluida_em = excluida ? (antes.excluida_em ?? new Date()) : null;

      // Outra lista: novo número (e o estado vira o equivalente, se a lista for enxuta).
      const mudouLista = campos.lista_id && campos.lista_id !== antes.lista_id;
      let conjunto;
      if (mudouLista) {
        const { numero, estados } = await proximoNumero(cliente, campos.lista_id, userId);
        campos.numero = numero;
        conjunto = estados;
        if (campos.estado && !CONJUNTOS[estados].estados.includes(campos.estado)) throw estadoInvalido();
        campos.estado = estadoNoConjunto(campos.estado ?? antes.estado, estados);
      } else if (campos.estado) {
        const { rows: [lista] } = await cliente.query('select estados from listas_tarefas where id = $1 and user_id = $2', [antes.lista_id, userId]);
        conjunto = lista.estados;
        if (!CONJUNTOS[conjunto].estados.includes(campos.estado)) throw estadoInvalido();
      }

      // Trocou de projeto sem dizer o marco: o marco era do projeto antigo.
      if ('projeto_id' in campos && campos.projeto_id !== antes.projeto_id && !('marco_id' in campos)) campos.marco_id = null;
      if (campos.marco_id && !('projeto_id' in campos ? campos.projeto_id : antes.projeto_id)) throw marcoSemProjeto();
      if (campos.pai_id) await conferirPai(cliente, campos.pai_id, id, userId);

      const estadoNovo = campos.estado ?? antes.estado;
      // Mudou de estado sem dizer a coluna: vai para a primeira coluna do estado novo.
      if (campos.estado && campos.estado !== antes.estado && !('coluna_id' in campos)) campos.coluna_id = null;
      if (campos.estado && campos.estado !== antes.estado) {
        campos.concluida_em = estaFechada(estadoNovo) ? (estaFechada(antes.estado) ? antes.concluida_em : new Date()) : null;
      }

      // Tarefa que repete, concluída agora: nasce a próxima, com o prazo seguinte.
      // A série continua na nova; esta para de repetir (reabrir e fechar de novo não duplica).
      const repetir = campos.repetir ?? antes.repetir;
      const prazo = 'prazo' in campos ? campos.prazo : data10(antes.prazo);
      let proxima = null;
      if (estadoNovo === 'feita' && antes.estado !== 'feita' && repetir !== 'nao' && prazo) {
        const novoPrazo = proximoPrazo(prazo, repetir);
        const inicio = 'inicio' in campos ? campos.inicio : data10(antes.inicio);
        const desloca = inicio ? Math.round((Date.parse(novoPrazo) - Date.parse(prazo)) / 86400000) : 0;
        const novoInicio = inicio ? new Date(Date.parse(inicio) + desloca * 86400000).toISOString().slice(0, 10) : null;
        campos.repetir = 'nao';
        proxima = await inserirTarefa(cliente, userId, {
          lista_id: campos.lista_id ?? antes.lista_id,
          titulo: campos.titulo ?? antes.titulo,
          descricao: campos.descricao !== undefined ? campos.descricao : antes.descricao,
          prioridade: campos.prioridade ?? antes.prioridade,
          projeto_id: 'projeto_id' in campos ? campos.projeto_id : antes.projeto_id,
          rotulos: campos.rotulos ?? antes.rotulos,
          links: campos.links ?? antes.links,
          repetir,
          prazo: novoPrazo,
          inicio: novoInicio,
          origem: 'repeticao',
        });
      }

      const { texto, valores } = montarUpdate('tarefas', COLUNAS_TAREFA, paraBanco(campos), { id, userId });
      const { rows: [depois] } = await cliente.query(texto, valores);

      // Subtarefas acompanham a mãe na lixeira e no arquivo.
      for (const coluna of ['excluida_em', 'arquivada_em']) {
        if (coluna in campos && !igual(campos[coluna], antes[coluna])) {
          await cliente.query(`update tarefas set ${coluna} = $1, atualizado_em = now() where pai_id = $2 and user_id = $3`, [campos[coluna], id, userId]);
        }
      }

      // Histórico
      const projeto = depois.projeto_id ?? antes.projeto_id;
      const linhas = [];
      for (const c of ACOMPANHADOS) {
        if (c in campos && !igual(data10(campos[c]), data10(antes[c]))) {
          linhas.push({ tarefa_id: id, projeto_id: projeto, tipo: 'mudou', dados: { campo: c, de: data10(antes[c]), para: data10(campos[c]) } });
        }
      }
      if ('descricao' in campos && (campos.descricao ?? '') !== (antes.descricao ?? '')) linhas.push({ tarefa_id: id, projeto_id: projeto, tipo: 'descricao', dados: {} });
      if ('arquivada_em' in campos && !igual(campos.arquivada_em, antes.arquivada_em)) linhas.push({ tarefa_id: id, projeto_id: projeto, tipo: arquivada ? 'arquivou' : 'desarquivou', dados: {} });
      if ('excluida_em' in campos && !igual(campos.excluida_em, antes.excluida_em)) linhas.push({ tarefa_id: id, projeto_id: projeto, tipo: excluida ? 'excluiu' : 'restaurou', dados: {} });
      if (proxima) {
        linhas.push({ tarefa_id: id, projeto_id: projeto, tipo: 'repetiu', dados: { proxima: proxima.id, prazo: data10(proxima.prazo) } });
        linhas.push({ tarefa_id: proxima.id, projeto_id: proxima.projeto_id, tipo: 'criou', dados: { de: id } });
      }
      await registrar(cliente, userId, linhas);

      return { ...semDono(depois), ...(proxima && { proxima: semDono(proxima) }) };
    });
  });

  app.delete('/tarefas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from tarefas where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('tarefa');
    return reply.code(204).send();
  });

  app.get('/tarefas/:id/atividades', { schema: { params: PARAM_ID } }, async (request) => {
    const { rows } = await app.pool.query(
      `select id, tarefa_id, projeto_id, tipo, dados, criado_em from atividades_tarefas
        where tarefa_id = $1 and user_id = $2 order by criado_em desc limit 200`, [request.params.id, request.user.sub]);
    return rows;
  });

  /* ---------- Comentários ---------- */

  const TEXTO_COMENTARIO = { type: 'string', minLength: 1, maxLength: 5000, pattern: '\\S' };

  app.get('/tarefas/:id/comentarios', { schema: { params: PARAM_ID } }, async (request) => {
    const { rows } = await app.pool.query(
      'select * from comentarios_tarefas where tarefa_id = $1 and user_id = $2 order by criado_em', [request.params.id, request.user.sub]);
    return rows.map(semDono);
  });

  app.post('/tarefas/:id/comentarios', { schema: { params: PARAM_ID, body: corpo({ texto: TEXTO_COMENTARIO }, ['texto']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const novo = await emTransacao(app.pool, async (cliente) => {
      const { rows: [tarefa] } = await cliente.query('select projeto_id from tarefas where id = $1 and user_id = $2 for update', [id, userId]);
      if (!tarefa) throw naoAchou('tarefa');
      await conferirTotal(cliente, 'select count(*)::int as total from comentarios_tarefas where tarefa_id = $1 and user_id = $2', [id, userId],
        LIMITE.comentarios, `Esta tarefa já tem ${LIMITE.comentarios} comentários.`, 'limite_comentarios');
      const { rows: [linha] } = await cliente.query(
        'insert into comentarios_tarefas (user_id, tarefa_id, texto) values ($1, $2, $3) returning *', [userId, id, request.body.texto.trim()]);
      await cliente.query('update tarefas set atualizado_em = now() where id = $1 and user_id = $2', [id, userId]);
      return linha;
    });
    return reply.code(201).send(semDono(novo));
  });

  app.patch('/tarefas/:id/comentarios/:comentario', { schema: { params: PARAM_COMENTARIO, body: corpo({ texto: TEXTO_COMENTARIO }, ['texto']) } }, async (request) => {
    const { rows: [linha] } = await app.pool.query(
      `update comentarios_tarefas set texto = $1, editado_em = now()
        where id = $2 and tarefa_id = $3 and user_id = $4 returning *`,
      [request.body.texto.trim(), request.params.comentario, request.params.id, request.user.sub]);
    if (!linha) throw naoAchou('comentario');
    return semDono(linha);
  });

  app.delete('/tarefas/:id/comentarios/:comentario', { schema: { params: PARAM_COMENTARIO } }, async (request, reply) => {
    const { rowCount } = await app.pool.query(
      'delete from comentarios_tarefas where id = $1 and tarefa_id = $2 and user_id = $3',
      [request.params.comentario, request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('comentario');
    return reply.code(204).send();
  });

  /* ---------- Relações ---------- */

  app.get('/relacoes-tarefas', async (request) => {
    const { rows } = await app.pool.query('select * from relacoes_tarefas where user_id = $1 order by criado_em', [request.user.sub]);
    return rows.map(semDono);
  });

  app.post('/relacoes-tarefas', { schema: { body: corpo({ origem_id: UUID, destino_id: UUID, tipo: enumDe(TIPOS_RELACAO) }, ['origem_id', 'destino_id', 'tipo']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const { origem_id: origem, destino_id: destino, tipo } = request.body;
    if (origem === destino) throw erroHttp(400, 'Escolha outra tarefa.', 'relacao_invalida');
    const nova = await emTransacao(app.pool, async (cliente) => {
      const { rows: tarefas } = await cliente.query(
        'select id from tarefas where id = any($1::uuid[]) and user_id = $2 order by id for update', [[origem, destino], userId]);
      if (tarefas.length < 2) throw naoAchou('tarefa');
      // O mesmo par, em qualquer sentido, só uma vez por tipo (A bloqueia B e B bloqueia A não fecham um ciclo).
      const { rows: [repetida] } = await cliente.query(
        `select 1 from relacoes_tarefas where user_id = $1 and tipo = $2
            and ((origem_id = $3 and destino_id = $4) or (origem_id = $4 and destino_id = $3))`, [userId, tipo, origem, destino]);
      if (repetida) throw erroHttp(409, 'Estas tarefas já têm esta relação.', 'relacao_repetida');
      await conferirTotal(cliente,
        'select count(*)::int as total from relacoes_tarefas where user_id = $1 and (origem_id = $2 or destino_id = $2)', [userId, origem],
        LIMITE.relacoes, `Esta tarefa já tem ${LIMITE.relacoes} relações.`, 'limite_relacoes');
      const { rows: [linha] } = await cliente.query(
        'insert into relacoes_tarefas (user_id, origem_id, destino_id, tipo) values ($1, $2, $3, $4) returning *', [userId, origem, destino, tipo]);
      await registrar(cliente, userId, [
        { tarefa_id: origem, projeto_id: null, tipo: 'relacionou', dados: { tipo, com: destino, sentido: 'origem' } },
        { tarefa_id: destino, projeto_id: null, tipo: 'relacionou', dados: { tipo, com: origem, sentido: 'destino' } },
      ]);
      return linha;
    });
    return reply.code(201).send(semDono(nova));
  });

  app.delete('/relacoes-tarefas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from relacoes_tarefas where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('relacao');
    return reply.code(204).send();
  });

  /* ---------- Projetos ---------- */

  app.get('/projetos', async (request) => {
    const { rows } = await app.pool.query('select * from projetos where user_id = $1 order by ordem, criado_em', [request.user.sub]);
    return rows.map(semDono);
  });

  app.post('/projetos', { schema: { body: corpo(PROJETO, ['nome']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const novo = await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`projetos:${userId}`]);
      await conferirTotal(cliente, 'select count(*)::int as total from projetos where user_id = $1', [userId],
        LIMITE.projetos, `Você chegou ao máximo de ${LIMITE.projetos} projetos.`, 'limite_projetos');
      let { ordem } = request.body;
      if (ordem == null) {
        ({ rows: [{ proxima: ordem }] } = await cliente.query(
          'select coalesce(max(ordem), 0) + 1 as proxima from projetos where user_id = $1', [userId]));
      }
      const estado = request.body.estado ?? 'planejado';
      const ins = montarInsert('projetos', [...Object.keys(PROJETO), 'concluido_em'],
        [{ ...request.body, nome: limpar(request.body.nome), ordem, concluido_em: estado === 'concluido' ? new Date() : undefined }], { user_id: userId });
      const { rows: [linha] } = await cliente.query(ins.texto, ins.valores);
      await registrar(cliente, userId, [{ tarefa_id: null, projeto_id: linha.id, tipo: 'criou_projeto', dados: {} }]);
      return linha;
    });
    return reply.code(201).send(semDono(novo));
  });

  app.patch('/projetos/:id', { schema: { params: PARAM_ID, body: corpo(PROJETO) } }, async (request) => {
    const userId = request.user.sub;
    const { id } = request.params;
    return emTransacao(app.pool, async (cliente) => {
      const { rows: [antes] } = await cliente.query('select * from projetos where id = $1 and user_id = $2 for update', [id, userId]);
      if (!antes) throw naoAchou('projeto');
      const campos = { ...request.body, ...(request.body.nome && { nome: limpar(request.body.nome) }) };
      if (campos.estado && campos.estado !== antes.estado) campos.concluido_em = campos.estado === 'concluido' ? new Date() : null;
      const { texto, valores } = montarUpdate('projetos', [...Object.keys(PROJETO), 'concluido_em'], campos, { id, userId });
      const { rows: [depois] } = await cliente.query(texto, valores);
      await registrar(cliente, userId, ACOMPANHADOS_PROJETO
        .filter(c => c in campos && !igual(data10(campos[c]), data10(antes[c])))
        .map(c => ({ tarefa_id: null, projeto_id: id, tipo: 'mudou_projeto', dados: { campo: c, de: data10(antes[c]), para: data10(campos[c]) } })));
      return semDono(depois);
    });
  });

  app.delete('/projetos/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from projetos where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('projeto');
    return reply.code(204).send();
  });

  app.get('/projetos/:id/atividades', { schema: { params: PARAM_ID } }, async (request) => {
    const { rows } = await app.pool.query(
      `select id, tarefa_id, projeto_id, tipo, dados, criado_em from atividades_tarefas
        where projeto_id = $1 and user_id = $2 order by criado_em desc limit 200`, [request.params.id, request.user.sub]);
    return rows;
  });

  /* ---------- Marcos ---------- */

  app.get('/marcos', async (request) => {
    const { rows } = await app.pool.query('select * from marcos where user_id = $1 order by data nulls last, ordem, criado_em', [request.user.sub]);
    return rows.map(semDono);
  });

  app.post('/marcos', { schema: { body: corpo(MARCO, ['projeto_id', 'nome']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const novo = await emTransacao(app.pool, async (cliente) => {
      const { rows: [projeto] } = await cliente.query('select id from projetos where id = $1 and user_id = $2 for update', [request.body.projeto_id, userId]);
      if (!projeto) throw naoAchou('projeto');
      await conferirTotal(cliente, 'select count(*)::int as total from marcos where projeto_id = $1 and user_id = $2', [projeto.id, userId],
        LIMITE.marcos, `Este projeto já tem ${LIMITE.marcos} marcos.`, 'limite_marcos');
      let { ordem } = request.body;
      if (ordem == null) {
        ({ rows: [{ proxima: ordem }] } = await cliente.query(
          'select coalesce(max(ordem), 0) + 1 as proxima from marcos where projeto_id = $1 and user_id = $2', [projeto.id, userId]));
      }
      const ins = montarInsert('marcos', Object.keys(MARCO), [{ ...request.body, nome: limpar(request.body.nome), ordem }], { user_id: userId });
      const { rows: [linha] } = await cliente.query(ins.texto, ins.valores);
      await registrar(cliente, userId, [{ tarefa_id: null, projeto_id: projeto.id, tipo: 'marco', dados: { nome: linha.nome, data: data10(linha.data) } }]);
      return linha;
    });
    return reply.code(201).send(semDono(novo));
  });

  // Marco não troca de projeto.
  const EDITA_MARCO = { nome: MARCO.nome, data: MARCO.data, ordem: MARCO.ordem };
  app.patch('/marcos/:id', { schema: { params: PARAM_ID, body: corpo(EDITA_MARCO) } }, async (request) => {
    const dados = { ...request.body, ...(request.body.nome && { nome: limpar(request.body.nome) }) };
    const { texto, valores } = montarUpdate('marcos', Object.keys(EDITA_MARCO), dados, { id: request.params.id, userId: request.user.sub });
    const { rows: [linha] } = await app.pool.query(texto, valores);
    if (!linha) throw naoAchou('marco');
    return semDono(linha);
  });

  app.delete('/marcos/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const { rowCount } = await app.pool.query('delete from marcos where id = $1 and user_id = $2', [request.params.id, request.user.sub]);
    if (!rowCount) throw naoAchou('marco');
    return reply.code(204).send();
  });

  /* ---------- Colunas do quadro ---------- */

  const lerColunas = (cliente, userId) => cliente.query(
    'select * from colunas_tarefas where user_id = $1 order by ordem, criado_em, id', [userId]).then(r => r.rows);

  app.get('/colunas-tarefas', async (request) => {
    const userId = request.user.sub;
    let colunas = await lerColunas(app.pool, userId);
    // Primeira leitura: as colunas padrão, uma vez só (duas abas não criam duas vezes).
    if (!colunas.length) {
      colunas = await emTransacao(app.pool, async (cliente) => {
        await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`colunas_tarefas:${userId}`]);
        const ja = await lerColunas(cliente, userId);
        if (ja.length) return ja;
        const ins = montarInsert('colunas_tarefas', ['nome', 'estado', 'ordem'], COLUNAS_PADRAO.map((c, i) => ({ ...c, ordem: i + 1 })), { user_id: userId });
        const { rows } = await cliente.query(ins.texto, ins.valores);
        return rows.sort((a, b) => a.ordem - b.ordem);
      });
    }
    return colunas.map(semDono);
  });

  app.post('/colunas-tarefas', { schema: { body: corpo(COLUNA, ['nome', 'estado']) } }, async (request, reply) => {
    const userId = request.user.sub;
    const nova = await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`colunas_tarefas:${userId}`]);
      await conferirTotal(cliente, 'select count(*)::int as total from colunas_tarefas where user_id = $1', [userId],
        LIMITE.colunas, `O quadro pode ter até ${LIMITE.colunas} colunas.`, 'limite_colunas');
      let { ordem } = request.body;
      if (ordem == null) {
        ({ rows: [{ proxima: ordem }] } = await cliente.query(
          'select coalesce(max(ordem), 0) + 1 as proxima from colunas_tarefas where user_id = $1', [userId]));
      }
      const ins = montarInsert('colunas_tarefas', Object.keys(COLUNA), [{ ...request.body, nome: limpar(request.body.nome), ordem }], { user_id: userId });
      const { rows: [linha] } = await cliente.query(ins.texto, ins.valores);
      return linha;
    });
    return reply.code(201).send(semDono(nova));
  });

  app.patch('/colunas-tarefas/:id', { schema: { params: PARAM_ID, body: corpo(EDITA_COLUNA) } }, async (request) => {
    const dados = { ...request.body, ...(request.body.nome && { nome: limpar(request.body.nome) }) };
    const { texto, valores } = montarUpdate('colunas_tarefas', Object.keys(EDITA_COLUNA), dados, { id: request.params.id, userId: request.user.sub });
    const { rows: [linha] } = await app.pool.query(texto, valores);
    if (!linha) throw naoAchou('coluna');
    return semDono(linha);
  });

  // As tarefas da coluna o app move antes (cada uma pelo PATCH, com histórico);
  // as que sobrarem ficam sem coluna e caem na primeira do estado delas.
  app.delete('/colunas-tarefas/:id', { schema: { params: PARAM_ID } }, async (request, reply) => {
    const userId = request.user.sub;
    await emTransacao(app.pool, async (cliente) => {
      await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`colunas_tarefas:${userId}`]);
      const { rows: [{ total }] } = await cliente.query('select count(*)::int as total from colunas_tarefas where user_id = $1', [userId]);
      if (total <= 1) throw erroHttp(409, 'O quadro precisa de pelo menos uma coluna.', 'ultima_coluna');
      const { rowCount } = await cliente.query('delete from colunas_tarefas where id = $1 and user_id = $2', [request.params.id, userId]);
      if (!rowCount) throw naoAchou('coluna');
    });
    return reply.code(204).send();
  });

  /* ---------- Iniciativas e visões ---------- */

  cadastro(app, {
    rota: 'iniciativas', tabela: 'iniciativas', campos: INICIATIVA, obrigatorios: ['nome'], oque: 'iniciativa',
    limite: LIMITE.iniciativas, mensagemLimite: `Você chegou ao máximo de ${LIMITE.iniciativas} iniciativas.`, codigoLimite: 'limite_iniciativas',
  });
  cadastro(app, {
    rota: 'visoes-tarefas', tabela: 'visoes_tarefas', campos: VISAO, obrigatorios: ['nome', 'config'], oque: 'visao',
    limite: LIMITE.visoes, mensagemLimite: `Você chegou ao máximo de ${LIMITE.visoes} visões salvas.`, codigoLimite: 'limite_visoes',
  });
}

import { erroHttp } from '../util.js';
import { ACOES } from '../compartilhado/acoes.js';
import { AREAS } from '../compartilhado/areas.js';
import { PRIORIDADES } from '../compartilhado/tarefas.js';
import { TIPOS_TREINO } from '../compartilhado/treinos.js';
import { ESTADOS_ABERTOS } from '../compartilhado/metas.js';
import { inserirTarefa, registrarAtividadesTarefa } from '../rotas/tarefas.js';

/* ------------------------------------------------------------------ *
 *  O assistente fora das finanças: tarefas, agenda, treinos, estudos
 *  e o número das metas
 *
 *  Como nos lançamentos, a IA só propõe: cada ferramenta propor_* é
 *  terminal e vira itens do mesmo cartão (item.acao diz o que é). Nada
 *  é gravado aqui antes do "Confirmar": quem grava é gravarAcoes(),
 *  chamada por lancar.js na mesma transação dos lançamentos.
 *
 *  Só entram as ações das áreas ligadas no menu da conta. Listas,
 *  matérias e metas vão para a IA como opções fechadas (enum); no
 *  servidor, tudo é conferido de novo contra a conta antes de gravar.
 * ------------------------------------------------------------------ */

const MAX_ACOES = 30;
const MAX_METAS_NA_IA = 40;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const REPETIR = ['nao', 'semana', 'mes', 'ano'];
const LEMBRETES = [15, 60, 1440];

/** Ferramenta → ação. A chave do array nos argumentos é o plural. */
export const FERRAMENTAS_ACOES = {
  propor_tarefas:      { acao: 'tarefa',      chave: 'tarefas' },
  propor_compromissos: { acao: 'compromisso', chave: 'compromissos' },
  propor_treinos:      { acao: 'treino',      chave: 'treinos' },
  propor_estudos:      { acao: 'estudo',      chave: 'estudos' },
  propor_metas:        { acao: 'meta',        chave: 'metas' },
};

/* ---------- O que a conta tem (vai para a IA como opções) ---------- */

/** Áreas ligadas, listas de tarefas, matérias e metas que aceitam número à mão. */
export async function contextoDasAcoes(pool, userId) {
  const { rows: [u] } = await pool.query('select tipo, areas_ocultas from usuarios where id = $1', [userId]);
  const ocultas = new Set(u?.areas_ocultas ?? []);
  const tipo = u?.tipo === 'empresa' ? 'empresa' : 'pessoal';
  const existe = area => !AREAS[area]?.so || AREAS[area].so === tipo;   // treinos, estudos e metas são só da pessoal
  const ligadas = Object.keys(ACOES).filter(a => existe(ACOES[a].area) && !ocultas.has(ACOES[a].area));
  const consulta = (acao, sql) => (ligadas.includes(acao) ? pool.query(sql, [userId]).then(r => r.rows) : []);
  const [listas, materias, metas] = await Promise.all([
    consulta('tarefa', 'select id, nome from listas_tarefas where user_id = $1 order by ordem, criado_em'),
    consulta('estudo', 'select id, nome from materias where user_id = $1 and not arquivada order by nome'),
    consulta('meta', `select id, titulo, atual, alvo, unidade, dinheiro from metas
                       where user_id = $1 and estado in ('ativa', 'pausada') and formato <> 'okr' and fonte is null
                       order by criado_em limit ${MAX_METAS_NA_IA}`),
  ]);
  return { ligadas, listas, materias, metas };
}

/* ---------- Definições para a IA ---------- */

const SUBSTITUI = { type: 'string', description: 'proposta_id de uma proposta aberta que esta corrige; "" se for uma proposta nova.' };
const DATA = { type: 'string', description: 'AAAA-MM-DD' };
const unicos = lista => [...new Set(lista)];

function ferramenta(nome, descricao, item) {
  const { chave } = FERRAMENTAS_ACOES[nome];
  return {
    type: 'function',
    function: {
      name: nome,
      description: `${descricao} Nada é gravado: o usuário confere e confirma no cartão.`,
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: [chave, 'substitui'],
        properties: {
          [chave]: {
            type: 'array', minItems: 1,
            items: { type: 'object', additionalProperties: false, required: Object.keys(item), properties: item },
          },
          substitui: SUBSTITUI,
        },
      },
    },
  };
}

const textoMeta = m => `${m.id} = ${m.titulo} (${Number(m.atual)}${m.alvo != null ? ` de ${Number(m.alvo)}` : ''}${m.dinheiro ? ' reais' : m.unidade ? ` ${m.unidade}` : ''})`;

/** As ferramentas das áreas ligadas (metas só se houver alguma que aceite número à mão). */
export function definicoesAcoes(ctx) {
  const defs = [];
  const ligada = acao => ctx.ligadas.includes(acao);
  if (ligada('tarefa')) {
    defs.push(ferramenta('propor_tarefas', 'Mostra um cartão com tarefas para criar: coisas a fazer, com ou sem prazo ("lembrar de pagar o IPVA", "comprar ração até sexta").', {
      titulo:     { type: 'string', description: 'Curto, começando pelo verbo: "Pagar o IPVA".' },
      prazo:      { type: 'string', description: 'AAAA-MM-DD ou "" se não tiver prazo.' },
      prioridade: { type: 'string', enum: Object.keys(PRIORIDADES) },
      lista:      { type: 'string', enum: [...unicos(ctx.listas.map(l => l.nome)), ''], description: 'Lista de tarefas; "" usa a primeira.' },
    }));
  }
  if (ligada('compromisso')) {
    defs.push(ferramenta('propor_compromissos', 'Mostra um cartão com compromissos para a agenda: algo com dia marcado e, se tiver, hora (consulta, reunião, aniversário, lembrete com data).', {
      titulo:   { type: 'string' },
      data:     DATA,
      hora:     { type: 'string', description: 'HH:MM (24 h) ou "" se for o dia todo.' },
      local:    { type: 'string', description: '"" se não disse.' },
      repetir:  { type: 'string', enum: REPETIR, description: 'nao, ou toda semana, todo mês, todo ano.' },
      lembrete: { type: 'integer', enum: [0, ...LEMBRETES], description: 'Minutos de antecedência do aviso; 0 sem aviso.' },
    }));
  }
  if (ligada('treino')) {
    defs.push(ferramenta('propor_treinos', 'Mostra um cartão com treinos JÁ FEITOS para registrar (musculação, corrida, caminhada, bicicleta, natação…).', {
      tipo:         { type: 'string', enum: Object.keys(TIPOS_TREINO), description: Object.entries(TIPOS_TREINO).map(([k, r]) => `${k} = ${r}`).join(', ') },
      nome:         { type: 'string', description: 'Ex.: "Treino de peito", "Corrida no parque"; "" usa o nome do tipo.' },
      data:         DATA,
      duracao_min:  { type: 'integer', description: 'Minutos (1 a 1440).' },
      distancia_km: { type: 'number', description: '0 se não tiver distância.' },
      esforco:      { type: 'integer', description: '1 (leve) a 10 (máximo); 0 se não disse.' },
      notas:        { type: 'string', description: '"" se não tiver.' },
    }));
  }
  if (ligada('estudo')) {
    defs.push(ferramenta('propor_estudos', 'Mostra um cartão com sessões de estudo JÁ FEITAS para registrar (matéria e minutos).', {
      materia: { type: 'string', enum: [...unicos(ctx.materias.map(m => m.nome)), ''], description: 'Matéria cadastrada; "" se nenhuma servir (diga o tema em assunto).' },
      assunto: { type: 'string', description: 'O que estudou, curto; "" se não disse.' },
      data:    DATA,
      minutos: { type: 'integer', description: '1 a 1440.' },
    }));
  }
  if (ligada('meta') && ctx.metas.length) {
    defs.push(ferramenta('propor_metas', 'Mostra um cartão para atualizar o número de metas ("li mais um livro", "já juntei 3 mil para a viagem"). Só estas metas aceitam número à mão; as outras atualizam sozinhas.', {
      meta_id: { type: 'string', enum: ctx.metas.map(m => m.id), description: `id = meta (número agora de alvo): ${ctx.metas.map(textoMeta).join('; ')}` },
      modo:    { type: 'string', enum: ['somar', 'total'], description: 'somar acrescenta ao número de agora ("mais um livro" = somar 1); total troca pelo valor dito ("já juntei 3 mil" = total 3000).' },
      valor:   { type: 'number' },
    }));
  }
  return defs;
}

/* ---------- Argumentos da IA → itens do cartão ---------- */

const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const inteiro = (v, min, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const centavos = v => Math.round(Number(v) * 100) / 100;
export const dataValida = v => DATA_RE.test(String(v)) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;
const porNome = (lista, nome) => lista.find(x => x.nome.toLowerCase() === texto(nome, 80).toLowerCase());

const LIMPAR = {
  tarefa(a, ctx) {
    const titulo = texto(a.titulo, 200);
    if (!titulo) return null;
    const lista = porNome(ctx.listas, a.lista);
    return {
      titulo,
      prazo: dataValida(a.prazo) ? a.prazo : null,
      prioridade: Object.hasOwn(PRIORIDADES, a.prioridade) ? a.prioridade : 'nenhuma',
      lista_id: lista?.id ?? null,
      lista: lista?.nome ?? null,
    };
  },
  compromisso(a) {
    const titulo = texto(a.titulo, 120);
    if (!titulo || !dataValida(a.data)) return null;
    return {
      titulo,
      data: a.data,
      hora: HORA_RE.test(String(a.hora)) ? a.hora : null,
      local: texto(a.local, 300) || null,
      repetir: REPETIR.includes(a.repetir) ? a.repetir : 'nao',
      lembrete: LEMBRETES.includes(Number(a.lembrete)) ? Number(a.lembrete) : null,
    };
  },
  treino(a, ctx, hoje) {
    const duracao = inteiro(a.duracao_min, 1, 1440);
    if (!duracao) return null;
    const tipo = Object.hasOwn(TIPOS_TREINO, a.tipo) ? a.tipo : 'outro';
    const km = Number(a.distancia_km);
    return {
      tipo,
      nome: texto(a.nome, 60) || TIPOS_TREINO[tipo],
      data: dataValida(a.data) && a.data <= hoje ? a.data : hoje,   // treino é do que já foi feito
      duracao_min: duracao,
      distancia_km: km > 0 && km <= 1000 ? centavos(km) : null,
      esforco: inteiro(a.esforco, 1, 10),
      notas: texto(a.notas, 1000) || null,
    };
  },
  estudo(a, ctx, hoje) {
    const minutos = inteiro(a.minutos, 1, 1440);
    if (!minutos) return null;
    const materia = porNome(ctx.materias, a.materia);
    const solta = !materia && texto(a.materia, 60);   // nome fora da lista: vira o assunto
    return {
      materia_id: materia?.id ?? null,
      materia: materia?.nome ?? null,
      assunto: texto(a.assunto, 120) || solta || null,
      data: dataValida(a.data) && a.data <= hoje ? a.data : hoje,
      minutos,
    };
  },
  meta(a, ctx) {
    const meta = ctx.metas.find(m => m.id === a.meta_id);
    const valor = Number(a.valor);
    if (!meta || !Number.isFinite(valor)) return null;
    const modo = a.modo === 'total' ? 'total' : 'somar';
    const de = Number(meta.atual);
    return {
      meta_id: meta.id, titulo: meta.titulo, unidade: meta.unidade ?? '', dinheiro: !!meta.dinheiro,
      modo, valor: centavos(valor), de, para: Math.max(0, centavos(modo === 'somar' ? de + valor : valor)),
    };
  },
};

/**
 * chamadas: as de propor_tarefas, propor_compromissos… de uma resposta (já sem
 * as repetidas). Devolve os itens com acao, no máximo MAX_ACOES.
 */
export function limparAcoes(chamadas, ctx, hoje) {
  const itens = [];
  for (const { nome, args } of chamadas) {
    const f = FERRAMENTAS_ACOES[nome];
    if (!f || !ctx.ligadas.includes(f.acao)) continue;
    for (const bruto of Array.isArray(args?.[f.chave]) ? args[f.chave] : []) {
      const limpo = bruto && typeof bruto === 'object' ? LIMPAR[f.acao](bruto, ctx, hoje) : null;
      if (limpo) itens.push({ acao: f.acao, ...limpo, marcado: true });
    }
  }
  return itens.slice(0, MAX_ACOES);
}

/** O que volta à IA, no histórico, sobre um item com acao. */
export function acaoParaIa(i) {
  const { chave, marcado, lista_id, materia_id, ...resto } = i;
  return resto;
}

/* ---------- Gravar (dentro da transação de lancar.js) ---------- */

async function listaDaTarefa(cliente, userId, listaId) {
  if (listaId) {
    const { rows: [lista] } = await cliente.query('select id from listas_tarefas where id = $1 and user_id = $2', [listaId, userId]);
    if (lista) return lista.id;
  }
  const { rows: [primeira] } = await cliente.query(
    'select id from listas_tarefas where user_id = $1 order by ordem, criado_em limit 1', [userId]);
  if (primeira) return primeira.id;
  // Conta sem lista nenhuma: cria a "Pessoal", como a primeira visita a Tarefas.
  await cliente.query(
    `insert into listas_tarefas (user_id, nome, chave, contexto, estados, ordem)
     values ($1, 'Pessoal', 'PES', 'vida', 'completo', 1) on conflict (user_id, chave) do nothing`, [userId]);
  const { rows: [criada] } = await cliente.query(`select id from listas_tarefas where user_id = $1 and chave = 'PES'`, [userId]);
  if (!criada) throw erroHttp(409, 'Não achei uma lista para a tarefa. Crie uma em Tarefas e tente de novo.', 'sem_lista');
  return criada.id;
}

const GRAVAR = {
  async tarefa(cliente, userId, i, { origem }) {
    const listaId = await listaDaTarefa(cliente, userId, i.lista_id);
    const nova = await inserirTarefa(cliente, userId, {
      lista_id: listaId, titulo: i.titulo, prazo: i.prazo ?? undefined, prioridade: i.prioridade,
      origem: origem === 'telegram' ? 'telegram' : 'assistente',
    });
    await registrarAtividadesTarefa(cliente, userId, [{ tarefa_id: nova.id, projeto_id: null, tipo: 'criou', dados: {} }]);
    return i;
  },
  async compromisso(cliente, userId, i) {
    await cliente.query(
      `insert into compromissos (user_id, titulo, local, data, hora, repetir, lembrete)
       values ($1, $2, $3, $4, $5, $6, $7)`, [userId, i.titulo, i.local, i.data, i.hora, i.repetir, i.lembrete]);
    return i;
  },
  async treino(cliente, userId, i) {
    await cliente.query(
      `insert into treinos (user_id, tipo, nome, data, duracao_min, distancia_km, esforco, notas)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [userId, i.tipo, i.nome, i.data, i.duracao_min, i.distancia_km, i.esforco, i.notas]);
    return i;
  },
  async estudo(cliente, userId, i) {
    let materiaId = null;
    if (i.materia_id) {
      const { rows: [m] } = await cliente.query('select id from materias where id = $1 and user_id = $2', [i.materia_id, userId]);
      materiaId = m?.id ?? null;
    }
    await cliente.query(
      `insert into sessoes_estudo (user_id, materia_id, origem, data, minutos, assunto)
       values ($1, $2, 'manual', $3, $4, $5)`, [userId, materiaId, i.data, i.minutos, i.assunto]);
    return i;
  },
  async meta(cliente, userId, i) {
    const { rows: [m] } = await cliente.query(
      'select atual, formato, fonte, estado from metas where id = $1 and user_id = $2 for update', [i.meta_id, userId]);
    if (!m || m.formato === 'okr' || m.fonte || !ESTADOS_ABERTOS.includes(m.estado)) {
      throw erroHttp(409, `A meta "${i.titulo}" não aceita mais número à mão. Atualize em Metas.`, 'meta_indisponivel');
    }
    // "Somar" vale sobre o número de agora (pode ter mudado desde a proposta).
    const de = Number(m.atual);
    const para = Math.max(0, centavos(i.modo === 'somar' ? de + i.valor : i.valor));
    await cliente.query('update metas set atual = $3, atual_em = now(), atualizado_em = now() where id = $1 and user_id = $2',
      [i.meta_id, userId, para]);
    await cliente.query(`insert into metas_atividades (meta_id, user_id, tipo, dados) values ($1, $2, 'atualizou', $3)`,
      [i.meta_id, userId, JSON.stringify({ de, para })]);
    return { ...i, de, para };
  },
};

/** Grava os itens com acao (já conferidos e marcados). Devolve os itens como ficaram. */
export async function gravarAcoes(cliente, userId, itens, { origem = 'app' } = {}) {
  const gravados = [];
  for (const item of itens) gravados.push(await GRAVAR[item.acao](cliente, userId, item, { origem }));
  return gravados;
}

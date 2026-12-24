import { estado } from './estado.js';
import { backend } from './armazenamento.js';
import { prepararMes, recarregar } from './carga.js';
import { valorEfetivo, doMes } from './calculos.js';
import { fmt } from './formato.js';
import { mesDaChave } from './limites.js';
import { deIso, hojeIso, isoLocal, somarMeses, chaveDoIso, nomeContainer } from './datas.js';

/* ------------------------------------------------------------------ *
 *  Escritas
 * ------------------------------------------------------------------ */

async function registrarLog(mesId, acao, { descricao = '', valor = null, extra = null } = {}) {
  try {
    await backend().inserir('logs', { mes_id: mesId, acao, descricao, valor, extra });
  } catch (erro) {
    // O histórico é acessório: falhar aqui não pode desfazer a ação principal.
    console.warn('Falha ao registrar atividade:', erro);
  }
}

export const db = {
  /** Linha de "meses" do espaço para aquele mês — cria quando ainda não existe. */
  async garantirMes(chave, contexto) {
    const existente = estado.meses.find(m => m.contexto === contexto && m.chave === chave);
    if (existente) return existente;
    const [linha] = await backend().inserir('meses', { nome: nomeContainer(chave), contexto });
    const mes = prepararMes(linha);
    estado.meses.push(mes);
    return mes;
  },

  /**
   * Cria o lançamento e, se pedido, as cópias nos meses seguintes.
   * Cópias com data futura entram como pendentes: ainda não aconteceram.
   */
  async criarTransacoes(base, repeticoes = 1) {
    const inicio = deIso(base.data);
    const hoje   = hojeIso();
    const linhas = [];
    for (let i = 0; i < repeticoes; i++) {
      const data = isoLocal(somarMeses(inicio, i));
      const mes  = await db.garantirMes(chaveDoIso(data), estado.contexto);
      linhas.push({
        ...base,
        data,
        mes_id:         mes.id,
        valor_restante: base.valor,
        status:         i > 0 && data > hoje ? 'pendente' : base.status,
      });
    }
    await backend().inserir('transacoes', linhas);
    const extra = repeticoes > 1 ? `repetido em ${repeticoes} meses` : null;
    await Promise.all(linhas.map(l => registrarLog(l.mes_id, 'adicionou', { descricao: l.descricao, valor: l.valor, extra })));
  },

  /**
   * Lançamentos de um extrato importado (ou confirmados no assistente): cada
   * um vai para o mês da própria data, todos num pedido só (entram todos ou
   * nenhum). Data futura entra como pendente; até hoje, vale o status que
   * vier (padrão: pago). lojaId (só empresa) vale para todos. Na atividade, uma linha por mês, não uma por lançamento.
   */
  async importarTransacoes(lancamentos, { origem = 'Extrato importado', lojaId = null } = {}) {
    const hoje = hojeIso();
    const linhas = [];
    for (const l of lancamentos) {
      const mes = await db.garantirMes(chaveDoIso(l.data), estado.contexto);
      linhas.push({
        mes_id:         mes.id,
        descricao:      l.descricao,
        valor:          l.valor,
        valor_restante: l.valor,
        tipo:           l.tipo,
        categoria:      l.categoria || null,
        data:           l.data,
        status:         l.data > hoje ? 'pendente' : (l.status === 'pendente' ? 'pendente' : 'pago'),
        ...(lojaId && { loja_id: lojaId }),
      });
    }
    await backend().inserir('transacoes', linhas);
    const porMes = new Map();
    for (const l of linhas) porMes.set(l.mes_id, (porMes.get(l.mes_id) || 0) + 1);
    await Promise.all([...porMes].map(([mesId, n]) =>
      registrarLog(mesId, 'adicionou', { descricao: origem, extra: n === 1 ? '1 lançamento' : `${n} lançamentos` })));
    return { total: linhas.length, meses: porMes.size };
  },

  async atualizarTransacao(t, novos) {
    // Preserva o quanto já foi abatido quando o valor original muda.
    const jaAbatido = Number(t.valor) - valorEfetivo(t);
    const campos = { ...novos, valor_restante: Math.max(0, +(novos.valor - jaAbatido).toFixed(2)) };
    const chaveNova = chaveDoIso(novos.data);
    if (chaveNova !== t.chave) campos.mes_id = (await db.garantirMes(chaveNova, t.contexto)).id;
    await backend().atualizar('transacoes', t.id, campos);
    await registrarLog(campos.mes_id || t.mes_id, 'editou', {
      descricao: novos.descricao, valor: novos.valor,
      extra: `era: ${t.descricao} / ${fmt(t.valor)}`,
    });
  },

  async definirStatus(t, status) {
    await backend().atualizar('transacoes', t.id, { status });
    const extra = status === 'pendente' ? 'voltou para pendente'
                : t.tipo === 'entrada'  ? 'marcou como recebido' : 'marcou como pago';
    await registrarLog(t.mes_id, 'editou', { descricao: t.descricao, valor: t.valor, extra });
  },

  async removerTransacao(t) {
    await backend().remover('transacoes', t.id);
    await registrarLog(t.mes_id, 'removeu', { descricao: t.descricao, valor: t.valor });
  },

  async abater(t, valor, descricao) {
    // O servidor desconta e registra numa transação só: dois abatimentos
    // ao mesmo tempo (duas abas) não se atropelam.
    await backend().abater(t.id, valor, descricao);
    await registrarLog(t.mes_id, 'abateu', { descricao: t.descricao, valor });
  },

  listarAbatimentos(transacaoId) {
    return backend().listar('abatimentos', 'transacao_id', [transacaoId]);
  },

  /** Atividades do mês: dos contêineres do mês e de onde vieram os lançamentos dele. */
  listarLogs(chave, contexto) {
    const ids = new Set(estado.meses.filter(m => m.contexto === contexto && m.chave === chave).map(m => m.id));
    doMes(chave, contexto).forEach(t => ids.add(t.mes_id));
    return backend().listar('logs', 'mes_id', [...ids]);
  },

  /** valor null volta a usar as receitas do mês como base. */
  async definirMeta(chave, contexto, valor) {
    // A versão antiga permitia dois "meses" com o mesmo nome: grava em todos,
    // senão a renda lida (a primeira encontrada) pode não ser a que foi salva.
    const doMesmoMes = estado.meses.filter(m => m.contexto === contexto && m.chave === chave);
    const alvos = doMesmoMes.length ? doMesmoMes : [await db.garantirMes(chave, contexto)];
    await Promise.all(alvos.map(m => backend().atualizar('meses', m.id, { meta_renda: valor })));
  },

  /**
   * Limite de gastos da categoria a partir do mês `chave` (até a próxima
   * mudança) ou, com soEsteMes, só nele. Os meses anteriores não mudam.
   */
  definirLimite(categoria, chave, valor, soEsteMes = false) {
    return backend().definirLimite(categoria, mesDaChave(chave), valor, soEsteMes);
  },

  removerLimite(categoria, chave, soEsteMes = false) {
    return backend().removerLimite(categoria, mesDaChave(chave), soEsteMes);
  },

  /* ---------- Agenda ---------- */

  /** dados: { titulo, local, data, hora, repetir, lembrete } */
  criarCompromisso(dados) {
    return backend().inserir('compromissos', { concluidas: [], ...dados });
  },

  atualizarCompromisso(id, campos) {
    return backend().atualizar('compromissos', id, campos);
  },

  /** Apaga o compromisso com todas as repetições. */
  removerCompromisso(id) {
    return backend().remover('compromissos', id);
  },

  /** Marca (ou desmarca) a data `data` do compromisso como concluída. */
  concluirCompromisso(id, data, concluido) {
    return backend().concluirCompromisso(id, data, concluido);
  },

  /* ---------- Categorias (lib/categorias.js junta com as prontas) ---------- */

  /** dados: { tipo, rotulo, cor, icone, palavras }. Devolve a linha, com o código gerado. */
  async criarCategoria(dados) {
    const linha = await backend().criarCategoria(dados);
    await recarregar();
    return linha;
  },

  /** Ajusta uma pronta (campos null = volta ao original) ou edita uma criada. */
  async salvarCategoria(tipo, codigo, campos) {
    const linha = await backend().salvarCategoria(tipo, codigo, campos);
    await recarregar();
    return linha;
  },

  /** Apaga uma criada; os lançamentos vão para moverPara ('' = sem categoria). Devolve { movidos }. */
  async apagarCategoria(tipo, codigo, moverPara) {
    const resultado = await backend().apagarCategoria(tipo, codigo, moverPara);
    // Transações filtradas pela categoria apagada: o filtro vai junto com os lançamentos
    // (senão a lista fica vazia e parece que eles sumiram).
    if (estado.filtros.categoria === codigo) estado.filtros = { ...estado.filtros, categoria: moverPara || '__sem' };
    await recarregar();
    return resultado;
  },
};

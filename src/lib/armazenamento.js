import { api } from './api.js';
import { estado } from './estado.js';
import { gerarDadosDemo } from './demo.js';
import { novaLinhaDoTempo } from './limites.js';
import { gerarCodigo } from './categorias.js';
import { semAcento } from './formato.js';

/* ------------------------------------------------------------------ *
 *  Acesso aos dados
 *
 *  Duas implementações com a mesma interface: a API (PostgreSQL) e a
 *  memória (modo demonstração). O resto do app não sabe qual está em uso.
 * ------------------------------------------------------------------ */

const remoto = {
  listarTudo(tabela) {
    return api(`/${tabela}`);
  },
  listar(tabela, campo, valores) {
    if (!valores.length) return Promise.resolve([]);
    return api(`/${tabela}?${new URLSearchParams({ [campo]: valores.join(',') })}`);
  },
  inserir(tabela, linhas) {
    return api(`/${tabela}`, { metodo: 'POST', corpo: linhas });
  },
  atualizar(tabela, id, campos) {
    return api(`/${tabela}/${id}`, { metodo: 'PATCH', corpo: campos });
  },
  remover(tabela, id) {
    return api(`/${tabela}/${id}`, { metodo: 'DELETE' });
  },
  /** Desconta do restante e registra o abatimento, tudo no servidor. */
  abater(transacaoId, valor, descricao) {
    return api(`/transacoes/${transacaoId}/abater`, { metodo: 'POST', corpo: { valor, descricao } });
  },
  /** Limite da categoria de `mes` ("2026-12") em diante, ou só nele. A vigência é calculada no servidor. */
  definirLimite(categoria, mes, valor, soEsteMes) {
    return api(`/limites/${encodeURIComponent(categoria)}`, { metodo: 'PUT', corpo: { mes, valor, so_este_mes: soEsteMes } });
  },
  removerLimite(categoria, mes, soEsteMes) {
    const busca = new URLSearchParams({ mes, so_este_mes: String(soEsteMes) });
    return api(`/limites/${encodeURIComponent(categoria)}?${busca}`, { metodo: 'DELETE' });
  },
  /** Marca (ou desmarca) uma data do compromisso como concluída. */
  concluirCompromisso(id, data, concluido) {
    return api(`/compromissos/${id}/concluir`, { metodo: 'POST', corpo: { data, concluido } });
  },
  /** Categoria nova { tipo, rotulo, cor, icone, palavras }; o servidor gera o código. */
  criarCategoria(dados) {
    return api('/categorias', { metodo: 'POST', corpo: dados });
  },
  /** Ajusta uma pronta ou edita uma criada. */
  salvarCategoria(tipo, codigo, campos) {
    return api(`/categorias/${tipo}/${encodeURIComponent(codigo)}`, { metodo: 'PUT', corpo: campos });
  },
  /** Apaga uma criada; os lançamentos vão para moverPara ('' = sem categoria). Devolve { movidos }. */
  apagarCategoria(tipo, codigo, moverPara) {
    const busca = new URLSearchParams({ mover_para: moverPara || '' });
    return api(`/categorias/${tipo}/${encodeURIComponent(codigo)}?${busca}`, { metodo: 'DELETE' });
  },
  /** Quadro novo com as 3 colunas padrão: { quadro, colunas }. inicial = só se a conta não tem nenhum. */
  criarQuadro(nome, { inicial = false } = {}) {
    return api('/quadros', { metodo: 'POST', corpo: { nome, ...(inicial && { inicial: true }) } });
  },
  /** Renumera (1, 2, 3…) os cartões de uma coluna ou as colunas de um quadro, no servidor. */
  renumerar(tabela, paiId) {
    const rota = tabela === 'cartoes' ? `/colunas/${paiId}/renumerar-cartoes` : `/quadros/${paiId}/renumerar-colunas`;
    return api(rota, { metodo: 'POST' });
  },
};

const MAX_CRIADAS = 40;
const limparPalavras = (palavras = []) =>
  [...new Set(palavras.map(p => semAcento(p).toLowerCase().replace(/\s+/g, ' ').trim()).filter(p => p.length >= 2))];

// Tarefas: o campo que liga ao pai (igual a api/src/rotas/tarefas.js).
const PAI_TAREFAS = { colunas: 'quadro_id', cartoes: 'coluna_id' };
const porOrdemBanco = (a, b) => (a.ordem - b.ordem) || a.criado_em.localeCompare(b.criado_em) || a.id.localeCompare(b.id);

const BANCO_VAZIO = () => ({ meses: [], transacoes: [], abatimentos: [], logs: [], limites: [], compromissos: [], categorias: [], quadros: [], colunas: [], cartoes: [] });

const memoria = {
  banco: BANCO_VAZIO(),
  async listarTudo(tabela) { return this.banco[tabela].map(l => ({ ...l })); },
  async listar(tabela, campo, valores) {
    return this.banco[tabela].filter(l => valores.includes(l[campo]))
      .sort((a, b) => b.criado_em.localeCompare(a.criado_em)).map(l => ({ ...l }));
  },
  async inserir(tabela, linhas) {
    const novas = [];
    for (const l of [].concat(linhas)) {
      const nova = { id: crypto.randomUUID(), criado_em: new Date().toISOString(), ...l };
      // Coluna ou cartão sem ordem vai para o fim do pai, como no servidor.
      const campo = PAI_TAREFAS[tabela];
      if (campo && nova.ordem == null) {
        nova.ordem = Math.max(0, ...this.banco[tabela].filter(x => x[campo] === nova[campo]).map(x => x.ordem)) + 1;
      }
      this.banco[tabela].push(nova);
      novas.push(nova);
    }
    return novas.map(l => ({ ...l }));
  },
  async atualizar(tabela, id, campos) {
    const linha = this.banco[tabela].find(l => l.id === id);
    if (linha) Object.assign(linha, campos);
  },
  async remover(tabela, id) {
    this.banco[tabela] = this.banco[tabela].filter(l => l.id !== id);
    // Imita o ON DELETE CASCADE do banco.
    if (tabela === 'transacoes') this.banco.abatimentos = this.banco.abatimentos.filter(a => a.transacao_id !== id);
    if (tabela === 'quadros') {
      const colunas = new Set(this.banco.colunas.filter(c => c.quadro_id === id).map(c => c.id));
      this.banco.colunas = this.banco.colunas.filter(c => !colunas.has(c.id));
      this.banco.cartoes = this.banco.cartoes.filter(c => !colunas.has(c.coluna_id));
    }
    if (tabela === 'colunas') this.banco.cartoes = this.banco.cartoes.filter(c => c.coluna_id !== id);
  },
  async abater(transacaoId, valor, descricao) {
    const t = this.banco.transacoes.find(l => l.id === transacaoId);
    const restante = Number(t.valor_restante ?? t.valor);
    if (valor > restante) throw new Error('O valor é maior do que falta pagar.');
    t.valor_restante = +(restante - valor).toFixed(2);
    await this.inserir('abatimentos', { transacao_id: transacaoId, valor, descricao });
  },
  async definirLimite(categoria, mes, valor, soEsteMes) {
    const outras = this.banco.limites.filter(l => l.categoria !== categoria);
    const pontos = novaLinhaDoTempo(this.banco.limites.filter(l => l.categoria === categoria), mes, valor, soEsteMes);
    this.banco.limites = [...outras, ...pontos.map(p => ({ id: crypto.randomUUID(), categoria, ...p }))];
  },
  async removerLimite(categoria, mes, soEsteMes) {
    await this.definirLimite(categoria, mes, null, soEsteMes);
  },
  async concluirCompromisso(id, data, concluido) {
    const c = this.banco.compromissos.find(l => l.id === id);
    if (!c) return;
    const outras = (c.concluidas || []).filter(d => d !== data);
    c.concluidas = concluido ? [...outras, data] : outras;
  },
  /* Categorias: as mesmas regras de api/src/rotas/categorias.js. */
  async criarCategoria({ tipo, rotulo, cor, icone, palavras = [] }) {
    const criadas = this.banco.categorias.filter(c => c.propria);
    if (criadas.length >= MAX_CRIADAS) throw new Error(`Você chegou ao máximo de ${MAX_CRIADAS} categorias criadas.`);
    const codigo = gerarCodigo(rotulo, new Set(criadas.map(c => c.codigo)));
    const [linha] = await this.inserir('categorias', {
      tipo, codigo, propria: true, rotulo: String(rotulo).replace(/\s+/g, ' ').trim(), cor, icone,
      palavras: limparPalavras(palavras), escondida: false,
    });
    return linha;
  },
  async salvarCategoria(tipo, codigo, campos) {
    if (codigo === 'outros' && campos.escondida === true) throw new Error('"Outros" não pode ser escondida: é para onde vai o que não tem lugar.');
    const mudancas = { ...campos, ...('palavras' in campos && { palavras: limparPalavras(campos.palavras) }) };
    const atual = this.banco.categorias.find(c => c.tipo === tipo && c.codigo === codigo);
    if (codigo.startsWith('c-')) {
      if (!atual?.propria) throw new Error('Categoria não encontrada.');
      if ('escondida' in campos) throw new Error('Categorias criadas são apagadas, não escondidas.');
    }
    if (atual) {
      Object.assign(atual, mudancas);
      return { ...atual };
    }
    const [linha] = await this.inserir('categorias', {
      tipo, codigo, propria: false, rotulo: null, cor: null, icone: null, palavras: [], escondida: false, ...mudancas,
    });
    return linha;
  },
  async criarQuadro(nome, { inicial = false } = {}) {
    if (inicial && this.banco.quadros.length) throw Object.assign(new Error('A conta já tem um quadro.'), { codigo: 'quadro_existente' });
    const ordem = Math.max(0, ...this.banco.quadros.map(q => q.ordem)) + 1;
    const [quadro] = await this.inserir('quadros', { nome, ordem });
    const colunas = await this.inserir('colunas', ['A fazer', 'Fazendo', 'Feito'].map((n, i) => ({ quadro_id: quadro.id, nome: n, ordem: i + 1 })));
    return { quadro, colunas };
  },
  async renumerar(tabela, paiId) {
    const campo = PAI_TAREFAS[tabela];
    this.banco[tabela].filter(x => x[campo] === paiId).sort(porOrdemBanco).forEach((x, i) => { x.ordem = i + 1; });
  },
  async apagarCategoria(tipo, codigo, moverPara) {
    const atual = this.banco.categorias.find(c => c.tipo === tipo && c.codigo === codigo && c.propria);
    if (!atual) throw new Error('Categoria não encontrada.');
    let movidos = 0;
    for (const t of this.banco.transacoes) {
      if (t.categoria !== codigo) continue;
      t.categoria = t.tipo === tipo ? (moverPara || null) : null;   // outro tipo: sem categoria
      movidos++;
    }
    this.banco.limites = this.banco.limites.filter(l => l.categoria !== codigo);
    this.banco.categorias = this.banco.categorias.filter(c => c !== atual);
    return { movidos };
  },
};

export const backend = () => (estado.demo ? memoria : remoto);

/* ------------------------------------------------------------------ *
 *  Modo demonstração
 * ------------------------------------------------------------------ */

export function iniciarDemo() {
  memoria.banco = gerarDadosDemo();
  estado.demo    = true;
  estado.usuario = { id: 'demo', email: '', nome: 'Visitante' };
}

export function encerrarDemo() {
  memoria.banco = BANCO_VAZIO();
  estado.demo   = false;
}

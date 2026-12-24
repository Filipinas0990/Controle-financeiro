import { api } from './api.js';
import { estado, empresaVazia } from './estado.js';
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
    return api(`/transacoes/${transacaoId}/abatimentos`, { metodo: 'POST', corpo: { valor, descricao } });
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
    return api(`/compromissos/${id}/conclusoes/${data}`, { metodo: concluido ? 'PUT' : 'DELETE' });
  },
  /** Categoria nova { tipo, rotulo, cor, icone, palavras }; o servidor gera o código. */
  criarCategoria(dados) {
    return api('/categorias', { metodo: 'POST', corpo: dados });
  },
  /** Ajusta uma pronta ou edita uma criada. */
  salvarCategoria(tipo, codigo, campos) {
    return api(`/categorias/${tipo}/${encodeURIComponent(codigo)}`, { metodo: 'PATCH', corpo: campos });
  },
  /** Apaga uma criada; os lançamentos vão para moverPara ('' = sem categoria). Devolve { movidos }. */
  apagarCategoria(tipo, codigo, moverPara) {
    const busca = new URLSearchParams({ mover_para: moverPara || '' });
    return api(`/categorias/${tipo}/${encodeURIComponent(codigo)}?${busca}`, { metodo: 'DELETE' });
  },
  /* Empresa: aqui só as leituras; as escritas são de lib/empresa.js. */
  empresa() { return api('/empresa'); },
  clientes() { return api('/clientes'); },
  vendas(de, ate) { return api(`/vendas?${new URLSearchParams({ de, ate })}`); },
  resumoVendas(de, ate) { return api(`/vendas/resumo?${new URLSearchParams({ de, ate })}`); },
};

const MAX_CRIADAS = 40;
const limparPalavras = (palavras = []) =>
  [...new Set(palavras.map(p => semAcento(p).toLowerCase().replace(/\s+/g, ' ').trim()).filter(p => p.length >= 2))];

const BANCO_VAZIO = () => ({ meses: [], transacoes: [], abatimentos: [], logs: [], limites: [], compromissos: [], categorias: [], vendas: [], clientes: [], empresa: empresaVazia() });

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
  /* Categorias: as mesmas regras de backend/src/rotas/categorias.js. */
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
  /* Empresa: na demonstração só leitura, com as mesmas respostas da API. */
  async empresa() { return structuredClone(this.banco.empresa); },
  async clientes() {
    return this.banco.clientes.map((c) => {
      const compras = this.banco.vendas.filter(v => v.cliente_id === c.id && v.situacao === 'concluida');
      return { ...c, total: compras.reduce((a, v) => a + v.valor, 0), compras: compras.length, ultima: compras.map(v => v.data).sort().at(-1) ?? null };
    });
  },
  async vendas(de, ate) {
    const doPeriodo = this.banco.vendas.filter(v => v.data >= de && v.data <= ate).sort((a, b) => b.data.localeCompare(a.data));
    const validas = doPeriodo.filter(v => v.situacao === 'concluida');
    const nomes = new Map(this.banco.clientes.map(c => [c.id, c.nome]));
    return {
      vendas: doPeriodo.slice(0, 500).map(v => ({ ...v, cliente: nomes.get(v.cliente_id) ?? null })),
      quantidade: validas.length, total: validas.reduce((a, v) => a + v.valor, 0),
    };
  },
  async resumoVendas(de, ate) {
    const grupos = new Map();
    for (const v of this.banco.vendas) {
      if (v.data < de || v.data > ate || v.situacao !== 'concluida') continue;
      const mes = v.data.slice(0, 7), id = `${mes}|${v.loja_id}|${v.vendedor_id}`;
      const g = grupos.get(id) ?? { mes, loja_id: v.loja_id, vendedor_id: v.vendedor_id, total: 0, quantidade: 0 };
      g.total += v.valor;
      g.quantidade += 1;
      grupos.set(id, g);
    }
    return [...grupos.values()];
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

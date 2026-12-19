import { api } from './api.js';
import { estado } from './estado.js';
import { gerarDadosDemo } from './demo.js';
import { novaLinhaDoTempo } from './limites.js';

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
};

const BANCO_VAZIO = () => ({ meses: [], transacoes: [], abatimentos: [], logs: [], limites: [], compromissos: [], categorias: [] });

const memoria = {
  banco: BANCO_VAZIO(),
  async listarTudo(tabela) { return this.banco[tabela].map(l => ({ ...l })); },
  async listar(tabela, campo, valores) {
    return this.banco[tabela].filter(l => valores.includes(l[campo]))
      .sort((a, b) => b.criado_em.localeCompare(a.criado_em)).map(l => ({ ...l }));
  },
  async inserir(tabela, linhas) {
    const novas = [].concat(linhas).map(l => ({ id: crypto.randomUUID(), criado_em: new Date().toISOString(), ...l }));
    this.banco[tabela].push(...novas);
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

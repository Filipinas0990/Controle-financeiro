import { api } from './api.js';
import { estado } from './estado.js';
import { backend } from './armazenamento.js';
import { recarregar } from './carga.js';
import { doContexto } from './calculos.js';
import { anoDe, mesDe } from './datas.js';
import { paraConta, resultadoPorLoja, montarDre } from '../../../backend/src/compartilhado/empresa.js';

/* ------------------------------------------------------------------ *
 *  Módulos da empresa
 *
 *  Perfil, lojas, equipe e integrações vêm na carga (estado.empresa).
 *  Clientes e vendas podem ser muitos: cada página busca o que mostra
 *  (hooks/useConsulta.js). As contas são de compartilhado/empresa.js, as
 *  mesmas que o assistente usa.
 * ------------------------------------------------------------------ */

/** Escrita na API seguida de recarga. Devolve a resposta. */
export async function gravar(metodo, caminho, corpo) {
  if (estado.demo) throw new Error('Na demonstração nada é gravado. Entre na sua conta para usar.');
  const r = await api(caminho, { metodo, corpo });
  await recarregar();
  return r;
}

export const listarClientes = () => backend().clientes();
export const listarVendas = (de, ate) => backend().vendas(de, ate);
export const resumirVendas = (de, ate) => backend().resumoVendas(de, ate);

/** 'AAAA-MM' do mês da chave. */
export const mesTexto = chave => `${anoDe(chave)}-${String(mesDe(chave) + 1).padStart(2, '0')}`;

export const nomeLoja = (id, vazio = 'Sem loja') => estado.empresa.lojas.find(l => l.id === id)?.nome ?? vazio;

/** Lançamentos da empresa no formato das contas, entre dois meses (inclusive). */
export const contasDaEmpresa = (de = -Infinity, ate = Infinity) =>
  doContexto('empresa').filter(t => t.chave >= de && t.chave <= ate).map(paraConta);

export const calcularLojas = (lancamentos) => resultadoPorLoja(lancamentos, estado.empresa.lojas, { rateio: estado.empresa.perfil.rateio });

/** Soma os resultados das lojas por cidade. */
export function porCidade(resultados) {
  const mapa = new Map();
  for (const r of resultados) {
    const cidade = r.loja.cidade || 'Sem cidade';
    const c = mapa.get(cidade) ?? { cidade, lojas: 0, receita: 0, despesas: 0, resultado: 0 };
    c.lojas += 1;
    c.receita += r.dre.receita;
    c.despesas += r.dre.despesas;
    c.resultado += r.dre.resultado;
    mapa.set(cidade, c);
  }
  return [...mapa.values()].map(c => ({ ...c, margem: c.receita > 0 ? (c.resultado / c.receita) * 100 : null }))
    .sort((a, b) => b.resultado - a.resultado);
}

/** DRE de um mês: a empresa toda ou uma loja (com a parte dela nas despesas divididas). */
export function dreDoMes(chave, lojaId = '') {
  const lancamentos = contasDaEmpresa(chave, chave);
  if (!lojaId) return montarDre(lancamentos);
  return calcularLojas(lancamentos).lojas.find(r => r.loja.id === lojaId)?.dre ?? montarDre([]);
}

/** Caixa de um mês: só o que já foi pago ou recebido (com aportes). */
export function caixaDoMes(chave) {
  let entrou = 0, saiu = 0;
  for (const t of doContexto('empresa')) {
    if (t.chave !== chave || t.status === 'pendente') continue;
    if (t.tipo === 'entrada') entrou += paraConta(t).valor; else saiu += paraConta(t).valor;
  }
  return { chave, entrou, saiu, saldo: entrou - saiu };
}

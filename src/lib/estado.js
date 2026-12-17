import { chaveDe, chaveHoje } from './datas.js';

/* ------------------------------------------------------------------ *
 *  Estado global
 *
 *  Tudo é carregado de uma vez (meses + transações dos dois espaços) e
 *  filtrado em memória: trocar de mês ou de espaço é instantâneo.
 *
 *  Quem muda o estado chama avisarMudanca(); os componentes leem com o
 *  hook useEstado() e são redesenhados (useSyncExternalStore do React).
 * ------------------------------------------------------------------ */

export const estado = {
  tela:          'inicial',     // 'inicial' (verificando a sessão) | 'login' | 'app'
  usuario:       null,          // { id, email, nome }
  demo:          false,         // true = dados de exemplo, nada vai para o banco
  contexto:      lerPreferencia('contexto') === 'empresa' ? 'empresa' : 'pessoal',
  mesSel:        chaveDe(new Date()),
  meses:         [],            // linhas de "meses" + { chave }
  transacoes:    [],            // linhas de "transacoes" + { dataEf, chave, contexto }
  carregado:     false,
  erro:          null,          // falha na última carga (mostra a tela de erro)
  filtros:       { tipo: 'todas', busca: '', categoria: '' },

  // Escolhas de tela que continuam valendo ao trocar de página
  modoFluxo:      'mes',        // visão geral: 'mes' (dia a dia) | '6m'
  periodoRel:     12,           // relatórios: 6 | 12 | 0 (tudo)
  tabelasAbertas: {},           // relatórios: id do card -> tabela aberta?
};

function lerPreferencia(chave) {
  try { return localStorage.getItem(`cf:${chave}`); } catch { return null; }
}

export function salvarPreferencia(chave, valor) {
  try { localStorage.setItem(`cf:${chave}`, valor); } catch { /* modo privado */ }
}

export function limparEstado() {
  estado.usuario    = null;
  estado.meses      = [];
  estado.transacoes = [];
  estado.carregado  = false;
  estado.erro       = null;
  estado.mesSel     = chaveHoje();
  estado.filtros    = { tipo: 'todas', busca: '', categoria: '' };
}

/* ------------------------------------------------------------------ *
 *  Avisos de mudança
 *
 *  A versão sobe a cada aviso: é o "retrato" que o React compara para
 *  saber se precisa redesenhar.
 * ------------------------------------------------------------------ */

const ouvintes = new Set();
let versao = 0;

export function aoMudar(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

export function avisarMudanca() {
  versao += 1;
  ouvintes.forEach(fn => fn());
}

export const versaoDoEstado = () => versao;

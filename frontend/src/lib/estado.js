import { chaveDe, chaveHoje } from './datas.js';

/* ------------------------------------------------------------------ *
 *  Estado global
 *
 *  Tudo é carregado de uma vez (meses + transações da conta) e filtrado
 *  em memória: trocar de mês é instantâneo.
 *
 *  Quem muda o estado chama avisarMudanca(); os componentes leem com o
 *  hook useEstado() e são redesenhados (useSyncExternalStore do React).
 * ------------------------------------------------------------------ */

/** Conta sem nada cadastrado (e conta pessoal). As mesmas escolhas padrão da API. */
export const empresaVazia = () => ({
  perfil: { ramo: null, regime: null, sobre: null, rateio: 'faturamento', vendas_no_caixa: true },
  lojas: [], equipe: [], integracoes: [],
});

export const estado = {
  tela:          'inicial',     // 'inicial' (verificando a sessão) | 'login' | 'app'
  usuario:       null,          // { id, email, nome, tipo: 'pessoal' | 'empresa' }
  demo:          false,         // true = dados de exemplo, nada vai para o banco
  contexto:      'pessoal',     // espaço aberto: sempre o tipo da conta (sessao.js)
  mesSel:        chaveDe(new Date()),
  meses:         [],            // linhas de "meses" + { chave }
  transacoes:    [],            // linhas de "transacoes" + { dataEf, chave, contexto }
  limites:       [],            // linhas de "limites" + { chave } (lib/limites.js)
  compromissos:  [],            // linhas de "compromissos" (lib/agenda.js)
  categorias:    [],            // linhas de "categorias": criadas e ajustes nas prontas (lib/categorias.js)
  // tarefas (lib/tarefas.js): listas, tarefas, projetos, marcos, iniciativas, relações e visões salvas
  listasTarefas: [],
  tarefas:       [],
  projetos:      [],
  marcos:        [],
  iniciativas:   [],
  relacoesTarefas: [],
  visoesTarefas: [],
  colunasTarefas: [],
  tarefasCarregadas: false,
  // metas (lib/metas.js): metas com resultados e marcos, fotos da roda da vida, revisões e preferências
  metas:         [],
  rodaNotas:     [],
  revisoesMetas: [],
  prefsMetas:    null,
  metasCarregadas: false,
  empresa:       empresaVazia(),   // perfil, lojas, equipe e integrações de PDV (lib/empresa.js)
  cargas:        0,             // sobe a cada carga: as buscas por página se refazem (useConsulta)
  carregado:     false,
  offline:       typeof navigator !== 'undefined' ? !navigator.onLine : false,
  erro:          null,          // falha na última carga (mostra a tela de erro)
  filtros:       { tipo: 'todas', busca: '', categoria: '' },

  // Escolhas de tela que continuam valendo ao trocar de página
  modoFluxo:      'mes',        // visão geral: 'mes' (dia a dia) | '6m'
  periodoRel:     12,           // relatórios: 6 | 12 | 0 (tudo)
  tabelasAbertas: {},           // relatórios: id do card -> tabela aberta?
  previstosLimites: true,       // limites: o que está pendente conta como gasto?
  categoriaRitmo:   '',         // limites: categoria do gráfico de ritmo ('' = todas com limite)
  // agenda: quais grupos aparecem no calendário
  filtrosAgenda:    { compromissos: true, contas: true, receitas: true, concluidos: true },
};

export function limparEstado() {
  estado.usuario    = null;
  estado.meses      = [];
  estado.transacoes = [];
  estado.limites    = [];
  estado.compromissos = [];
  estado.categorias = [];
  estado.listasTarefas = [];
  estado.tarefas = [];
  estado.projetos = [];
  estado.marcos = [];
  estado.iniciativas = [];
  estado.relacoesTarefas = [];
  estado.visoesTarefas = [];
  estado.colunasTarefas = [];
  estado.tarefasCarregadas = false;
  estado.metas = [];
  estado.rodaNotas = [];
  estado.revisoesMetas = [];
  estado.prefsMetas = null;
  estado.metasCarregadas = false;
  estado.categoriaRitmo = '';
  estado.empresa = empresaVazia();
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

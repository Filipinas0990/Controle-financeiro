import { useEffect, useLayoutEffect } from 'react';
import { useEstado } from './hooks/useEstado.js';
import { useRota } from './hooks/useRota.js';
import { acompanharSessao } from './lib/sessao.js';
import { carregarTudo } from './lib/carga.js';
import { ligarLembretes, desligarLembretes } from './lib/lembretes.js';
import { traduzirErro } from './lib/erros.js';
import { abrirModal } from './lib/modais.js';
import { estado } from './lib/estado.js';
import { areaDisponivel, precisaEscolherAreas, salvarAreas } from './lib/areas.js';
import { btn, cx, grade, kpis } from './estilos/classes.js';
import { LogoIcone } from './componentes/Logo.jsx';
import { Vazio, textoVazio } from './componentes/EstadoVazio.jsx';
import { Toasts } from './componentes/Toasts.jsx';
import { CamadaModais } from './modais/CamadaModais.jsx';
import { Moldura } from './moldura/Moldura.jsx';
import { Login } from './paginas/Login.jsx';
import { VisaoGeral } from './paginas/visao-geral/VisaoGeral.jsx';
import { Transacoes } from './paginas/transacoes/Transacoes.jsx';
import { Agenda } from './paginas/agenda/Agenda.jsx';
import { Projecoes } from './paginas/projecoes/Projecoes.jsx';
import { Relatorios } from './paginas/relatorios/Relatorios.jsx';
import { mudarRel } from './paginas/relatorios/periodo.js';
import { Assistente } from './paginas/assistente/Assistente.jsx';
import { Tarefas } from './paginas/tarefas/Tarefas.jsx';
import { Metas } from './paginas/metas/Metas.jsx';
import { Treinos } from './paginas/treinos/Treinos.jsx';
import { Estudos } from './paginas/estudos/Estudos.jsx';
import { Lojas } from './paginas/empresa/Lojas.jsx';
import { Dre } from './paginas/empresa/Dre.jsx';
import { Caixa } from './paginas/empresa/Caixa.jsx';
import { Vendas } from './paginas/empresa/Vendas.jsx';
import { Clientes } from './paginas/empresa/Clientes.jsx';
import { Equipe } from './paginas/empresa/Equipe.jsx';
import { VigiaFoco } from './componentes/VigiaFoco.jsx';
import { Ajustes } from './paginas/ajustes/Ajustes.jsx';

/* ------------------------------------------------------------------ *
 *  Páginas
 *
 *  Para criar uma nova: uma pasta em src/paginas/, uma entrada aqui e
 *  um item no menu lateral (src/moldura/Lateral.jsx). A URL é #/id (o que
 *  vier depois de outra barra fica para a página, como #/ajustes/senha).
 * ------------------------------------------------------------------ */

const PAGINAS = {
  'visao-geral': { rotulo: 'Visão geral', Pagina: VisaoGeral },
  transacoes:    { rotulo: 'Transações',  Pagina: Transacoes },
  assistente:    { rotulo: 'Assistente IA', Pagina: Assistente },
  agenda:        { rotulo: 'Agenda',      Pagina: Agenda },
  tarefas:       { rotulo: 'Tarefas',     Pagina: Tarefas },
  metas:         { rotulo: 'Metas',       Pagina: Metas },
  treinos:       { rotulo: 'Treinos',     Pagina: Treinos },
  estudos:       { rotulo: 'Estudos',     Pagina: Estudos },
  limites:       { rotulo: 'Relatórios',  Pagina: IrParaLimites },   // endereço antigo: virou aba de Relatórios
  projecoes:     { rotulo: 'Projeções',   Pagina: Projecoes },
  relatorios:    { rotulo: 'Relatórios',  Pagina: Relatorios },
  // Só contas de empresa. Relatórios, Metas, Treinos e Estudos, só na pessoal (areaDisponivel): fora dela o link cai na Visão geral.
  lojas:         { rotulo: 'Lojas',       Pagina: Lojas },
  dre:           { rotulo: 'DRE',         Pagina: Dre },
  caixa:         { rotulo: 'Fluxo de caixa', Pagina: Caixa },
  vendas:        { rotulo: 'Vendas',      Pagina: Vendas },
  clientes:      { rotulo: 'Clientes',    Pagina: Clientes },
  equipe:        { rotulo: 'Equipe',      Pagina: Equipe },
  ajustes:       { rotulo: 'Ajustes',     Pagina: Ajustes },   // pelo menu da conta
};

/** #/limites (endereço antigo) abre Relatórios na aba Limites. */
function IrParaLimites() {
  useEffect(() => { mudarRel({ aba: 'limites' }); location.replace('#/relatorios'); }, []);
  return null;
}

export function App() {
  const { tela } = useEstado();

  // Pergunta à API se já há sessão; a resposta decide qual tela aparece.
  useEffect(() => acompanharSessao(), []);

  return (
    <>
      {tela === 'inicial' && <TelaInicial />}
      {tela === 'login'   && <Login />}
      {tela === 'app'     && <Painel />}
      <CamadaModais />
      <Toasts />
    </>
  );
}

function Painel() {
  const { erro, carregado, offline } = useEstado();
  const rota = useRota();
  const base = rota.split(/[/?]/)[0];   // "tarefas/minhas?t=…" → "tarefas"
  const id = PAGINAS[base] && areaDisponivel(base) ? base : 'visao-geral';
  const { rotulo, Pagina } = PAGINAS[id];

  // Lembretes dos compromissos enquanto o app está aberto.
  useEffect(() => { ligarLembretes(); return desligarLembretes; }, []);

  // Primeiro acesso: a pessoa escolhe as áreas do menu. Fechar sem escolher deixa tudo ligado.
  useEffect(() => { if (carregado) perguntarAreas(); }, [carregado]);

  // Página nova começa do topo.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [id]);

  // Treinos funciona offline com cache local e fila de envio: abre mesmo sem rede.
  const treinosOffline = id === 'treinos' && (offline || erro?.codigo === 'sem_conexao');

  let conteudo;
  if (treinosOffline)  conteudo = <Pagina />;
  else if (erro)       conteudo = <TelaDeErro erro={erro} />;
  else if (!carregado) conteudo = <Esqueleto />;
  else                 conteudo = <Pagina />;

  return <>
    <Moldura pagina={id} rotulo={rotulo}>{conteudo}</Moldura>
    <VigiaFoco />
  </>;
}

let perguntouPara = null;   // conta que já viu a pergunta nesta aba
function perguntarAreas() {
  if (!precisaEscolherAreas() || perguntouPara === estado.usuario.id) return;
  perguntouPara = estado.usuario.id;
  abrirModal('areas', { aoFechar: () => { if (precisaEscolherAreas()) salvarAreas([]).catch(() => {}); } });
}

/** Enquanto a sessão é verificada. */
function TelaInicial() {
  return (
    <div className="fixed inset-0 grid place-items-center" aria-live="polite">
      <LogoIcone className="animate-pulsar" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

function TelaDeErro({ erro }) {
  const semRede = erro?.codigo === 'sem_conexao';
  return (
    <Vazio icone="alerta" titulo={semRede ? 'Você está sem internet' : 'Não foi possível carregar seus dados'} pagina>
      <p className={textoVazio}>
        {semRede
          ? `Sem conexão com o servidor agora. ${areaDisponivel('treinos') ? 'Você ainda pode abrir Treinos offline e sincronizar quando o sinal voltar.' : 'Tente de novo quando o sinal voltar.'}`
          : traduzirErro(erro)}
      </p>
      <div className="mt-2.5 flex flex-wrap justify-center gap-2">
        <button className={btn('primario')} onClick={carregarTudo}>Tentar de novo</button>
        {semRede && areaDisponivel('treinos') && <a className={btn('secundario')} href="#/treinos">Abrir Treinos offline</a>}
      </div>
    </Vazio>
  );
}

/** Silhueta da página enquanto os dados chegam. */
const bloco = 'rounded-2xl bg-linear-90 from-esqueleto from-25% via-fundo via-50% to-esqueleto to-75% bg-size-[200%_100%] animate-reluzir';

function Esqueleto() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Carregando">
      <div className={cx(bloco, 'h-23 max-w-130')} />
      <div className={cx(bloco, 'h-11')} />
      <div className={kpis()}>
        {[1, 2, 3, 4].map(i => <div key={i} className={cx(bloco, 'h-37.5')} />)}
      </div>
      <div className={grade.fluxo}>
        <div className={cx(bloco, 'h-85')} />
        <div className={cx(bloco, 'h-85')} />
      </div>
    </div>
  );
}

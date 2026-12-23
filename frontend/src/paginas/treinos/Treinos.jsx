import { useEffect, useLayoutEffect } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { useRota } from '../../hooks/useRota.js';
import {
  treinos, aoVivo, carregarTreinos, retomarAoVivo, resumoUltimosDias, contarPendentes, sincronizarPendentes,
} from '../../lib/treinos.js';
import { gravacao, retomarGravacao, segundosGravados, MODALIDADES_GPS } from '../../lib/gps.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx, erro as classeErro } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { Abas } from '../../componentes/Abas.jsx';
import { Vazio, textoVazio } from '../../componentes/EstadoVazio.jsx';
import { Icone } from '../../componentes/Icone.jsx';
import { fmtCronometro, fmtDuracao, useAgora } from './pecas.jsx';
import { Hoje } from './Hoje.jsx';
import { Treinar } from './Treinar.jsx';
import { Plano } from './Plano.jsx';
import { Biblioteca } from './Biblioteca.jsx';
import { Historico } from './Historico.jsx';
import { Progresso } from './Progresso.jsx';
import { AoVivo } from './AoVivo.jsx';
import { GravandoGps } from './Gps.jsx';

/* ------------------------------------------------------------------ *
 *  Treinos (#/treinos/<aba>/<sub>/<id>)
 *
 *  Hoje · Treinar · Plano · Biblioteca · Histórico · Progresso.
 *  O treino ao vivo é #/treinos/ao-vivo e a gravação com GPS,
 *  #/treinos/gps. Na demonstração fica desligado: os dados moram na conta.
 * ------------------------------------------------------------------ */

const ABAS = [
  ['hoje', 'Hoje'],
  ['treinar', 'Treinar'],
  ['plano', 'Plano'],
  ['biblioteca', 'Biblioteca'],
  ['historico', 'Histórico'],
  ['progresso', 'Progresso'],
];

// Endereços da primeira versão (links guardados continuam abrindo).
const ANTIGAS = { resumo: 'hoje', fichas: 'biblioteca/fichas', evolucao: 'progresso/evolucao', exercicios: 'biblioteca' };

export function Treinos() {
  const { demo, offline } = useEstado();
  const [, pedida, sub, id] = useRota().split('/');
  const dados = useLoja(treinos);
  const vivo = useLoja(aoVivo);
  const gps = useLoja(gravacao);

  useEffect(() => { if (!demo) { carregarTreinos(); retomarAoVivo(); retomarGravacao(); } }, [demo]);
  useEffect(() => {
    if (demo) return undefined;
    const tentarSincronizar = async () => {
      if (!navigator.onLine) return;
      const { enviados } = await sincronizarPendentes().catch(() => ({ enviados: 0 }));
      if (enviados > 0) {
        toast(enviados === 1 ? '1 treino pendente foi sincronizado.' : `${enviados} itens pendentes foram sincronizados.`);
      }
    };
    const aoVoltar = () => { if (document.visibilityState === 'visible') tentarSincronizar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => document.removeEventListener('visibilitychange', aoVoltar);
  }, [demo]);
  useEffect(() => { if (ANTIGAS[pedida]) location.replace(`#/treinos/${ANTIGAS[pedida]}`); }, [pedida]);
  // Outra aba ou um detalhe (sessão, exercício) começa do topo; trocar de sub-aba não mexe na rolagem.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [pedida, id]);

  if (demo) {
    return (
      <Vazio icone="haltere" titulo="Treinos ficam na sua conta" pagina>
        <p className={textoVazio}>Plano, treino ao vivo, GPS, histórico e progresso precisam de uma conta. Entre para usar.</p>
      </Vazio>
    );
  }

  const pronto = dados.situacao === 'pronto';
  if (pedida === 'ao-vivo' && vivo && pronto) return <AoVivo />;
  if (pedida === 'gps' && gps && pronto) return <GravandoGps />;

  const aba = ABAS.some(([a]) => a === pedida) ? pedida : 'hoje';
  const pendentes = contarPendentes(dados);
  const semRede = offline || dados.modoOffline;
  let conteudo;
  if (dados.situacao === 'erro') {
    conteudo = (
      <div className="flex flex-col items-start gap-3">
        <p className={classeErro} role="alert">{traduzirErro(dados.erro)}</p>
        <button type="button" className={btn('secundario')} onClick={() => carregarTreinos({ forcar: true })}>Tentar de novo</button>
      </div>
    );
  } else if (!pronto) conteudo = <p className="py-6 text-md text-texto-2">Carregando…</p>;
  else if (aba === 'treinar') conteudo = <Treinar sub={sub} />;
  else if (aba === 'plano') conteudo = <Plano sub={sub} />;
  else if (aba === 'biblioteca') conteudo = <Biblioteca sub={sub} id={id} />;
  else if (aba === 'historico') conteudo = <Historico sub={sub} id={id} />;
  else if (aba === 'progresso') conteudo = <Progresso sub={sub} />;
  else conteudo = <Hoje />;

  const semana = pronto ? resumoUltimosDias(dados.sessoes) : null;
  const sub7 = !semana ? 'Plano, treino ao vivo, histórico e progresso.'
    : semana.treinos
      ? `${semana.treinos} ${semana.treinos === 1 ? 'treino' : 'treinos'} nos últimos 7 dias. Cada um conta.`
      : 'Nenhum treino nos últimos 7 dias. Qualquer movimento hoje já vale.';

  return <>
    <CabecalhoPagina eyebrow="Treinos" titulo="Corpo em movimento." acao={false} sub={sub7} />
    {(semRede || pendentes > 0) && <FaixaOffline semRede={semRede} pendentes={pendentes} sincronizando={dados.sincronizando} />}
    {vivo && <FaixaAoVivo treino={vivo} />}
    {gps && <FaixaGps gravacao={gps} />}
    <Abas base="treinos" abas={ABAS} ativa={aba} rotulo="Treinos" />
    <div className="flex flex-col gap-4">{conteudo}</div>
  </>;
}

const faixa = cx('flex items-center gap-3 rounded-2xl border border-laranja-600/25 bg-laranja-100 px-4 py-3 no-underline',
  'text-laranja-700 transition-colors duration-150 hover:border-laranja-600/50');
const pulso = (
  <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-laranja-600 opacity-60" /><span className="relative size-2.5 rounded-full bg-laranja-600" /></span>
);

/** Aviso de treino em andamento (vale para todas as abas). */
function FaixaAoVivo({ treino }) {
  const agora = useAgora(true, 15000);
  const min = Math.max(0, Math.round((agora - treino.inicio) / 60000));
  const feitas = treino.exercicios.reduce((t, e) => t + e.series.filter(s => s.feita).length, 0);
  return (
    <a href="#/treinos/ao-vivo" className={faixa}>
      {pulso}
      <span className="min-w-0 flex-1 truncate text-sm"><b>Treino em andamento:</b> {treino.nome} · {fmtDuracao(min)} · {feitas} {feitas === 1 ? 'série feita' : 'séries feitas'}</span>
      <span className="inline-flex items-center gap-1 text-sm font-bold">Continuar<Icone nome="seta-dir" className="size-4" /></span>
    </a>
  );
}

function FaixaGps({ gravacao: g }) {
  const agora = useAgora(true, 1000);
  return (
    <a href="#/treinos/gps" className={faixa}>
      {pulso}
      <span className="min-w-0 flex-1 truncate text-sm">
        <b>{MODALIDADES_GPS[g.modalidade]} {g.estado === 'pausado' ? 'pausada' : 'gravando'}:</b> {fmtCronometro(segundosGravados(g, agora))} · {(g.metros / 1000).toFixed(2).replace('.', ',')} km
      </span>
      <span className="inline-flex items-center gap-1 text-sm font-bold">Abrir<Icone nome="seta-dir" className="size-4" /></span>
    </a>
  );
}

/** Aviso discreto quando está sem internet ou há treinos aguardando sincronização. */
function FaixaOffline({ semRede, pendentes, sincronizando }) {
  async function sincronizar() {
    const { enviados, restantes } = await sincronizarPendentes().catch(() => ({ enviados: 0, restantes: pendentes }));
    if (enviados > 0) {
      toast(enviados === 1 ? '1 item sincronizado com a conta.' : `${enviados} itens sincronizados com a conta.`);
      carregarTreinos({ forcar: true });
    } else if (restantes > 0) {
      toast('Ainda sem conexão com o servidor. Os treinos continuam seguros no aparelho.', 'erro');
    }
  }
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-amarelo-600/25 bg-amarelo-100/80 px-4 py-3 text-sm text-amarelo-700">
      <Icone nome="celular" className="size-4.5 shrink-0" />
      <span className="min-w-0 flex-1">
        {semRede ? (
          <>
            <b>Modo offline:</b> você pode registrar treinos normalmente na academia; tudo fica salvo neste aparelho
            {pendentes > 0 ? ` (${pendentes} ${pendentes === 1 ? 'aguardando envio' : 'aguardando envio'})` : ''}.
          </>
        ) : (
          <>
            <b>{pendentes} {pendentes === 1 ? 'item salvo offline' : 'itens salvos offline'}</b> aguardando envio para a conta.
          </>
        )}
      </span>
      {pendentes > 0 && !semRede && (
        <button type="button" className={btn('secundario', { tamanho: 'sm' })} disabled={sincronizando} onClick={sincronizar}>
          <Icone nome="repetir" />{sincronizando ? 'Enviando…' : 'Sincronizar agora'}
        </button>
      )}
    </div>
  );
}

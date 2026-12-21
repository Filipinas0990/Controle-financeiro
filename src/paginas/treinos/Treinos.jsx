import { useEffect } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { useRota } from '../../hooks/useRota.js';
import { treinos, aoVivo, carregarTreinos, retomarAoVivo } from '../../lib/treinos.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, cx, erro as classeErro } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { Abas } from '../../componentes/Abas.jsx';
import { Vazio, textoVazio } from '../../componentes/EstadoVazio.jsx';
import { Icone } from '../../componentes/Icone.jsx';
import { fmtDuracao, useAgora } from './pecas.jsx';
import { Resumo } from './Resumo.jsx';
import { Fichas } from './Fichas.jsx';
import { Historico } from './Historico.jsx';
import { Evolucao } from './Evolucao.jsx';
import { Biblioteca } from './Biblioteca.jsx';
import { AoVivo } from './AoVivo.jsx';

/* ------------------------------------------------------------------ *
 *  Treinos (#/treinos/<aba>)
 *
 *  Resumo do dia e da semana, fichas, histórico, evolução por exercício
 *  e a biblioteca. O treino ao vivo é #/treinos/ao-vivo.
 *  Na demonstração fica desligado: os dados moram na conta.
 * ------------------------------------------------------------------ */

const ABAS = [
  ['resumo', 'Resumo'],
  ['fichas', 'Fichas'],
  ['historico', 'Histórico'],
  ['evolucao', 'Evolução'],
  ['exercicios', 'Exercícios'],
];

export function Treinos() {
  const { demo } = useEstado();
  const pedida = useRota().split('/')[1];
  const dados = useLoja(treinos);
  const vivo = useLoja(aoVivo);

  useEffect(() => { if (!demo) { carregarTreinos(); retomarAoVivo(); } }, [demo]);

  if (demo) {
    return (
      <Vazio icone="haltere" titulo="Treinos ficam na sua conta" pagina>
        <p className={textoVazio}>Fichas, treino ao vivo, histórico e evolução precisam de uma conta. Entre para usar.</p>
      </Vazio>
    );
  }

  const pronto = dados.situacao === 'pronto';
  if (pedida === 'ao-vivo' && vivo && pronto) return <AoVivo />;

  const aba = ABAS.some(([id]) => id === pedida) ? pedida : 'resumo';
  let conteudo;
  if (dados.situacao === 'erro') {
    conteudo = (
      <div className="flex flex-col items-start gap-3">
        <p className={classeErro} role="alert">{traduzirErro(dados.erro)}</p>
        <button type="button" className={btn('secundario')} onClick={() => carregarTreinos({ forcar: true })}>Tentar de novo</button>
      </div>
    );
  } else if (!pronto) conteudo = <p className="py-6 text-md text-texto-2">Carregando…</p>;
  else if (aba === 'fichas') conteudo = <Fichas />;
  else if (aba === 'historico') conteudo = <Historico />;
  else if (aba === 'evolucao') conteudo = <Evolucao />;
  else if (aba === 'exercicios') conteudo = <Biblioteca />;
  else conteudo = <Resumo />;

  return <>
    <CabecalhoPagina eyebrow="Treinos" titulo="Corpo em movimento." acao={false}
                     sub="Monte suas fichas, treine com o cronômetro na mão e veja a carga subir." />
    {vivo && <FaixaAoVivo treino={vivo} />}
    <Abas base="treinos" abas={ABAS} ativa={aba} rotulo="Treinos" />
    <div className="flex flex-col gap-4">{conteudo}</div>
  </>;
}

/** Aviso de treino em andamento (vale para todas as abas). */
function FaixaAoVivo({ treino }) {
  const agora = useAgora(true, 15000);
  const min = Math.max(0, Math.round((agora - treino.inicio) / 60000));
  return (
    <a href="#/treinos/ao-vivo"
       className={cx('flex items-center gap-3 rounded-2xl border border-laranja-600/25 bg-laranja-100 px-4 py-3 no-underline',
         'text-laranja-700 transition-colors duration-150 hover:border-laranja-600/50')}>
      <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-laranja-600 opacity-60" /><span className="relative size-2.5 rounded-full bg-laranja-600" /></span>
      <span className="min-w-0 flex-1 truncate text-sm"><b>Treino em andamento:</b> {treino.nome} · {fmtDuracao(min)}</span>
      <span className="inline-flex items-center gap-1 text-sm font-bold">Continuar<Icone nome="seta-dir" className="size-4" /></span>
    </a>
  );
}

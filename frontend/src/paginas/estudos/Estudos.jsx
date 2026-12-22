import { useEffect } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { useRota } from '../../hooks/useRota.js';
import { estudos, carregarEstudos } from '../../lib/estudos.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, erro as classeErro } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { Abas } from '../../componentes/Abas.jsx';
import { Vazio, textoVazio } from '../../componentes/EstadoVazio.jsx';
import { Resumo } from './Resumo.jsx';
import { Foco } from './Foco.jsx';
import { Baralhos } from './Baralhos.jsx';
import { Baralho } from './Baralho.jsx';
import { Revisar } from './Revisar.jsx';
import { Historico } from './Historico.jsx';
import { Materias } from './Materias.jsx';

/* ------------------------------------------------------------------ *
 *  Estudos (#/estudos/<aba>)
 *
 *  Resumo do dia, timer de foco, cartões de revisão, histórico e
 *  matérias. #/estudos/cartoes/<id> abre um baralho;
 *  #/estudos/revisar[/<id>] é a revisão em tela cheia.
 * ------------------------------------------------------------------ */

const ABAS = [
  ['resumo', 'Resumo'],
  ['foco', 'Foco'],
  ['cartoes', 'Cartões'],
  ['historico', 'Histórico'],
  ['materias', 'Matérias'],
];

export function Estudos() {
  const { demo } = useEstado();
  const [, pedida, detalhe] = useRota().split('/');
  const dados = useLoja(estudos);

  useEffect(() => { if (!demo) carregarEstudos(); }, [demo]);

  if (demo) {
    return (
      <Vazio icone="capelo" titulo="Estudos ficam na sua conta" pagina>
        <p className={textoVazio}>Timer de foco, cartões de revisão e histórico precisam de uma conta. Entre para usar.</p>
      </Vazio>
    );
  }

  const pronto = dados.situacao === 'pronto';
  if (pedida === 'revisar' && pronto) return <Revisar baralhoId={detalhe ?? null} />;

  const aba = ABAS.some(([id]) => id === pedida) ? pedida : 'resumo';
  let conteudo;
  if (dados.situacao === 'erro') {
    conteudo = (
      <div className="flex flex-col items-start gap-3">
        <p className={classeErro} role="alert">{traduzirErro(dados.erro)}</p>
        <button type="button" className={btn('secundario')} onClick={() => carregarEstudos({ forcar: true })}>Tentar de novo</button>
      </div>
    );
  } else if (!pronto) conteudo = <p className="py-6 text-md text-texto-2">Carregando…</p>;
  else if (aba === 'foco') conteudo = <Foco />;
  else if (aba === 'cartoes') conteudo = detalhe ? <Baralho id={detalhe} /> : <Baralhos />;
  else if (aba === 'historico') conteudo = <Historico />;
  else if (aba === 'materias') conteudo = <Materias />;
  else conteudo = <Resumo />;

  return <>
    <CabecalhoPagina eyebrow="Estudos" titulo="Cabeça em ordem." acao={false}
                     sub="Foco com hora para acabar, cartões que voltam na hora certa e o tempo de cada matéria." />
    <Abas base="estudos" abas={ABAS} ativa={aba} rotulo="Estudos" />
    <div className="flex flex-col gap-4">{conteudo}</div>
  </>;
}

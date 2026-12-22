import { useEstado } from '../../hooks/useEstado.js';
import { doMes, resumir } from '../../lib/calculos.js';
import { fmt, plural } from '../../lib/formato.js';
import { rotuloMes, nomeMes } from '../../lib/datas.js';
import { verPendentes } from '../../lib/acoes.js';
import { abrirModal } from '../../lib/modais.js';
import { sairDemo } from '../../lib/sessao.js';
import { grade, kpis } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { BarraContexto } from '../../componentes/BarraContexto.jsx';
import { LinhaAviso } from '../../componentes/LinhaAviso.jsx';
import { ResumoDoMes } from './ResumoDoMes.jsx';
import { CardFluxo } from './CardFluxo.jsx';
import { CardCategorias } from './CardCategorias.jsx';
import { CardFuturo } from './CardFuturo.jsx';
import { CardEquilibrio } from './CardEquilibrio.jsx';
import { CardRecentes } from './CardRecentes.jsx';

export function VisaoGeral() {
  const estado = useEstado();
  const empresa = estado.contexto === 'empresa';
  const lista = doMes();
  const r = resumir(lista);

  return (
    <>
      <CabecalhoPagina
        eyebrow="Mais clareza. Mais controle."
        titulo={empresa ? 'Sua empresa, em perspectiva.' : 'Seu dinheiro, em perspectiva.'}
        sub={empresa ? 'Tudo o que você precisa para cuidar das finanças da sua empresa.'
                     : 'Tudo o que você precisa para cuidar da sua vida financeira.'}
      />
      <BarraContexto />
      <AvisoDoMes lista={lista} r={r} />
      <section className={kpis()} aria-label={`Resumo de ${rotuloMes(estado.mesSel)}`}><ResumoDoMes r={r} /></section>
      <div className={grade.fluxo}>
        <CardFluxo />
        <CardCategorias lista={lista} />
      </div>
      <div className={grade.metade}>
        <CardFuturo r={r} />
        <CardEquilibrio r={r} />
      </div>
      <CardRecentes lista={lista} />
    </>
  );
}

/** Linha fina com o recado mais importante do mês. */
function AvisoDoMes({ lista, r }) {
  const estado = useEstado();
  const mes = nomeMes(estado.mesSel).toLowerCase();

  if (estado.demo) {
    return <LinhaAviso texto="Você está explorando com dados de exemplo." tom="laranja" link="Comece com seus dados" aoClicar={sairDemo} />;
  }
  if (!lista.length) {
    return <LinhaAviso texto={`Nenhum lançamento em ${mes} ainda.`} link="Adicionar o primeiro" aoClicar={() => abrirModal('transacao')} />;
  }
  if (r.vencidas) {
    return <LinhaAviso texto={`${plural(r.vencidas, 'conta vencida', 'contas vencidas')} em ${mes}.`} tom="alerta" link="Ver pendentes" aoClicar={verPendentes} />;
  }
  if (r.qtdAPagar) {
    return <LinhaAviso texto={`${plural(r.qtdAPagar, 'conta', 'contas')} a pagar em ${mes}, somando ${fmt(r.aPagar)}.`} tom="laranja" link="Ver pendentes" aoClicar={verPendentes} />;
  }
  return <LinhaAviso texto={`${plural(lista.length, 'lançamento', 'lançamentos')} em ${mes}. Tudo em dia.`} tom="verde" link="Ver transações" href="#/transacoes" />;
}

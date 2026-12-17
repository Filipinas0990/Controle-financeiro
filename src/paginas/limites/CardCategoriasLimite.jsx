import { useEstado } from '../../hooks/useEstado.js';
import { situacaoDo } from '../../lib/limites.js';
import { fmt, fmtPct } from '../../lib/formato.js';
import { nomeMes, chaveHoje, diasNoMes } from '../../lib/datas.js';
import { alternarPrevistosLimites, removerLimite, verCategoria, verRitmoDaCategoria } from '../../lib/acoes.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, card, cx, iconeBtn, rotuloSecao, seloSaude } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Ponto } from '../../componentes/Ponto.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { BarraLimite } from '../../componentes/BarraLimite.jsx';
import { Vazio, textoVazio } from '../../componentes/EstadoVazio.jsx';

/* ------------------------------------------------------------------ *
 *  Categorias: as que têm limite (com a barra) e, embaixo, as que
 *  ainda não têm, com o quanto já foi gasto nelas.
 * ------------------------------------------------------------------ */

const textoSituacao = u => (u.resta < 0 ? `Passou ${fmt(-u.resta)}` : u.resta === 0 ? 'No limite' : `Restam ${fmt(u.resta)}`);

export function CardCategoriasLimite({ c, uso }) {
  const { previstosLimites: previstos } = useEstado();
  const comLimite = uso.filter(u => u.limite);
  const semLimite = uso.filter(u => !u.limite);
  // Só no mês atual: quanto do mês já passou (a marca "hoje" nas barras).
  const hoje = c === chaveHoje() ? new Date().getDate() / diasNoMes(c) : null;
  const fora = semLimite.reduce((a, u) => a + u.usado, 0);

  return (
    <section className={card()} id="limites-categorias">
      <TopoCard titulo="Categorias" sub={`Despesas de ${nomeMes(c).toLowerCase()} em cada categoria, comparadas ao limite`}>
        {comLimite.length > 0 && (
          <button className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('limite')}>
            <Icone nome="mais" />Definir limite
          </button>
        )}
      </TopoCard>

      {comLimite.length ? (
        <>
          <Total itens={comLimite} hoje={hoje} previstos={previstos} />
          <ul className="-mt-2 flex flex-col">
            {comLimite.map(u => <LinhaComLimite key={u.id} u={u} hoje={hoje} previstos={previstos} />)}
          </ul>
          <Legenda hoje={hoje != null} previstos={previstos} />
        </>
      ) : (
        <Vazio icone="limites" titulo="Limites de gastos">
          <p className={textoVazio}>
            Escolha quanto quer gastar em cada categoria. A barra enche conforme as despesas entram, e avisamos quando estiver chegando perto do limite.
          </p>
          <button className={cx(btn('primario'), 'mt-2.5')} onClick={() => abrirModal('limite')}>
            <Icone nome="mais" />Definir limite de gastos
          </button>
        </Vazio>
      )}

      {semLimite.length > 0 && (
        <div className="border-t border-borda pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className={rotuloSecao}>Sem limite</p>
            {fora > 0 && <span className="text-xs text-texto-2 tabular-nums">{fmt(fora)} gastos fora dos limites</span>}
          </div>
          <ul className="flex flex-col">
            {semLimite.map(u => <LinhaSemLimite key={u.id} u={u} />)}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Soma das categorias com limite, numa barra maior com o rótulo "Hoje". */
function Total({ itens, hoje, previstos }) {
  const limite = itens.reduce((a, u) => a + u.limite, 0);
  const pago = itens.reduce((a, u) => a + u.pago, 0);
  const previsto = previstos ? itens.reduce((a, u) => a + u.pendente, 0) : 0;
  const percentual = ((pago + previsto) / limite) * 100;
  return (
    <div className="flex flex-col gap-1.5 border-b border-borda pb-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-semibold text-texto-2">Total das categorias com limite</span>
        <span className="text-sm text-texto-2 tabular-nums">
          <b className="text-lg font-extrabold text-texto">{fmt(pago + previsto)}</b> de {fmt(limite)} · {fmtPct(Math.round(percentual))}
        </span>
      </div>
      <BarraLimite
        grande pago={pago} previsto={previsto} limite={limite} hoje={hoje} situacao={situacaoDo(percentual)}
        rotulo={`Total: ${fmt(pago)} pagos${previsto ? ` e ${fmt(previsto)} previstos` : ''} de ${fmt(limite)} em limites`}
      />
    </div>
  );
}

function LinhaComLimite({ u, hoje, previstos }) {
  const previsto = previstos ? u.pendente : 0;
  const rotulo = `${u.rotulo}: ${fmt(u.pago)} pagos${previsto ? ` e ${fmt(previsto)} previstos` : ''} `
    + `de um limite de ${fmt(u.limite)} (${fmtPct(Math.round(u.percentual))})`;
  return (
    <li className="flex flex-col gap-2.5 border-b border-borda py-4 last:border-b-0">
      <div className="flex items-center gap-2.5">
        <Ponto cor={u.cor} />
        <button
          className="min-w-0 flex-1 truncate bg-transparent text-left text-md font-semibold cursor-pointer hover:underline"
          onClick={() => verCategoria(u.id)} title={`Ver lançamentos de ${u.rotulo}`}
        >
          {u.rotulo}
        </button>
        <div className="flex shrink-0 items-center">
          <button className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => verRitmoDaCategoria(u.id)}
                  title="Ver no gráfico" aria-label={`Ver ${u.rotulo} no gráfico de ritmo`}>
            <Icone nome="projecoes" />
          </button>
          <button className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => abrirModal('limite', { categoria: u.id })}
                  title="Editar limite" aria-label={`Editar o limite de ${u.rotulo}`}>
            <Icone nome="editar" />
          </button>
          <button className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={() => removerLimite(u.id)}
                  title="Remover limite" aria-label={`Remover o limite de ${u.rotulo}`}>
            <Icone nome="lixeira" />
          </button>
        </div>
      </div>
      <BarraLimite pago={u.pago} previsto={previsto} limite={u.limite} hoje={hoje} situacao={u.situacao} rotulo={rotulo} />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-sm text-texto-2">
        <span className="tabular-nums">
          <b className="text-texto">{fmt(u.usado)}</b> de {fmt(u.limite)} · {fmtPct(Math.round(u.percentual))}
          {previsto > 0 && <span className="text-xs text-texto-3"> · {fmt(previsto)} previsto</span>}
        </span>
        <span className={seloSaude(u.situacao)}>
          <Icone nome={u.situacao === 'bom' ? 'check' : 'alerta'} />{textoSituacao(u)}
        </span>
      </div>
    </li>
  );
}

function LinhaSemLimite({ u }) {
  return (
    <li className="flex items-center gap-2.5 border-b border-borda py-1.5 last:border-b-0">
      <Ponto cor={u.cor} />
      <span className="min-w-0 flex-1 truncate text-md">{u.rotulo}</span>
      {u.usado > 0 && <span className="text-sm text-texto-2 tabular-nums">{fmt(u.usado)}</span>}
      <button className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirModal('limite', { categoria: u.id })}
              aria-label={`Definir limite de ${u.rotulo}`}>
        <Icone nome="mais" />Definir
      </button>
    </li>
  );
}

/** O que cada parte da barra quer dizer, e o botão de mostrar/esconder o previsto. */
function Legenda({ hoje, previstos }) {
  const item = 'inline-flex items-center gap-2 text-xs text-texto-2';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borda pt-3.5">
      <div className="flex flex-wrap gap-x-4.5 gap-y-2">
        <span className={item}><i className="h-2 w-4 shrink-0 rounded-full bg-verde-600" />Pago</span>
        {previstos && <span className={item}><i className="h-2 w-4 shrink-0 rounded-full bg-verde-600/35" />Previsto (pendente)</span>}
        {hoje && <span className={item}><i className="h-3 w-0.5 shrink-0 rounded-xs bg-texto-2" />Hoje: onde o gasto estaria num ritmo constante</span>}
      </div>
      <button className={btn('fantasma', { tamanho: 'sm' })} aria-pressed={!previstos} onClick={alternarPrevistosLimites}>
        <Icone nome={previstos ? 'olho-fechado' : 'olho'} />{previstos ? 'Esconder previstos' : 'Mostrar previstos'}
      </button>
    </div>
  );
}

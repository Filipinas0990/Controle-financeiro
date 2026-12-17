import { useEstado } from '../../hooks/useEstado.js';
import { alternarTabela } from '../../lib/acoes.js';
import { btn, card, neg, tabela, tabelaWrap } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { graficoVazio } from '../../graficos/classes.js';

/** Botão "Ver tabela / Ocultar tabela" (o valor nunca fica só na dica do gráfico). */
export function BotaoTabela({ id }) {
  const { tabelasAbertas } = useEstado();
  const aberta = !!tabelasAbertas[id];
  return (
    <button className={btn('fantasma', { tamanho: 'sm' })} aria-expanded={aberta} onClick={() => alternarTabela(id)}>
      <Icone nome="tabela" />{aberta ? 'Ocultar tabela' : 'Ver tabela'}
    </button>
  );
}

/** Tabela que abre e fecha pelo BotaoTabela de mesmo id. */
export function TabelaRecolhivel({ id, children }) {
  const { tabelasAbertas } = useEstado();
  return <div className={tabelaWrap} hidden={!tabelasAbertas[id]}>{children}</div>;
}

/** Casca de card com gráfico e a tabela equivalente. Com `vazio`, mostra só o recado. */
export function CardGrafico({ id, titulo, sub, legenda, vazio, tabela, children }) {
  return (
    <section className={card()} id={`card-${id}`}>
      <TopoCard titulo={titulo} sub={sub}>
        {!vazio && <BotaoTabela id={id} />}
      </TopoCard>
      {vazio ? <p className={graficoVazio}>{vazio}</p> : (
        <>
          {legenda}
          {children}
          <TabelaRecolhivel id={id}>{tabela}</TabelaRecolhivel>
        </>
      )}
    </section>
  );
}

/**
 * Tabela mês a mês. celulas(m) devolve uma lista: texto, ou [texto, negativo?]
 * para pintar o valor de vermelho.
 */
export function TabelaMeses({ meses, colunas, celulas }) {
  return (
    <table className={tabela}>
      <thead><tr><th>Mês</th>{colunas.map(c => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>
        {meses.map(m => (
          <tr key={m.chave}>
            <td>{m.nome}</td>
            {celulas(m).map((c, i) => (Array.isArray(c)
              ? <td key={i} className={c[1] ? neg : undefined}>{c[0]}</td>
              : <td key={i}>{c}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

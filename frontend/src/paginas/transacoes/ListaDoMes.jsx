import { useEstado } from '../../hooks/useEstado.js';
import { ordenarPorData, valorEfetivo } from '../../lib/calculos.js';
import { fmt } from '../../lib/formato.js';
import { rotuloMes, dataLonga, hojeIso } from '../../lib/datas.js';
import { limparFiltros } from '../../lib/acoes.js';
import { EstadoVazio } from '../../componentes/EstadoVazio.jsx';
import { LinhaTransacao } from '../../componentes/LinhaTransacao.jsx';
import { filtrar } from './filtros.js';

/** Lançamentos do mês que passam nos filtros, agrupados por dia (mais recente primeiro). */
export function ListaDoMes({ lista }) {
  const { mesSel, filtros } = useEstado();

  if (!lista.length) {
    return (
      <EstadoVazio
        titulo={`Nada lançado em ${rotuloMes(mesSel).toLowerCase()}`}
        texto="Registre receitas, despesas e contas a pagar para acompanhar o mês."
        botao="Nova transação"
      />
    );
  }

  const filtradas = filtrar(lista, filtros);
  if (!filtradas.length) {
    return (
      <EstadoVazio
        titulo="Nenhum lançamento com esses filtros"
        texto="Tente outra busca ou mostre todos os lançamentos do mês."
        botao="Limpar filtros"
        aoClicar={limparFiltros}
      />
    );
  }

  const porDia = new Map();
  ordenarPorData(filtradas).forEach(t => {
    if (!porDia.has(t.dataEf)) porDia.set(t.dataEf, []);
    porDia.get(t.dataEf).push(t);
  });
  const hoje = hojeIso();

  return [...porDia].map(([dia, itens]) => {
    const total = itens.reduce((a, t) => a + (t.tipo === 'entrada' ? 1 : -1) * valorEfetivo(t), 0);
    return (
      <section className="pt-3.5" aria-label={dataLonga(dia)} key={dia}>
        <header className="flex justify-between gap-3 px-2 pb-1.5 text-2xs font-bold uppercase tracking-wide text-texto-3">
          <span>{dataLonga(dia)}{dia === hoje && <> <em className="not-italic text-marca-700">· hoje</em></>}</span>
          <span className="normal-case tracking-[0] tabular-nums">{total >= 0 ? '+' : '−'} {fmt(Math.abs(total))}</span>
        </header>
        <ul className="flex flex-col">{itens.map(t => <LinhaTransacao key={t.id} t={t} />)}</ul>
      </section>
    );
  });
}

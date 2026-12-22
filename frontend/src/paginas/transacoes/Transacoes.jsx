import { useEstado } from '../../hooks/useEstado.js';
import { doMes, resumir } from '../../lib/calculos.js';
import { categoriasDe } from '../../lib/categorias.js';
import { fmt } from '../../lib/formato.js';
import { mudarFiltros } from '../../lib/acoes.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, busca, card } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Ponto } from '../../componentes/Ponto.jsx';
import { Seletor } from '../../componentes/Seletor.jsx';
import { Filtro } from '../../componentes/Filtro.jsx';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { BarraContexto } from '../../componentes/BarraContexto.jsx';
import { FILTROS_TIPO } from './filtros.js';
import { ListaDoMes } from './ListaDoMes.jsx';

/** Total do mês: pílula no desktop; no celular, mini-card (rótulo em cima, valor embaixo). */
function ChipResumo({ rotulo, valor, cor }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-borda bg-superficie px-3.5 py-2.5 text-sm text-texto-2 sm:inline-flex sm:flex-row sm:items-center sm:gap-2 sm:rounded-full sm:py-2.25">
      <span className="inline-flex items-center gap-2"><Ponto cor={cor} />{rotulo}</span>
      <strong className="text-md text-texto tabular-nums sm:text-sm">{valor}</strong>
    </div>
  );
}

export function Transacoes() {
  const estado = useEstado();
  const { filtros, contexto } = estado;
  const lista = doMes();
  const r = resumir(lista);

  // Categorias de despesa e de receita, sem repetir ("Outros" existe nas duas).
  // As escondidas entram também (marcadas), para achar lançamentos antigos.
  const vistas = new Set();
  const categorias = [...categoriasDe(contexto, 'saida', { escondidas: true }), ...categoriasDe(contexto, 'entrada', { escondidas: true })]
    .filter(c => !vistas.has(c.id) && vistas.add(c.id));

  return (
    <>
      <CabecalhoPagina
        eyebrow="Transações"
        titulo="Cada real no seu lugar."
        sub={contexto === 'empresa' ? 'Registre, categorize e acompanhe o caixa da sua empresa.'
                                    : 'Registre, categorize e acompanhe o que entra e o que sai.'}
      />
      <BarraContexto />
      {/* Celular: grade de 2; com número ímpar de totais, o último ocupa a linha inteira. */}
      <section className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap [&>:last-child:nth-child(odd)]:col-span-2" aria-label="Totais do mês">
        <ChipResumo rotulo="Receitas" valor={fmt(r.receitas)} cor="var(--color-verde-600)" />
        <ChipResumo rotulo="Despesas" valor={fmt(r.despesas)} cor="var(--color-vermelho-600)" />
        <ChipResumo rotulo="Saldo"    valor={fmt(r.saldo)}    cor="var(--color-marca-800)" />
        <ChipResumo rotulo="A pagar"  valor={fmt(r.aPagar)}   cor="var(--color-amarelo-600)" />
        {r.aReceber > 0 && <ChipResumo rotulo="A receber" valor={fmt(r.aReceber)} cor="var(--color-azul-600)" />}
      </section>

      <section className={card('lista')}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borda px-4 py-4 sm:px-5">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mostrar">
            {FILTROS_TIPO.map(x => (
              <Filtro key={x.valor} ativo={filtros.tipo === x.valor} rotulo={x.rotulo} conta={lista.filter(x.conta).length}
                      onClick={() => mudarFiltros({ tipo: x.valor })} />
            ))}
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <label className="relative flex w-full items-center sm:w-auto">
              <Icone nome="busca" className="pointer-events-none absolute left-2.75 size-4 text-texto-3" />
              <span className="sr-only">Buscar pela descrição</span>
              <input className={busca} type="search" placeholder="Buscar descrição" autoComplete="off"
                     value={filtros.busca} onChange={e => mudarFiltros({ busca: e.target.value })} />
            </label>
            <Seletor className="max-sm:flex-1" classeSelect="max-sm:w-full" aria-label="Filtrar por categoria"
                     value={filtros.categoria} onChange={e => mudarFiltros({ categoria: e.target.value })}>
              <option value="">Todas as categorias</option>
              {categorias.map(c => <option key={c.id} value={c.id}>{c.rotulo}{c.escondida ? ' (escondida)' : ''}</option>)}
              <option value="__sem">Sem categoria</option>
            </Seletor>
            <button className={btn('fantasma')} onClick={() => abrirModal('categorias')}>
              <Icone nome="etiqueta" />Categorias
            </button>
            <button className={btn('fantasma')} onClick={() => abrirModal('importar')}>
              <Icone nome="upload" />Importar extrato
            </button>
            <button className={btn('fantasma')} onClick={() => abrirModal('atividades', { chave: estado.mesSel, contexto })}>
              <Icone nome="historico" />Atividades
            </button>
          </div>
        </div>
        <div className="px-3 pt-1 pb-3 sm:px-5"><ListaDoMes lista={lista} /></div>
      </section>
    </>
  );
}

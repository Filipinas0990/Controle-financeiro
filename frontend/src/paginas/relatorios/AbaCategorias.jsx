import { useCallback, useRef, useState } from 'react';
import { cx } from '../../estilos/classes.js';
import { IconeCategoria } from '../../componentes/IconeCategoria.jsx';
import { Rosca } from '../../graficos/Rosca.jsx';
import { LinhaDica } from '../../graficos/Dica.jsx';
import { rel, mudarRel, ESCALAS, escalasDisponiveis, escalaEfetiva, intervalos } from './periodo.js';
import { porCategoria, num, porcento, reais } from './dados.js';
import { AcoesExportar, CaixaNaoPagas, Escalas, IconeRel, useFecharFora } from './pecas.jsx';
import { LinhasCategorias } from './LinhasCategorias.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Categorias: despesas e receitas por categoria, em rosca
 *  (lista + gráfico) ou em linhas ao longo do período (gráfico + tabela)
 * ------------------------------------------------------------------ */

export function AbaCategorias({ p, lista, contexto }) {
  const emLinhas = rel.grafico === 'linhas';
  const escala = escalaEfetiva(rel.escalaCat, p);
  const faixas = emLinhas ? intervalos(p, escala) : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <h2 className="text-lg font-bold">Categorias</h2>
        <Filtros />
        <div className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2 print:hidden">
          {emLinhas && (
            <Escalas opcoes={ESCALAS} valor={escala} disponiveis={escalasDisponiveis(p)} aoMudar={e => mudarRel({ escalaCat: e })} />
          )}
          <AlternarGrafico />
          <AcoesExportar />
        </div>
      </div>

      <SecaoCategorias titulo="Despesas" nome="despesa" itens={porCategoria(lista, 'saida', contexto, faixas)} faixas={faixas} />
      <hr className="border-borda" />
      <SecaoCategorias titulo="Receitas" nome="receita" itens={porCategoria(lista, 'entrada', contexto, faixas)} faixas={faixas} />
    </>
  );
}

function Filtros() {
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);
  const fechar = useCallback(() => setAberto(false), []);
  useFecharFora(ref, aberto, fechar);
  return (
    <div ref={ref} className="relative print:hidden">
      <button
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda bg-superficie-2 px-3.5 text-sm font-semibold text-texto-2 cursor-pointer hover:text-texto"
        aria-expanded={aberto} onClick={() => setAberto(a => !a)}
      >
        <IconeRel nome="filtros" className="size-4" />Filtros
      </button>
      {aberto && (
        <div className="absolute top-full left-0 z-30 mt-2 w-max max-w-[80vw] animate-surgir rounded-xl border border-borda bg-superficie p-4 shadow-alta">
          <CaixaNaoPagas />
        </div>
      )}
    </div>
  );
}

const GRAFICOS = [['rosca', 'Gráfico de rosca'], ['linhas', 'Gráfico de linhas']];

function AlternarGrafico() {
  return (
    <div className="flex gap-1 rounded-xl border border-borda bg-superficie-2 p-1" role="group" aria-label="Tipo de gráfico">
      {GRAFICOS.map(([v, rotulo]) => {
        const ativo = rel.grafico === v;
        return (
          <button
            key={v} aria-pressed={ativo} title={rotulo} aria-label={rotulo} onClick={() => mudarRel({ grafico: v })}
            className={cx(
              'grid h-8.5 w-12 place-items-center rounded-lg cursor-pointer transition-colors',
              ativo ? 'bg-superficie text-marca-600 shadow-aba' : 'text-texto-3 hover:text-texto-2',
            )}
          >
            <IconeRel nome={v} className="size-5" />
          </button>
        );
      })}
    </div>
  );
}

function SecaoCategorias({ titulo, nome, itens, faixas }) {
  const total = itens.reduce((a, c) => a + c.valor, 0);
  let conteudo;
  if (!itens.length) conteudo = <Vazio nome={nome} emLinhas={!!faixas} />;
  else if (faixas) {
    conteudo = (
      <>
        <LinhasCategorias categorias={itens} faixas={faixas} rotuloAria={`${titulo} por categoria ao longo do período`} />
        <TabelaCategorias itens={itens} faixas={faixas} />
      </>
    );
  } else {
    conteudo = (
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <ListaCategorias itens={itens} total={total} />
        <div className="w-full max-w-80 justify-self-center lg:justify-self-end">
          <Rosca
            tamanho={320} espessura={70}
            fatias={itens.map(c => ({
              rotulo: c.rotulo, valor: c.valor, cor: c.cor,
              dica: (
                <>
                  <strong>{c.rotulo}</strong>
                  <LinhaDica cor={c.cor} rotulo={reais(c.valor)} valor={porcento(c.valor, total)} />
                </>
              ),
            }))}
            rotuloAria={`${titulo} por categoria: ${itens.map(c => `${c.rotulo} ${porcento(c.valor, total)}`).join(', ')}`}
          />
        </div>
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-6 py-7">
      <h3 className="text-lg font-semibold text-texto-2">{titulo}</h3>
      {conteudo}
    </section>
  );
}

function ListaCategorias({ itens, total }) {
  return (
    <div>
      <ul>
        {itens.map(c => (
          <li key={c.id || c.rotulo} className="flex items-center gap-3.5 border-b border-borda py-3">
            <IconeCategoria cat={c} />
            <span className="min-w-0 flex-1 truncate text-md font-medium">{c.rotulo}</span>
            <span className="flex flex-col items-end">
              <b className="text-md font-semibold tabular-nums">{num(c.valor)}</b>
              <small className="text-2xs text-texto-3 tabular-nums">{porcento(c.valor, total)}</small>
            </span>
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-end gap-3 pt-5">
        <span className="text-xs text-texto-3">Total</span>
        <b className="text-lg font-semibold tabular-nums">{num(total)}</b>
      </p>
    </div>
  );
}

function TabelaCategorias({ itens, faixas }) {
  const celula = 'whitespace-nowrap px-4 py-3 text-center tabular-nums';
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 min-w-44 border-r border-borda bg-superficie sm:min-w-56"><span className="sr-only">Categoria</span></th>
            {faixas.map(f => <th key={f.de} className={cx(celula, 'text-2xs font-medium text-texto-2')}>{f.rotulo}</th>)}
            <th className={cx(celula, 'text-2xs font-semibold text-texto-2')}>Total</th>
          </tr>
        </thead>
        <tbody>
          {itens.map(c => (
            <tr key={c.id || c.rotulo}>
              <th scope="row" className="sticky left-0 z-10 border-t border-r border-borda bg-superficie py-2.5 pr-4 text-left font-medium">
                <span className="flex items-center gap-3"><IconeCategoria cat={c} pequeno /><span className="truncate">{c.rotulo}</span></span>
              </th>
              {c.valores.map((v, i) => (
                <td key={faixas[i].de} className={cx(celula, 'border-t border-borda', v ? 'text-texto' : 'text-texto-3/70')}>{num(v)}</td>
              ))}
              <td className={cx(celula, 'border-t border-borda font-semibold')}>{num(c.valor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Sem lançamentos: desenho cinza no lugar do gráfico. */
function Vazio({ nome, emLinhas }) {
  return (
    <div className="flex flex-col items-center gap-6 py-2 text-center sm:flex-row sm:gap-14 sm:px-8 sm:text-left">
      {emLinhas ? (
        <svg width="170" height="90" viewBox="0 0 170 90" aria-hidden="true">
          {[52, 72, 40, 64, 46, 84, 30].map((h, i) => (
            <rect key={i} x={i * 23} y={90 - h} width="15" height={h} rx="2" fill={i % 2 ? 'var(--color-borda)' : 'var(--color-texto-3)'} />
          ))}
        </svg>
      ) : (
        <svg width="110" height="110" viewBox="0 0 110 110" aria-hidden="true">
          <circle cx="55" cy="55" r="42" fill="none" stroke="var(--color-borda)" strokeWidth="22" />
          <path d="M55 13a42 42 0 0 1 36.4 63" fill="none" stroke="var(--color-texto-3)" strokeWidth="22" />
          <path d="M91.4 76A42 42 0 0 1 40 94.2" fill="none" stroke="var(--color-serie-3)" strokeWidth="22" />
        </svg>
      )}
      <div>
        <strong className="block text-md font-semibold">Nenhuma {nome} no período</strong>
        <p className="mt-1.5 text-sm text-texto-2">Adicione lançamentos para visualizar suas {nome}s</p>
      </div>
    </div>
  );
}

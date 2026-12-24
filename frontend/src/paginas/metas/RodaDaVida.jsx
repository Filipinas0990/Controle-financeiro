import { useEffect, useMemo, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { abrirModal } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Seletor } from '../../componentes/Seletor.jsx';
import { hojeIso } from '../../lib/datas.js';
import { areasDaRoda, notasAte, pontosDoRadar, gravarNotas, abertas } from '../../lib/metas.js';
import { fmtData } from '../tarefas/pecas.jsx';
import { avisar } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Roda da vida: nota de 1 a 10 por área, uma foto por dia, radar com
 *  a comparação com uma foto anterior e as metas de cada área.
 * ------------------------------------------------------------------ */

const RAIO = 120;
const MARGEM = 100;

function quebrar(nome) {
  if (nome.length <= 10 || !nome.includes(' ')) return [nome];
  const palavras = nome.split(' ');
  const meio = Math.ceil(palavras.length / 2);
  return [palavras.slice(0, meio).join(' '), palavras.slice(meio).join(' ')];
}

function Radar({ areas, notas, comparar }) {
  const pts = pontosDoRadar(areas.map(a => notas[a.chave]), RAIO);
  const ptsAntes = comparar ? pontosDoRadar(areas.map(a => comparar[a.chave]), RAIO) : null;
  const eixos = pontosDoRadar(areas.map(() => 10), RAIO);
  const rotulos = pontosDoRadar(areas.map(() => 10), RAIO + 18);
  const caminho = p => p.map(([x, y]) => `${x},${y}`).join(' ');
  const lado = (RAIO + MARGEM) * 2;
  return (
    <svg viewBox={`${-lado / 2} ${-lado / 2} ${lado} ${lado}`} className="mx-auto w-full max-w-[430px]" role="img"
         aria-label={`Roda da vida: ${areas.map(a => `${a.nome} ${notas[a.chave]}`).join(', ')}`}>
      {[2, 4, 6, 8, 10].map(n => (
        <polygon key={n} points={caminho(pontosDoRadar(areas.map(() => n), RAIO))} fill={n === 10 ? 'var(--color-superficie-2)' : 'none'}
                 stroke="var(--color-borda)" strokeWidth="1" />
      ))}
      {eixos.map(([x, y], i) => <line key={areas[i].chave} x1="0" y1="0" x2={x} y2={y} stroke="var(--color-borda)" strokeWidth="1" />)}
      {ptsAntes && <polygon points={caminho(ptsAntes)} fill="none" stroke="var(--color-texto-3)" strokeWidth="1.6" strokeDasharray="4 4" />}
      <polygon points={caminho(pts)} fill="color-mix(in srgb, var(--color-marca-600) 16%, transparent)" stroke="var(--color-marca-600)" strokeWidth="2" strokeLinejoin="round" className="transition-all duration-300" />
      {pts.map(([x, y], i) => <circle key={areas[i].chave} cx={x} cy={y} r="3.5" fill="var(--color-marca-600)" />)}
      {rotulos.map(([x, y], i) => {
        const linhas = quebrar(areas[i].nome);
        const ancora = Math.abs(x) < 8 ? 'middle' : x > 0 ? 'start' : 'end';
        const base = y < -8 ? y - (linhas.length - 1) * 13 : Math.abs(y) <= 8 ? y - ((linhas.length - 1) * 13) / 2 + 4 : y + 10;
        return (
          <text key={areas[i].chave} x={x} y={base} textAnchor={ancora} className="fill-texto-2 text-[11.5px] font-semibold">
            {linhas.map((l, j) => <tspan key={l} x={x} dy={j ? 13 : 0}>{l}</tspan>)}
            <tspan x={x} dy="14" className="fill-marca-700 font-bold">{notas[areas[i].chave]}</tspan>
          </text>
        );
      })}
    </svg>
  );
}

export function RodaDaVida({ ctx }) {
  const estado = useEstado();
  const hoje = hojeIso();
  const areas = areasDaRoda(estado.prefsMetas);
  const atuais = useMemo(() => notasAte(estado.rodaNotas), [estado.rodaNotas]);
  const [rascunho, setRascunho] = useState(atuais);
  const [salvando, setSalvando] = useState(false);
  const fotos = estado.rodaNotas;
  const anteriores = fotos.filter(f => f.data < hoje);
  const [compararCom, setCompararCom] = useState('');
  const comparar = compararCom ? notasAte(fotos, compararCom) : null;
  const deHoje = fotos.find(f => f.data === hoje);

  useEffect(() => { setRascunho(atuais); }, [atuais]);

  const mudou = areas.some(a => rascunho[a.chave] !== atuais[a.chave]);
  const mudar = (chave, n) => setRascunho(r => ({ ...r, [chave]: Math.max(1, Math.min(10, n)) }));
  const metasDaArea = chave => abertas(estado.metas).filter(m => m.area === chave).length;
  const media = (areas.reduce((s, a) => s + rascunho[a.chave], 0) / Math.max(1, areas.length)).toFixed(1).replace('.', ',');

  async function salvar() {
    setSalvando(true);
    try {
      await gravarNotas(hoje, Object.fromEntries(areas.map(a => [a.chave, rascunho[a.chave]])));
      toast('Notas de hoje guardadas.');
    } catch (erro) { avisar(erro); } finally { setSalvando(false); }
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] text-texto sm:text-[30px]">Roda da vida</h1>
          <p className="mt-1 max-w-[60ch] text-sm text-texto-2">Uma nota de 1 a 10 para cada área, do jeito que está hoje. Não existe nota certa: é só para enxergar onde vale pôr energia.</p>
        </div>
        <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('areas-roda')}>
          <Icone nome="editar" />Áreas
        </button>
      </header>

      {ctx === 'trabalho' && (
        <p className="rounded-xl bg-superficie-2 px-4 py-2.5 text-sm text-texto-2">A roda olha para a Vida: as metas de Trabalho não têm área. As contagens abaixo mostram as metas de Vida.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
        <section className="flex flex-col gap-3 rounded-2xl border border-borda bg-superficie p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-texto-2">Média <b className="text-texto tabular-nums">{media}</b>
              {deHoje ? <span className="text-texto-3"> · foto de hoje</span> : fotos[0] ? <span className="text-texto-3"> · última foto em {fmtData(fotos[0].data)}</span> : <span className="text-texto-3"> · todas começam em 5</span>}
            </p>
            {anteriores.length > 0 && (
              <Seletor tamanho="sm" value={compararCom} onChange={e => setCompararCom(e.target.value)} aria-label="Comparar com">
                <option value="">Comparar com…</option>
                {anteriores.map(f => <option key={f.data} value={f.data}>{fmtData(f.data)}</option>)}
              </Seletor>
            )}
          </div>
          <Radar areas={areas} notas={rascunho} comparar={comparar} />
          {comparar && (
            <p className="flex items-center justify-center gap-4 text-2xs text-texto-2">
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-marca-600" />Agora</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-texto-3" />{fmtData(compararCom)}</span>
            </p>
          )}
        </section>

        <section className="flex flex-col gap-1 rounded-2xl border border-borda bg-superficie p-2 sm:p-3">
          <ul className="flex flex-col">
            {areas.map((a) => {
              const n = rascunho[a.chave];
              const delta = comparar ? n - comparar[a.chave] : 0;
              const qtd = metasDaArea(a.chave);
              return (
                <li key={a.chave} className="flex flex-col gap-1.5 rounded-xl px-2.5 py-2.5 hover:bg-superficie-2/60">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-texto">{a.nome}</span>
                    {comparar && delta !== 0 && (
                      <span className={cx('text-2xs font-bold tabular-nums', delta > 0 ? 'text-verde-700' : 'text-texto-3')}>{delta > 0 ? `+${delta}` : delta}</span>
                    )}
                    <button type="button" onClick={() => abrirModal('nova-meta', { padrao: { contexto: 'vida', area: a.chave } })}
                            className="cursor-pointer rounded-md px-1.5 py-0.5 text-2xs font-semibold text-texto-3 hover:bg-superficie hover:text-marca-700"
                            title={`Nova meta em ${a.nome}`}>
                      {qtd ? `${qtd} ${qtd === 1 ? 'meta' : 'metas'}` : '+ meta'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => mudar(a.chave, n - 1)} disabled={n <= 1} aria-label={`Diminuir ${a.nome}`}
                            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg border border-borda text-texto-2 hover:text-texto disabled:cursor-default disabled:opacity-40 sem-hover:size-9 sem-hover:text-lg">−</button>
                    <input type="range" min="1" max="10" step="1" value={n} onChange={e => mudar(a.chave, Number(e.target.value))}
                           aria-label={`Nota de ${a.nome}`} className="h-7 min-w-0 flex-1 cursor-pointer accent-marca-600" />
                    <button type="button" onClick={() => mudar(a.chave, n + 1)} disabled={n >= 10} aria-label={`Aumentar ${a.nome}`}
                            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg border border-borda text-texto-2 hover:text-texto disabled:cursor-default disabled:opacity-40 sem-hover:size-9 sem-hover:text-lg">+</button>
                    <b className="w-6 text-right text-md tabular-nums text-marca-700">{n}</b>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-borda/70 px-2 pt-3 pb-1">
            {mudou && <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => setRascunho(atuais)}>Desfazer</button>}
            <button type="button" className={btn('marca', { tamanho: 'sm' })} disabled={!mudou || salvando} onClick={salvar}>
              <Icone nome="check" />{deHoje ? 'Atualizar a foto de hoje' : 'Guardar as notas de hoje'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

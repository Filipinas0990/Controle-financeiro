import { useEffect, useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { estudos, cartoesParaRevisar, responderCartao, agendarCartao, fmtIntervalo, NOTAS } from '../../lib/estudos.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, card, cx, erro as classeErro } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';

/* ------------------------------------------------------------------ *
 *  Revisão (#/estudos/revisar ou #/estudos/revisar/<baralho>)
 *
 *  Mostra a frente; a pessoa pensa, vira e diz como foi. "Errei" põe o
 *  cartão no fim da fila de hoje. Atalhos: espaço vira, 1–4 respondem.
 * ------------------------------------------------------------------ */

const BOTOES = [
  { nota: 'errei',   tecla: '1', classe: 'border-vermelho-600/30 bg-vermelho-100 text-vermelho-700 hover:border-vermelho-600' },
  { nota: 'dificil', tecla: '2', classe: 'border-amarelo-600/30 bg-amarelo-100 text-amarelo-700 hover:border-amarelo-600' },
  { nota: 'bom',     tecla: '3', classe: 'border-verde-600/30 bg-verde-100 text-verde-700 hover:border-verde-600' },
  { nota: 'facil',   tecla: '4', classe: 'border-azul-600/30 bg-azul-100 text-azul-700 hover:border-azul-600' },
];

export function Revisar({ baralhoId }) {
  const { baralhos } = useLoja(estudos);
  const baralho = baralhos.find(b => b.id === baralhoId);
  const voltar = baralhoId ? `#/estudos/cartoes/${baralhoId}` : '#/estudos/cartoes';
  const [fila, setFila] = useState(null);
  const [virado, setVirado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [placar, setPlacar] = useState({ total: 0, acertos: 0, unicos: new Set() });
  const [inicial, setInicial] = useState(0);

  useEffect(() => {
    let vivo = true;
    cartoesParaRevisar(baralhoId).then(l => { if (vivo) { setFila(l); setInicial(l.length); } }, e => vivo && setErro(e));
    return () => { vivo = false; };
  }, [baralhoId]);

  const atual = fila?.[0];

  async function responder(nota) {
    if (!atual || enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      const novo = await responderCartao(atual, nota);
      setPlacar(p => ({ total: p.total + 1, acertos: p.acertos + (nota === 'errei' ? 0 : 1), unicos: new Set(p.unicos).add(atual.id) }));
      setFila(f => (nota === 'errei' ? [...f.slice(1), novo] : f.slice(1)));
      setVirado(false);
    } catch (falha) {
      setErro(falha);
    } finally {
      setEnviando(false);
    }
  }

  // Teclado: espaço/Enter vira; 1–4 respondem depois de virar.
  useEffect(() => {
    function tecla(e) {
      if (e.target.closest('input, textarea, select, [role="dialog"]')) return;
      if (!virado && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setVirado(true); return; }
      const b = virado && BOTOES.find(x => x.tecla === e.key);
      if (b) { e.preventDefault(); responder(b.nota); }
    }
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const cabecalho = (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-2xs font-bold uppercase tracking-wider text-violeta-700">Revisão</p>
        <h1 className="truncate font-titulo text-[28px] leading-tight">{baralho?.nome ?? 'Todos os baralhos'}</h1>
      </div>
      <a className={btn('fantasma')} href={voltar}>{atual ? 'Sair' : 'Voltar'}</a>
    </header>
  );

  if (!fila) {
    return (
      <div className="flex w-full max-w-2xl flex-col gap-4">
        {cabecalho}
        {erro ? <p className={classeErro} role="alert">{traduzirErro(erro)}</p> : <p className="py-6 text-md text-texto-2">Separando os cartões de hoje…</p>}
      </div>
    );
  }

  if (!atual) {
    const pct = placar.total ? Math.round((placar.acertos / placar.total) * 100) : 0;
    return (
      <div className="flex w-full max-w-2xl flex-col gap-4">
        {cabecalho}
        <section className={cx(card(), 'items-center py-10 text-center')}>
          <span className="text-4xl" aria-hidden="true">{placar.total ? '🎉' : '✅'}</span>
          <h2 className="text-xl font-bold">{placar.total ? 'Revisão feita!' : 'Nada para revisar agora'}</h2>
          <p className="text-sm text-texto-2">
            {placar.total
              ? `${placar.unicos.size} ${placar.unicos.size === 1 ? 'cartão' : 'cartões'}, ${placar.total} ${placar.total === 1 ? 'resposta' : 'respostas'}, ${pct}% de acerto.`
              : 'Os cartões voltam no dia marcado. Que tal criar alguns novos?'}
          </p>
          <a className={btn('primario')} href={voltar}>{baralhoId ? 'Voltar ao baralho' : 'Voltar aos baralhos'}</a>
        </section>
      </div>
    );
  }

  const feitos = placar.unicos.size;
  return (
    <div className="flex w-full max-w-2xl flex-col gap-4 pb-24">
      {cabecalho}
      <div className="flex items-center gap-3">
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-superficie-2">
          <span className="block h-full rounded-full bg-violeta-600 transition-[width] duration-300" style={{ width: `${inicial ? (feitos / inicial) * 100 : 0}%` }} />
        </span>
        <span className="font-mono text-xs tabular-nums text-texto-2">{fila.length} na fila</span>
      </div>

      <section className={cx(card(), 'min-h-72 gap-0 p-0 sm:p-0')}>
        <button type="button" onClick={() => setVirado(true)} disabled={virado}
                className="flex flex-1 cursor-pointer flex-col items-center justify-center gap-2 px-6 py-10 text-center disabled:cursor-default">
          <span className="text-2xs font-bold uppercase tracking-wider text-texto-3">Pergunta</span>
          <span className="text-xl font-semibold whitespace-pre-line break-words">{atual.frente}</span>
          {!virado && <span className="mt-4 text-xs text-texto-3">Pense na resposta e toque para virar (espaço)</span>}
        </button>
        {virado && (
          <div className="flex flex-col items-center gap-2 border-t border-dashed border-borda px-6 py-8 text-center">
            <span className="text-2xs font-bold uppercase tracking-wider text-texto-3">Resposta</span>
            <span className="text-lg whitespace-pre-line break-words">{atual.verso}</span>
          </div>
        )}
      </section>

      {erro && <p className={classeErro} role="alert">{traduzirErro(erro)}</p>}

      {virado ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BOTOES.map(b => (
            <button key={b.nota} type="button" disabled={enviando} onClick={() => responder(b.nota)}
                    className={cx('flex cursor-pointer flex-col items-center gap-0.5 rounded-xl border px-3 py-3 transition-colors duration-150 disabled:opacity-60', b.classe)}>
              <b className="text-md">{NOTAS[b.nota]}</b>
              <span className="text-2xs opacity-80">{fmtIntervalo(agendarCartao(atual, b.nota).intervalo_dias)} · {b.tecla}</span>
            </button>
          ))}
        </div>
      ) : (
        <button type="button" className={btn('primario', { tamanho: 'grande', bloco: true })} onClick={() => setVirado(true)}>
          <Icone nome="olho" />Mostrar resposta
        </button>
      )}
    </div>
  );
}

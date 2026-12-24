import { useEffect, useState } from 'react';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import {
  HORIZONTES, CONTEXTOS_META, ESTADOS_META, progressoDaMeta, ritmoDaMeta, fmtValor, unidadeDaFonte, nomeDaArea, rotuloDoPeriodo, fontesDe, FONTES,
  salvarMeta, apagarMeta,
} from '../../lib/metas.js';
import { fmtData, ComMenu } from '../tarefas/pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Peças das telas de Metas: endereço da gaveta (?m=), anel de
 *  progresso, selo de ritmo, cartão da meta e o menu ··· de ações.
 * ------------------------------------------------------------------ */

export const avisar = falha => toast(traduzirErro(falha), 'erro');

/* ---------- Endereço (#/metas/…?m=id) ---------- */

const caminhoAtual = () => location.hash.replace(/^#\/?/, '').split('?')[0] || 'metas/ativas';

export function abrirMeta(id) {
  const caminho = caminhoAtual().startsWith('metas') ? caminhoAtual() : 'metas/ativas';
  location.hash = `#/${caminho}?m=${id}`;
}

export const fecharMeta = () => { location.hash = `#/${caminhoAtual()}`; };

/* ---------- Vida / Trabalho / Tudo ---------- */

const CHAVE_CTX = 'kelmor:metas:contexto';
const lerCtx = () => { try { return localStorage.getItem(CHAVE_CTX) || 'tudo'; } catch { return 'tudo'; } };
let ctxAtual = lerCtx();
const ouvintesCtx = new Set();

/** Vida, Trabalho ou Tudo: a escolha vale para todas as telas de Metas e fica guardada no aparelho. */
export function useContextoMetas() {
  const [ctx, setCtx] = useState(ctxAtual);
  useEffect(() => { ouvintesCtx.add(setCtx); return () => { ouvintesCtx.delete(setCtx); }; }, []);
  const mudar = (novo) => {
    ctxAtual = novo;
    try { localStorage.setItem(CHAVE_CTX, novo); } catch { /* aparelho sem espaço: vale só agora */ }
    ouvintesCtx.forEach(fn => fn(novo));
  };
  return [ctx, mudar];
}

export function EscolhaContexto({ valor, aoMudar, className = '' }) {
  const opcoes = [['vida', CONTEXTOS_META.vida], ['trabalho', CONTEXTOS_META.trabalho], ['tudo', 'Tudo']];
  return (
    <div role="radiogroup" aria-label="Mostrar metas de" className={cx('grid grid-cols-3 gap-0.5 rounded-lg border border-borda bg-superficie-2 p-0.5', className)}>
      {opcoes.map(([v, r]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => aoMudar(v)}
                className={cx('h-7 cursor-pointer rounded-md px-2 text-xs font-semibold transition-colors', valor === v ? 'bg-superficie text-texto shadow-opcao' : 'text-texto-2 hover:text-texto')}>
          {r}
        </button>
      ))}
    </div>
  );
}

/* ---------- Progresso ---------- */

export const COR_RITMO = {
  feita: 'var(--color-verde-600)', adiantada: 'var(--color-marca-600)', no_ritmo: 'var(--color-marca-600)', atras: 'var(--color-amarelo-600)', passou: 'var(--color-texto-3)', sem_prazo: 'var(--color-marca-600)',
};

const TOM_SELO = {
  feita: 'bg-verde-100 text-verde-700',
  adiantada: 'bg-marca-50 text-marca-700',
  no_ritmo: 'bg-marca-50 text-marca-700',
  atras: 'bg-amarelo-100 text-amarelo-700',
  passou: 'bg-superficie-2 text-texto-2',
  sem_prazo: 'bg-superficie-2 text-texto-3',
};

export function SeloRitmo({ ritmo, className = '' }) {
  return <span className={cx('inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-2xs font-bold whitespace-nowrap', TOM_SELO[ritmo.tom], className)}>{ritmo.texto}</span>;
}

/** Anel com o percentual no meio. */
export function AnelProgresso({ pct, cor = 'var(--color-marca-600)', tamanho = 56, traco = 6, children }) {
  const r = (tamanho - traco) / 2;
  const volta = 2 * Math.PI * r;
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: tamanho, height: tamanho }}>
      <svg width={tamanho} height={tamanho} className="-rotate-90" aria-hidden="true">
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" stroke="var(--color-superficie-2)" strokeWidth={traco} />
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" stroke={cor} strokeWidth={traco} strokeLinecap="round"
                strokeDasharray={volta} strokeDashoffset={volta * (1 - Math.min(100, pct) / 100)} className="transition-[stroke-dashoffset] duration-500" />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-center">{children ?? <b className="text-xs tabular-nums">{pct}%</b>}</span>
    </span>
  );
}

/** Barra com a marca de onde estaria num ritmo constante. */
export function BarraMeta({ pct, esperado = null, cor = 'var(--color-marca-600)', alta = false }) {
  return (
    <span className={cx('relative block overflow-visible rounded-full bg-superficie-2', alta ? 'h-2.5' : 'h-1.75')}
          role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% da meta`}>
      <span className="block h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.min(100, pct)}%`, background: cor }} />
      {esperado != null && esperado > 0 && esperado < 100 && (
        <span className="absolute -top-0.75 -bottom-0.75 w-0.5 rounded-full bg-texto/35" style={{ left: `${esperado}%` }} title={`Num ritmo constante: ${esperado}%`} />
      )}
    </span>
  );
}

/** "3 de 12 livros", "R$ 2.500,00 de R$ 10.000,00", "2 resultados-chave". */
export function numerosDaMeta(meta) {
  if (meta.formato === 'okr') {
    const r = meta.resultados ?? [];
    const feitos = r.filter(k => k.atual >= k.alvo).length;
    return `${feitos} de ${r.length} resultados-chave no alvo`;
  }
  const opcoes = { dinheiro: meta.dinheiro, unidade: meta.unidade ?? unidadeDaFonte(meta.fonte) };
  return `${fmtValor(meta.atual, { dinheiro: meta.dinheiro })} de ${fmtValor(meta.alvo, opcoes)}`;
}

/** Linha de detalhes: área · horizonte · prazo. */
export function DetalhesMeta({ meta, className = '' }) {
  const area = nomeDaArea(meta.area);
  const fontes = [...new Set(fontesDe(meta))];
  const item = (chave, icone, texto) => (
    <span key={chave} className="inline-flex min-w-0 items-center gap-1"><Icone nome={icone} className="size-3 shrink-0" /><span className="truncate">{texto}</span></span>
  );
  const itens = [
    area && item('a', 'roda', area),
    meta.contexto === 'trabalho' && item('t', 'maleta', 'Trabalho'),
    meta.periodo && item('h', 'horizonte', rotuloDoPeriodo(meta.horizonte, meta.periodo)),
    meta.prazo && item('p', 'calendario', fmtData(meta.prazo)),
    fontes.length > 0 && item('f', 'link', fontes.map(f => FONTES[f].rotulo).join(', ')),
    meta.dinheiro && item('d', 'porquinho', 'R$'),
  ].filter(Boolean);
  if (!itens.length) return null;
  return <p className={cx('flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-2xs text-texto-3', className)}>{itens}</p>;
}

/* ---------- Cartão ---------- */

export function CartaoMeta({ meta, focada = false, aoFocar }) {
  const pct = progressoDaMeta(meta);
  const ritmo = ritmoDaMeta(meta);
  return (
    <article
      data-meta={meta.id}
      className={cx(
        'group relative flex min-w-0 flex-col gap-3 rounded-2xl border bg-superficie p-4 transition-[border-color,box-shadow] duration-150',
        focada ? 'border-marca-600/60 ring-3 ring-marca-600/15' : 'border-borda hover:border-borda-forte',
        meta.estado === 'pausada' && 'bg-superficie-2/50',
      )}
      onMouseEnter={aoFocar}
    >
      <div className="flex items-start gap-3">
        <AnelProgresso pct={pct} cor={COR_RITMO[ritmo.tom]} tamanho={46} traco={5} />
        <div className="min-w-0 flex-1">
          <h3 className="text-md leading-snug font-bold text-texto">
            <button type="button" onClick={() => abrirMeta(meta.id)} className="cursor-pointer text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
              {meta.titulo}
            </button>
          </h3>
          <p className="mt-0.5 text-xs text-texto-2 tabular-nums">{numerosDaMeta(meta)}</p>
        </div>
        <div className="relative z-1 -mt-1 -mr-1"><MenuMeta meta={meta} /></div>
      </div>
      <BarraMeta pct={pct} esperado={meta.estado === 'ativa' ? ritmo.esperado : null} cor={COR_RITMO[ritmo.tom]} />
      <div className="flex items-center gap-2">
        <DetalhesMeta meta={meta} className="flex-1" />
        {meta.estado === 'ativa' && <SeloRitmo ritmo={ritmo} />}
        {meta.estado !== 'ativa' && (
          <span className={cx('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-bold whitespace-nowrap',
            meta.estado === 'concluida' ? 'bg-verde-100 text-verde-700' : 'bg-superficie-2 text-texto-2')}>
            <Icone nome={{ pausada: 'pausa', concluida: 'trofeu', arquivada: 'arquivo' }[meta.estado]} className="size-3" />
            {ESTADOS_META[meta.estado]}{meta.fechada_em && meta.estado !== 'pausada' ? ` · ${fmtData(String(meta.fechada_em).slice(0, 10))}` : ''}
          </span>
        )}
      </div>
    </article>
  );
}

/* ---------- Ações ---------- */

export async function mudarEstado(meta, novo) {
  try {
    await salvarMeta(meta.id, { estado: novo });
    const texto = { concluida: 'Meta concluída. Boa!', arquivada: 'Meta arquivada.', pausada: 'Meta pausada.', ativa: 'Meta ativa de novo.' }[novo];
    toast(texto);
  } catch (erro) { avisar(erro); }
}

export async function apagarComConfirmacao(meta, depois) {
  const ok = await confirmar({
    titulo: 'Apagar esta meta?',
    mensagem: `"${meta.titulo}" some de vez, com marcos e histórico. Para só tirar da frente, arquive.`,
    botao: 'Apagar de vez',
  });
  if (!ok) return;
  try {
    await apagarMeta(meta.id);
    depois?.();
    toast('Meta apagada.');
  } catch (erro) { avisar(erro); }
}

export function opcoesDoMenu(meta) {
  const aberta = ['ativa', 'pausada'].includes(meta.estado);
  const manual = meta.formato !== 'okr' && !meta.fonte;
  return [
    aberta && manual && ['atualizar', 'Atualizar o número', 'editar', () => abrirModal('atualizar-meta', { metaId: meta.id })],
    aberta && meta.formato !== 'okr' && ['fonte', meta.fonte ? 'Trocar a fonte' : 'Ligar a uma fonte', 'link', () => abrirModal('fonte-meta', { metaId: meta.id })],
    ['ajustar', 'Ajustar a meta', 'ajustes', () => abrirModal('ajustar-meta', { metaId: meta.id })],
    meta.estado === 'ativa' && ['pausar', 'Pausar', 'pausa', () => mudarEstado(meta, 'pausada')],
    meta.estado === 'pausada' && ['retomar', 'Retomar', 'retomar', () => mudarEstado(meta, 'ativa')],
    aberta && ['concluir', 'Concluir', 'check', () => mudarEstado(meta, 'concluida')],
    aberta && ['arquivar', 'Arquivar', 'arquivo', () => mudarEstado(meta, 'arquivada')],
    !aberta && ['reabrir', 'Reabrir', 'repetir', () => mudarEstado(meta, 'ativa')],
    ['apagar', 'Apagar', 'lixeira', () => apagarComConfirmacao(meta)],
  ].filter(Boolean);
}

export function MenuMeta({ meta, alinhar = 'fim' }) {
  return (
    <ComMenu largura={230} alinhar={alinhar} titulo="Mais ações" botao={({ ref, alternar, ...a }) => (
      <button ref={ref} type="button" onClick={alternar} {...a} aria-label={`Ações da meta ${meta.titulo}`}
              className="grid size-8 cursor-pointer place-items-center rounded-lg text-texto-3 hover:bg-superficie-2 hover:text-texto">
        <Icone nome="reticencias" className="size-4.5" />
      </button>
    )}>
      {fechar => (
        <ul className="flex flex-col">
          {opcoesDoMenu(meta).map(([chave, rotulo, icone, acao]) => (
            <li key={chave}>
              <button type="button" onClick={() => { fechar(); acao(); }}
                      className={cx('flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.75 text-left text-sm hover:bg-superficie-2',
                        chave === 'apagar' ? 'text-vermelho-600' : 'text-texto')}>
                <Icone nome={icone} className="size-4 shrink-0" />{rotulo}
              </button>
            </li>
          ))}
        </ul>
      )}
    </ComMenu>
  );
}

/** Rótulo do horizonte para listas e selects. */
export const rotuloHorizonte = h => HORIZONTES[h];

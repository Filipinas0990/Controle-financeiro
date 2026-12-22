import { useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import {
  FORMATOS, FILTROS_VAZIOS, EXIBICAO_PADRAO, visoesDaConta, filtrarTarefas, aplicarExibicao, filtrosAtivos, ativa, apagarVisao, salvarVisao,
  acharLista, acharProjeto,
} from '../../lib/tarefas.js';

/* ------------------------------------------------------------------ *
 *  Visões: as salvas (filtros + exibição com nome) e as do sistema
 *  (Arquivadas e Lixeira).
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const ICONE_FORMATO = { lista: 'lista', quadro: 'quadro', linha: 'linha-tempo', calendario: 'calendario' };

/** Filtro fixo de onde a visão foi salva ("lista:<id>", "projeto:<id>"). */
export function baseDeChave(chave) {
  const [tipo, id] = String(chave ?? '').split(':');
  if (tipo === 'lista' && id) return t => t.lista_id === id;
  if (tipo === 'projeto' && id) return t => t.projeto_id === id;
  return null;
}

function origemDaChave(chave) {
  const [tipo, id] = String(chave ?? '').split(':');
  if (tipo === 'lista') return acharLista(id)?.nome;
  if (tipo === 'projeto') return acharProjeto(id)?.nome;
  return 'Minhas tarefas';
}

export function Visoes() {
  const estado = useEstado();
  const visoes = visoesDaConta();
  const arquivadas = estado.tarefas.filter(t => t.arquivada_em && !t.excluida_em).length;
  const lixeira = estado.tarefas.filter(t => t.excluida_em).length;

  const [renomeando, setRenomeando] = useState(null);
  function renomear(v, texto) {
    setRenomeando(null);
    const nome = texto.replace(/\s+/g, ' ').trim();
    if (nome && nome !== v.nome) salvarVisao(v.id, { nome: nome.slice(0, 60) }).catch(avisar);
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] sm:text-[30px]">Visões</h1>
          <p className="mt-1 text-sm text-texto-2">Filtros e exibições com nome. Para criar, monte a tela em qualquer lista e toque em “Salvar visão”.</p>
        </div>
        <a href="#/tarefas/minhas" className={cx(btn('secundario'), 'rounded-xl')}><Icone nome="filtro" />Montar uma visão</a>
      </header>

      {visoes.length > 0 ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-2.5">
          {visoes.map((v) => {
            const base = baseDeChave(v.config?.base);
            const filtros = { ...FILTROS_VAZIOS, ...v.config?.filtros };
            const exib = { ...EXIBICAO_PADRAO, ...v.config?.exibicao };
            const n = aplicarExibicao(filtrarTarefas(estado.tarefas.filter(t => ativa(t) && (!base || base(t))), filtros), exib).length;
            const nf = filtrosAtivos(filtros);
            return (
              <li key={v.id} className="group relative flex flex-col gap-2 rounded-2xl border border-borda bg-superficie p-4 shadow-card transition-shadow hover:shadow-hover">
                {renomeando === v.id ? (
                  <input autoFocus defaultValue={v.nome} maxLength={60} aria-label="Nome da visão"
                         className="h-9 rounded-lg border border-marca-600 px-2.5 text-md font-bold focus:outline-none sem-hover:text-[16px]"
                         onBlur={e => renomear(v, e.target.value)}
                         onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenomeando(null); }} />
                ) : (
                <a href={`#/tarefas/visoes/${v.id}`} className="flex items-start gap-3 no-underline after:absolute after:inset-0">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-50 text-marca-700"><Icone nome={ICONE_FORMATO[exib.formato] ?? 'lista'} className="size-4.5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-md font-bold text-texto">{v.nome}</span>
                    <span className="block truncate text-xs text-texto-3">{origemDaChave(v.config?.base) ?? 'Lista removida'} · {FORMATOS[exib.formato]} · {nf ? `${nf} ${nf === 1 ? 'filtro' : 'filtros'}` : 'sem filtro'}</span>
                  </span>
                  <span className="text-lg font-bold text-texto">{n}</span>
                </a>
                )}
                <div className="relative z-10 flex justify-end gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 max-sm:opacity-100">
                  <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => setRenomeando(v.id)} aria-label={`Renomear ${v.nome}`}><Icone nome="editar" /></button>
                  <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} aria-label={`Apagar ${v.nome}`}
                          onClick={async () => { if (await confirmar({ titulo: `Apagar a visão "${v.nome}"?`, mensagem: 'As tarefas não mudam: só some o atalho.', botao: 'Apagar' })) apagarVisao(v.id).catch(avisar); }}>
                    <Icone nome="lixeira" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-borda-forte bg-superficie px-5 py-8 text-center text-sm text-texto-2">
          Nenhuma visão salva ainda. Exemplo: em Minhas tarefas, filtre “Prioridade: Urgente” e “Prazo: Esta semana”, escolha o quadro e salve como “Semana quente”.
        </div>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-2xs font-bold uppercase tracking-wider text-texto-3">Do sistema</h2>
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {[['arquivadas', 'Arquivadas', 'arquivo', arquivadas, 'Fora das listas, mas guardadas.'], ['lixeira', 'Lixeira', 'lixeira', lixeira, 'Somem de vez em 30 dias.']].map(([chave, nome, icone, n, dica]) => (
            <li key={chave}>
              <a href={`#/tarefas/${chave}`} className="flex items-center gap-3 rounded-2xl border border-borda bg-superficie p-4 no-underline shadow-card hover:shadow-hover">
                <span className="grid size-9 place-items-center rounded-lg bg-superficie-2 text-texto-2"><Icone nome={icone} className="size-4.5" /></span>
                <span className="min-w-0 flex-1"><span className="block text-md font-bold text-texto">{nome}</span><span className="block text-xs text-texto-3">{dica}</span></span>
                <span className="text-lg font-bold text-texto">{n}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

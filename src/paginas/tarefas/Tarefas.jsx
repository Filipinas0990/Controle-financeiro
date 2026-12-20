import { useEffect, useRef, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { quadrosDaConta, garantirQuadroInicial, criarQuadro, renomearQuadro, apagarQuadro, colunasDe, cartoesDe } from '../../lib/tarefas.js';
import { confirmar } from '../../lib/modais.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Quadro } from './Quadro.jsx';

/* ------------------------------------------------------------------ *
 *  Tarefas: seletor de quadros no topo (abas roláveis no desktop;
 *  seletor no celular), botão "+ Novo quadro" e o quadro aberto em
 *  destaque (estilo Trello). Entrar sem nenhum quadro cria
 *  "Minhas tarefas". O último quadro aberto fica salvo no navegador.
 * ------------------------------------------------------------------ */

const CHAVE = 'cf_quadro_aberto';
const lerAberto = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
const guardarAberto = (id) => { try { localStorage.setItem(CHAVE, id); } catch { /* sem armazenamento */ } };
const avisar = falha => toast(traduzirErro(falha), 'erro');

export function Tarefas() {
  const estado = useEstado();
  const quadros = quadrosDaConta();
  const [escolhido, setEscolhido] = useState(lerAberto);
  const [nomeNovo, setNomeNovo] = useState(null);
  const [criando, setCriando] = useState(false);
  const conferiu = useRef(false);

  useEffect(() => {
    if (!estado.carregado || conferiu.current) return;
    conferiu.current = true;
    if (estado.quadros.length) return;
    setCriando(true);
    garantirQuadroInicial().catch(avisar).finally(() => setCriando(false));
  }, [estado.carregado, estado.quadros.length]);

  const aberto = quadros.find(q => q.id === escolhido) ?? quadros[0] ?? null;
  const abrir = (id) => { setEscolhido(id); guardarAberto(id); };

  async function criar(e) {
    e.preventDefault();
    const nome = (nomeNovo ?? '').replace(/\s+/g, ' ').trim();
    setNomeNovo(null);
    if (!nome) return;
    try { abrir(await criarQuadro(nome.slice(0, 60))); } catch (falha) { avisar(falha); }
  }

  function renomear(novoNome) {
    if (aberto && novoNome && novoNome !== aberto.nome) {
      renomearQuadro(aberto.id, novoNome).catch(avisar);
    }
  }

  async function apagar() {
    if (!aberto) return;
    const total = colunasDe(aberto.id).reduce((n, c) => n + cartoesDe(c.id).length, 0);
    const ok = await confirmar({
      titulo: `Apagar o quadro "${aberto.nome}"?`,
      mensagem: total
        ? `As listas e os ${total === 1 ? '1 cartão' : `${total} cartões`} dele também serão apagados.`
        : 'As listas dele também serão apagadas.',
    });
    if (ok) apagarQuadro(aberto.id).catch(avisar);
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3.5 sm:gap-4">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <h1 className="shrink-0 text-titulo font-extrabold leading-tight tracking-tighter">Tarefas</h1>

        {/* Abas dos quadros (tablet/desktop, com rolagem horizontal suave se houver muitos) */}
        <nav
          className="sem-barra-rolagem flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 max-sm:hidden"
          aria-label="Quadros"
        >
          {quadros.map(q => {
            const ativo = q.id === aberto?.id;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => abrir(q.id)}
                aria-current={ativo ? 'page' : undefined}
                className={cx(
                  'h-9 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap cursor-pointer transition-[background-color,color,box-shadow] duration-150',
                  ativo
                    ? 'bg-marca-600 text-white shadow-[0_2px_8px_rgb(0_71_186/0.28)]'
                    : 'border border-borda bg-superficie text-texto-2 hover:border-borda-forte hover:text-texto',
                )}
              >
                {q.nome}
              </button>
            );
          })}
        </nav>

        {nomeNovo == null ? (
          <button
            type="button"
            className={cx(btn('marca'), 'shrink-0 rounded-xl shadow-[0_2px_8px_rgb(0_71_186/0.22)] max-sm:ml-auto max-sm:h-9.5 max-sm:px-3.5 max-sm:text-sm')}
            onClick={() => setNomeNovo('')}
          >
            <Icone nome="mais" />Novo quadro
          </button>
        ) : (
          <form onSubmit={criar} className="flex min-w-0 shrink-0 items-center gap-1.5 max-sm:order-2 max-sm:w-full">
            <input
              className="h-10 min-w-0 w-44 rounded-xl border border-marca-600 bg-superficie px-3 text-md font-medium shadow-xs focus:outline-none focus:ring-3 focus:ring-marca-600/18 max-sm:flex-1 sm:w-52 sem-hover:text-[16px]"
              placeholder="Nome do quadro"
              value={nomeNovo}
              maxLength={60}
              autoFocus
              onChange={e => setNomeNovo(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') setNomeNovo(null); }}
            />
            <button type="submit" className={cx(btn('marca'), 'shrink-0 rounded-xl max-sm:px-3.5')}>Criar</button>
            <button
              type="button"
              className={iconeBtn('padrao', { tamanho: 'sm' })}
              onClick={() => setNomeNovo(null)}
              aria-label="Cancelar"
            >
              <Icone nome="fechar" />
            </button>
          </form>
        )}

        {/* Seletor (celular) */}
        {quadros.length > 0 && (
          <div className="relative order-last w-full sm:hidden">
            <select
              className="h-10.5 w-full appearance-none rounded-xl border border-borda-forte bg-superficie pl-3.5 pr-9 text-[16px] font-bold text-texto shadow-xs focus:border-marca-600 focus:outline-none focus:ring-3 focus:ring-marca-600/18"
              value={aberto?.id ?? ''}
              onChange={e => abrir(e.target.value)}
              aria-label="Quadro"
            >
              {quadros.map(q => <option key={q.id} value={q.id}>{q.nome}</option>)}
            </select>
            <Icone
              nome="chev-baixo"
              className="pointer-events-none absolute top-1/2 right-3 size-4.5 -translate-y-1/2 text-texto-2"
            />
          </div>
        )}
      </header>

      {aberto ? (
        <Quadro quadro={aberto} onRenomear={renomear} onApagar={apagar} />
      ) : criando || !estado.carregado ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-3xl border border-borda bg-superficie p-6 text-center shadow-card sm:p-12">
          <span className="inline-grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-600 animate-pulsar">
            <Icone nome="tarefas" className="size-6" />
          </span>
          <p className="text-md font-semibold text-texto-2">Preparando seu quadro…</p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3.5 rounded-3xl border border-dashed border-borda-forte bg-superficie p-6 text-center sm:p-12">
          <span className="inline-grid size-14 place-items-center rounded-2xl bg-marca-50 text-marca-600">
            <Icone nome="tarefas" className="size-7" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-texto">Nenhum quadro criado</h2>
            <p className="mt-1 max-w-sm text-sm text-texto-2">
              Crie um quadro para organizar suas tarefas em listas e arrastar cartões entre elas.
            </p>
          </div>
          <button type="button" className={cx(btn('marca'), 'mt-1 rounded-xl')} onClick={() => setNomeNovo('')}>
            <Icone nome="mais" />Criar primeiro quadro
          </button>
        </div>
      )}
    </section>
  );
}

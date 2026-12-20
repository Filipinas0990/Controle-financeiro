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
 *  Tarefas: os quadros da conta (abas no topo; seletor no celular) e o
 *  quadro aberto. Entrar sem nenhum quadro cria "Minhas tarefas" (só na
 *  chegada: apagar o último quadro deixa a tela vazia, com o botão de
 *  criar). O último quadro aberto fica lembrado neste navegador.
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
  const [renomeando, setRenomeando] = useState(null);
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

  function salvarNome(e) {
    e?.preventDefault();
    const nome = (renomeando ?? '').replace(/\s+/g, ' ').trim();
    setRenomeando(null);
    if (nome && aberto && nome !== aberto.nome) renomearQuadro(aberto.id, nome.slice(0, 60)).catch(avisar);
  }

  async function apagar() {
    if (!aberto) return;
    const total = colunasDe(aberto.id).reduce((n, c) => n + cartoesDe(c.id).length, 0);
    const ok = await confirmar({
      titulo: `Apagar o quadro "${aberto.nome}"?`,
      mensagem: total ? `As colunas e os ${total === 1 ? '1 cartão' : `${total} cartões`} dele também serão apagados.` : 'As colunas dele também serão apagadas.',
    });
    if (ok) apagarQuadro(aberto.id).catch(avisar);
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="text-titulo font-extrabold leading-tight tracking-tighter">Tarefas</h1>
        {/* Abas dos quadros (desktop) */}
        <nav className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 max-sm:hidden" aria-label="Quadros">
          {quadros.map(q => (
            <button key={q.id} type="button" onClick={() => abrir(q.id)} aria-current={q.id === aberto?.id ? 'page' : undefined}
                    className={cx('h-9 rounded-full px-4 text-sm font-semibold cursor-pointer transition-colors',
                      q.id === aberto?.id ? 'bg-marca-600 text-white' : 'bg-superficie text-texto-2 shadow-card hover:text-texto')}>
              {q.nome}
            </button>
          ))}
        </nav>
        {/* Seletor (celular) */}
        {quadros.length > 0 && (
          <select className="order-last h-10 w-full rounded-lg border border-borda-forte bg-superficie px-3 text-[16px] font-semibold sm:hidden"
                  value={aberto?.id ?? ''} onChange={e => abrir(e.target.value)} aria-label="Quadro">
            {quadros.map(q => <option key={q.id} value={q.id}>{q.nome}</option>)}
          </select>
        )}
        {nomeNovo == null ? (
          <button type="button" className={cx(btn('marca'), 'max-sm:ml-auto')} onClick={() => setNomeNovo('')}><Icone nome="mais" />Novo quadro</button>
        ) : (
          <form onSubmit={criar} className="flex items-center gap-2 max-sm:ml-auto">
            <input className="h-10 w-48 rounded-lg border border-marca-600 bg-superficie px-3 text-md focus:outline-none sem-hover:text-[16px]"
                   placeholder="Nome do quadro" value={nomeNovo} maxLength={60} autoFocus
                   onChange={e => setNomeNovo(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setNomeNovo(null); }} />
            <button type="submit" className={btn('marca')}>Criar</button>
          </form>
        )}
      </header>

      {aberto && (
        <div className="flex items-center gap-2 text-sm text-texto-2">
          {renomeando == null ? (
            <>
              <strong className="text-md text-texto">{aberto.nome}</strong>
              <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => setRenomeando(aberto.nome)} title="Renomear quadro" aria-label="Renomear quadro"><Icone nome="editar" /></button>
              <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={apagar} title="Apagar quadro" aria-label="Apagar quadro"><Icone nome="lixeira" /></button>
              <span className="ml-auto text-xs text-texto-3 max-sm:hidden">Arraste os cartões entre as colunas · no celular, segure para arrastar</span>
            </>
          ) : (
            <form onSubmit={salvarNome} className="flex items-center gap-2">
              <input className="h-9 w-56 rounded-lg border border-marca-600 bg-superficie px-3 text-md font-semibold focus:outline-none sem-hover:text-[16px]"
                     value={renomeando} maxLength={60} autoFocus onChange={e => setRenomeando(e.target.value)} onBlur={salvarNome}
                     onKeyDown={e => { if (e.key === 'Escape') setRenomeando(null); }} />
            </form>
          )}
        </div>
      )}

      {aberto ? <Quadro quadroId={aberto.id} />
        : criando || !estado.carregado ? <p className="py-16 text-center text-md text-texto-2">Criando seu primeiro quadro…</p>
        : (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-md text-texto-2">Nenhum quadro por aqui.</p>
            <button type="button" className={btn('marca')} onClick={() => setNomeNovo('')}><Icone nome="mais" />Criar quadro</button>
          </div>
        )}
    </section>
  );
}

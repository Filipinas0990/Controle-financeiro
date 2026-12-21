import { useEffect, useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { estudos, listarCartoes, apagarBaralho, apagarCartao, materiaPorId, fmtIntervalo } from '../../lib/estudos.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { hojeIso, diasEntre } from '../../lib/datas.js';
import { btn, busca, card, cx, erro as classeErro, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { PontoMateria } from './pecas.jsx';

/* Um baralho aberto (#/estudos/cartoes/<id>): os cartões, criar, importar, editar. */

export function Baralho({ id }) {
  const { baralhos, materias } = useLoja(estudos);
  const baralho = baralhos.find(b => b.id === id);
  const [cartoes, setCartoes] = useState(null);
  const [erro, setErro] = useState(null);
  const [filtro, setFiltro] = useState('');

  useEffect(() => {
    if (!baralho) return undefined;
    let vivo = true;
    listarCartoes(id).then(l => vivo && setCartoes(l), e => vivo && setErro(e));
    return () => { vivo = false; };
  }, [id, !!baralho]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!baralho) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-texto-2">Esse baralho não existe mais.</p>
        <a className={btn('secundario')} href="#/estudos/cartoes">Ver baralhos</a>
      </div>
    );
  }

  const materia = materiaPorId(materias, baralho.materia_id);
  const hoje = hojeIso();
  const adicionar = novos => setCartoes(l => [...(l ?? []), ...novos]);
  const trocar = c => setCartoes(l => l.map(x => (x.id === c.id ? c : x)));
  const termo = filtro.trim().toLowerCase();
  const visiveis = (cartoes ?? []).filter(c => !termo || c.frente.toLowerCase().includes(termo) || c.verso.toLowerCase().includes(termo));

  async function apagar() {
    const ok = await confirmar({
      titulo: `Apagar o baralho "${baralho.nome}"?`,
      mensagem: baralho.total ? `Os ${baralho.total} cartões vão junto. O placar de revisões dos dias continua.` : 'Ele está vazio.',
      botao: 'Apagar baralho',
    });
    if (!ok) return;
    try {
      await apagarBaralho(id);
      location.hash = '#/estudos/cartoes';
      toast('Baralho apagado.');
    } catch (falha) { toast(traduzirErro(falha), 'erro'); }
  }

  async function apagarUm(c) {
    const ok = await confirmar({ titulo: 'Apagar este cartão?', mensagem: c.frente.slice(0, 120), botao: 'Apagar' });
    if (!ok) return;
    try {
      await apagarCartao(c, hoje);
      setCartoes(l => l.filter(x => x.id !== c.id));
    } catch (falha) { toast(traduzirErro(falha), 'erro'); }
  }

  return <>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <a href="#/estudos/cartoes" className="inline-flex items-center gap-1 text-xs font-semibold text-texto-2 no-underline hover:text-texto">
          <Icone nome="chev-esq" className="size-3.5" />Baralhos
        </a>
        <h2 className="mt-1 truncate text-xl font-bold">{baralho.nome}</h2>
        <p className="flex items-center gap-1.5 text-sm text-texto-2">
          {materia ? <><PontoMateria materia={materia} />{materia.nome} · </> : null}
          {baralho.total} {baralho.total === 1 ? 'cartão' : 'cartões'} · {baralho.para_hoje} para hoje
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {baralho.para_hoje > 0 && <a className={btn('primario')} href={`#/estudos/revisar/${id}`}><Icone nome="livro" />Revisar ({baralho.para_hoje})</a>}
        <button type="button" className={btn('secundario')} onClick={() => abrirModal('cartao', { baralhoId: id, aoSalvar: c => adicionar([c]) })}>
          <Icone nome="mais" />Cartão
        </button>
        <button type="button" className={btn('secundario')} onClick={() => abrirModal('importar-cartoes', { baralhoId: id, aoImportar: adicionar })}>
          <Icone nome="upload" />Importar
        </button>
        <button type="button" className={iconeBtn()} aria-label="Editar baralho" title="Editar" onClick={() => abrirModal('baralho', { baralho })}><Icone nome="editar" /></button>
        <button type="button" className={iconeBtn('perigo')} aria-label="Apagar baralho" title="Apagar" onClick={apagar}><Icone nome="lixeira" /></button>
      </div>
    </div>

    {erro && <p className={classeErro} role="alert">{traduzirErro(erro)}</p>}
    {!cartoes && !erro && <p className="py-6 text-md text-texto-2">Carregando cartões…</p>}
    {cartoes && !cartoes.length && (
      <section className={cx(card(), 'items-start')}>
        <p className="text-sm text-texto-2">Baralho vazio. Crie um cartão por vez ou cole vários de uma planilha (uma linha por cartão).</p>
      </section>
    )}
    {cartoes && cartoes.length > 0 && (
      <section className={card('lista')}>
        <div className="flex items-center justify-between gap-3 border-b border-borda px-5 py-3">
          <span className="text-sm font-bold">{visiveis.length === cartoes.length ? `${cartoes.length} cartões` : `${visiveis.length} de ${cartoes.length}`}</span>
          {cartoes.length > 8 && (
            <span className="relative">
              <Icone nome="busca" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-3" />
              <input className={busca} type="search" placeholder="Procurar" value={filtro} onChange={e => setFiltro(e.target.value)} aria-label="Procurar cartão" />
            </span>
          )}
        </div>
        <ul className="flex flex-col divide-y divide-borda">
          {visiveis.map(c => {
            const falta = diasEntre(hoje, c.vence_em);
            return (
              <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem_auto]">
                <p className="text-sm font-semibold whitespace-pre-line break-words">{c.frente}</p>
                <p className="col-span-2 row-start-2 text-sm whitespace-pre-line break-words text-texto-2 sm:col-span-1 sm:row-start-auto">{c.verso}</p>
                <span className="hidden text-xs text-texto-3 sm:block">
                  {!c.revisado_em ? 'Novo' : falta <= 0 ? 'Vence hoje' : `Volta em ${fmtIntervalo(falta)}`}
                </span>
                <span className="col-start-2 row-start-1 flex gap-0.5 sm:col-start-auto sm:row-start-auto">
                  <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} aria-label="Editar cartão" title="Editar"
                          onClick={() => abrirModal('cartao', { baralhoId: id, cartao: c, aoSalvar: trocar })}><Icone nome="editar" /></button>
                  <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} aria-label="Apagar cartão" title="Apagar" onClick={() => apagarUm(c)}><Icone nome="lixeira" /></button>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    )}
  </>;
}

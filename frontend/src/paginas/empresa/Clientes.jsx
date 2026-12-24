import { useState } from 'react';
import { useConsulta } from '../../hooks/useConsulta.js';
import { listarClientes } from '../../lib/empresa.js';
import { fmt, plural, semAcento } from '../../lib/formato.js';
import { btn, busca as classeBusca, card, cx, tabela, tabelaWrap } from '../../estilos/classes.js';
import { CabecalhoPagina } from '../../componentes/CabecalhoPagina.jsx';
import { EstadoVazio } from '../../componentes/EstadoVazio.jsx';
import { Icone } from '../../componentes/Icone.jsx';
import { Seletor } from '../../componentes/Seletor.jsx';
import { TopoCard } from '../../componentes/TopoCard.jsx';
import { abrirCliente } from './formularios.js';
import { Falha } from './pecas.jsx';

/* Clientes (#/clientes): cadastro e quanto cada um comprou. Os que vêm do PDV entram sozinhos. */

const NA_TELA = 200;
const ORDEM = {
  total:  ['Quem compra mais', (a, b) => b.total - a.total],
  ultima: ['Compra mais recente', (a, b) => (b.ultima ?? '').localeCompare(a.ultima ?? '')],
  nome:   ['Nome', (a, b) => a.nome.localeCompare(b.nome, 'pt-BR')],
};
const simples = t => semAcento(t ?? '').toLowerCase();

export function Clientes() {
  const { dados: clientes, erro } = useConsulta('clientes', listarClientes);
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState('total');
  const termo = simples(busca.trim());
  const achados = (clientes ?? []).filter(c => !termo || [c.nome, c.documento, c.telefone, c.email, c.cidade].some(v => simples(v).includes(termo))).sort(ORDEM[ordem][1]);

  return (
    <>
      <CabecalhoPagina eyebrow="Empresa" titulo="Clientes." sub="Quem compra, quanto e quando foi a última vez."
                       acoes={<button type="button" className={btn('primario')} onClick={() => abrirCliente()}><Icone nome="mais" />Novo cliente</button>} />
      <Falha texto={erro} />
      {!clientes ? (!erro && <p className="py-6 text-md text-texto-2">Carregando…</p>) : !clientes.length ? (
        <section className={card()}><EstadoVazio titulo="Nenhum cliente ainda" botao="Novo cliente" aoClicar={() => abrirCliente()} texto="Cadastre aqui, ou deixe que venham junto com as vendas do PDV e da planilha." /></section>
      ) : (
        <section className={card()}>
          <TopoCard titulo={plural(achados.length, 'cliente', 'clientes')} sub={achados.length > NA_TELA ? `Mostrando ${NA_TELA}: use a busca para achar os outros` : undefined}>
            <div className="flex flex-wrap justify-end gap-2">
              <label className="relative"><Icone nome="busca" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-3" /><input className={classeBusca} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar cliente" /></label>
              <Seletor value={ordem} onChange={e => setOrdem(e.target.value)} aria-label="Ordem">{Object.entries(ORDEM).map(([id, [r]]) => <option key={id} value={id}>{r}</option>)}</Seletor>
            </div>
          </TopoCard>
          <div className={tabelaWrap}>
            <table className={cx(tabela, 'min-w-150')}>
              <thead><tr><th>Cliente</th><th>Contato</th><th>Compras</th><th>Total</th><th>Última</th><th><span className="sr-only">Editar</span></th></tr></thead>
              <tbody>
                {achados.slice(0, NA_TELA).map(c => (
                  <tr key={c.id}>
                    <td><b>{c.nome}</b>{(c.cidade || c.documento) && <small className="block">{[c.cidade, c.documento].filter(Boolean).join(' · ')}</small>}</td>
                    <td>{c.telefone || c.email || '—'}</td>
                    <td>{c.compras}</td><td className="font-bold">{fmt(c.total)}</td>
                    <td>{c.ultima ? c.ultima.slice(0, 10).split('-').reverse().join('/') : '—'}</td>
                    <td><button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => abrirCliente(c)} aria-label={`Editar ${c.nome}`}><Icone nome="editar" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

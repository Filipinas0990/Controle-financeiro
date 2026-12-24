import { useState } from 'react';
import { categoriasDe, infoCategoria } from '../lib/categorias.js';
import { fmt, lerValor } from '../lib/formato.js';
import { dataCurta, hojeIso } from '../lib/datas.js';
import { campoInput, cx, iconeBtn } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';
import { Seletor } from './Seletor.jsx';

/* ------------------------------------------------------------------ *
 *  Linha de um lançamento para conferir antes de gravar
 *
 *  Usada na importação de extrato e nos cartões do assistente. Cada
 *  controle só aparece se quem usa passar o "ao…" dele:
 *    aoMarcar        caixinha de marcar (com comCaixa)
 *    aoTrocarTipo    entrada ⇄ saída
 *    aoCategoria     seletor de categoria
 *    aoTrocarStatus  pago ⇄ pendente
 *    aoEditar        lápis: descrição, valor e data
 *  travado: só leitura (cartão já lançado ou descartado).
 * ------------------------------------------------------------------ */

const pilula = 'inline-flex h-8.5 items-center gap-1 rounded-lg border border-borda px-2.5 font-semibold transition-colors [&_svg]:size-3.5';

export function ItemLancamento({
  item, contexto, comCaixa = true, travado = false,
  aoMarcar, aoTrocarTipo, aoCategoria, aoTrocarStatus, aoEditar,
}) {
  const [editando, setEditando] = useState(false);
  const entrada = item.tipo === 'entrada';
  const futuro = item.data > hojeIso();
  const pendente = futuro || item.status === 'pendente';
  const apagado = !travado && comCaixa && !item.marcado;

  if (editando) {
    return (
      <li className="border-b border-borda py-3 last:border-b-0">
        <EdicaoItem item={item} aoSalvar={campos => { aoEditar(campos); setEditando(false); }} aoCancelar={() => setEditando(false)} />
      </li>
    );
  }

  return (
    <li className={cx('flex items-start gap-3 border-b border-borda py-3 last:border-b-0 transition-opacity', apagado && 'opacity-55')}>
      {comCaixa && !travado && (
        <input
          type="checkbox" className="mt-1 size-4.5 shrink-0 cursor-pointer accent-marca-600"
          checked={!!item.marcado} onChange={e => aoMarcar(e.target.checked)} aria-label={`Lançar ${item.descricao}`}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-md font-semibold" title={item.descricao}>{item.descricao}</span>
          <span className="flex shrink-0 items-center gap-1">
            <strong className={cx('whitespace-nowrap text-md tabular-nums', entrada ? 'text-verde-700' : 'text-vermelho-600')}>
              {entrada ? '+' : '−'} {fmt(item.valor)}
            </strong>
            {aoEditar && !travado && (
              <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => setEditando(true)}
                      title="Editar descrição, valor e data" aria-label={`Editar ${item.descricao}`}>
                <Icone nome="editar" />
              </button>
            )}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-texto-2">
          <span className="w-12 tabular-nums">{dataCurta(item.data)}</span>

          {travado || !aoTrocarTipo ? (
            <span className={cx('inline-flex items-center gap-1 font-semibold [&_svg]:size-3.5', entrada ? 'text-verde-700' : 'text-vermelho-600')}>
              <Icone nome={entrada ? 'seta-entrada' : 'seta-saida'} />{entrada ? 'Entrada' : 'Saída'}
            </span>
          ) : (
            <button
              type="button" onClick={aoTrocarTipo}
              title={entrada ? 'Trocar para saída' : 'Trocar para entrada'}
              className={cx(pilula, 'cursor-pointer hover:bg-superficie-2', entrada ? 'text-verde-700' : 'text-vermelho-600')}
            >
              <Icone nome={entrada ? 'seta-entrada' : 'seta-saida'} />{entrada ? 'Entrada' : 'Saída'}
            </button>
          )}

          {travado || !aoCategoria ? (
            <span>· {infoCategoria(item.categoria, contexto, item.tipo).rotulo}</span>
          ) : (
            <Seletor tamanho="sm" value={item.categoria || ''} onChange={e => aoCategoria(e.target.value)} aria-label={`Categoria de ${item.descricao}`}>
              <option value="">Sem categoria</option>
              {categoriasDe(contexto, item.tipo).map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
            </Seletor>
          )}

          {aoTrocarStatus && (travado ? (
            pendente && <span className="rounded-full bg-amarelo-100 px-2 py-0.5 text-2xs font-bold text-amarelo-700">Pendente</span>
          ) : (
            <button
              type="button" onClick={aoTrocarStatus} disabled={futuro}
              title={futuro ? 'Data futura entra como pendente' : pendente ? 'Marcar como pago' : 'Marcar como pendente (ainda não pago)'}
              className={cx(pilula, 'cursor-pointer disabled:cursor-default',
                pendente ? 'border-amarelo-600/30 bg-amarelo-100 text-amarelo-700' : 'text-texto-2 hover:bg-superficie-2')}
            >
              <Icone nome={pendente ? 'relogio' : 'check'} />
              {pendente ? 'Pendente' : (entrada ? 'Recebido' : 'Pago')}
            </button>
          ))}

          {item.duplicado && !travado && (
            <span className="rounded-full bg-amarelo-100 px-2 py-0.5 text-2xs font-bold text-amarelo-700">Já lançado?</span>
          )}
        </div>
      </div>
    </li>
  );
}

/** Descrição, valor e data de um item, editados na própria linha. */
function EdicaoItem({ item, aoSalvar, aoCancelar }) {
  const [descricao, setDescricao] = useState(item.descricao);
  const [valor, setValor] = useState(String(item.valor).replace('.', ','));
  const [data, setData] = useState(item.data);
  const [erro, setErro] = useState('');

  function salvar() {
    const n = lerValor(valor);
    if (!descricao.trim()) return setErro('Escreva uma descrição.');
    if (!(n > 0)) return setErro('Valor inválido.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErro('Data inválida.');
    aoSalvar({ descricao: descricao.trim().slice(0, 200), valor: n, data });
  }

  const aoTeclar = e => {
    if (e.key === 'Enter') { e.preventDefault(); salvar(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); aoCancelar(); }
  };

  return (
    <div className="flex flex-col gap-2" onKeyDown={aoTeclar}>
      <input className={campoInput()} value={descricao} onChange={e => setDescricao(e.target.value)} maxLength={200}
             aria-label="Descrição" autoFocus />
      <div className="grid grid-cols-2 gap-2">
        <input className={cx(campoInput(), 'tabular-nums')} value={valor} onChange={e => setValor(e.target.value)}
               inputMode="decimal" aria-label="Valor em reais" />
        <input className={campoInput()} type="date" value={data} onChange={e => setData(e.target.value)} aria-label="Data" />
      </div>
      <div className="flex items-center justify-end gap-2">
        {erro && <span className="mr-auto text-xs text-vermelho-600" role="alert">{erro}</span>}
        <button type="button" className="h-8 rounded-lg px-3 text-xs font-semibold text-texto-2 cursor-pointer hover:bg-superficie-2" onClick={aoCancelar}>Cancelar</button>
        <button type="button" className="h-8 rounded-lg bg-marca-600 px-3 text-xs font-bold text-sobre-marca cursor-pointer hover:bg-marca-800" onClick={salvar}>OK</button>
      </div>
    </div>
  );
}

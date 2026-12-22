import { useState } from 'react';
import { lancarProposta, descartarProposta } from '../../lib/assistente.js';
import { sugerirCategoria, categoriaValida } from '../../lib/categorias.js';
import { jaLancado } from '../../lib/extrato.js';
import { fmt, plural } from '../../lib/formato.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx, linkSeta } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { ItemLancamento } from '../../componentes/ItemLancamento.jsx';
import { ehAcao, resumoDosItens } from '../../../../backend/src/compartilhado/acoes.js';
import { ItemAcao } from './ItemAcao.jsx';

/* ------------------------------------------------------------------ *
 *  Cartão com o que a IA propôs: lançamentos e, se houver, tarefas,
 *  compromissos, treinos, estudos e números de metas (itens com acao)
 *
 *  Aberto: dá para editar cada lançamento, marcar e desmarcar (quando há
 *  vários) e lançar ou descartar. As edições ficam só aqui até tocar em
 *  "Lançar" (ou "Confirmar", quando há ações). Fechado (lançado,
 *  descartado, corrigido): só leitura.
 * ------------------------------------------------------------------ */

function textoGravado(p) {
  const gravados = p.itens.filter(i => i.marcado !== false);
  if (gravados.some(ehAcao)) return `Salvo · ${resumoDosItens(gravados)}`;
  return p.lancados > 1 ? `Lançado · ${p.lancados} lançamentos` : 'Lançado';
}

const RODAPE_FECHADO = {
  lancada:     { icone: 'check',    classe: 'text-verde-700', texto: textoGravado },
  descartada:  { icone: 'fechar',   classe: 'text-texto-3',   texto: () => 'Descartado' },
  substituida: { icone: 'editar',   classe: 'text-texto-3',   texto: () => 'Corrigido na mensagem abaixo' },
};

export function CartaoProposta({ mensagem, contexto }) {
  const p = mensagem.proposta;
  const aberta = p.estado === 'aberta';
  const varios = p.itens.length > 1;
  const comAcoes = p.itens.some(ehAcao);
  const comLancamentos = p.itens.some(i => !ehAcao(i));

  // Itens que parecem já estar no app vêm desmarcados (num cartão de um item só, só ganham o aviso).
  // Categoria apagada ou escondida depois da proposta vira "Sem categoria" (não grava código morto).
  const [itens, setItens] = useState(() => p.itens.map(item => {
    if (ehAcao(item)) return { ...item, marcado: varios ? item.marcado !== false : true };
    const duplicado = aberta && jaLancado(item, contexto);
    return {
      ...item,
      categoria: aberta ? categoriaValida(item.categoria, contexto, item.tipo) : item.categoria,
      duplicado,
      marcado: varios ? item.marcado !== false && !duplicado : true,
    };
  }));
  const [salvando, setSalvando] = useState(null);   // 'lancar' | 'descartar' | null
  const [erro, setErro] = useState('');

  const mudar = (chave, campos) => setItens(lista => lista.map(i => (i.chave === chave ? { ...i, ...campos } : i)));

  const marcados = itens.filter(i => i.marcado);
  const todosMarcados = marcados.length === itens.length;
  const total = tipo => marcados.filter(i => !ehAcao(i) && i.tipo === tipo).reduce((a, i) => a + Number(i.valor), 0);

  async function lancar() {
    if (!marcados.length) return;
    setErro('');
    setSalvando('lancar');
    try {
      const n = await lancarProposta(mensagem, itens);
      toast(comAcoes ? `Salvo: ${resumoDosItens(marcados)}.` : `${plural(n, 'lançamento gravado', 'lançamentos gravados')}.`);
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setSalvando(null);
    }
  }

  async function descartar() {
    setErro('');
    setSalvando('descartar');
    try {
      await descartarProposta(mensagem);
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setSalvando(null);
    }
  }

  // Fechado: o que foi gravado (os marcados) ou, se descartado/corrigido, tudo, esmaecido.
  const lista = aberta ? itens : p.itens.filter(i => p.estado !== 'lancada' || i.marcado !== false);
  const fechado = RODAPE_FECHADO[p.estado];

  return (
    <div className={cx('flex w-full flex-col rounded-2xl border bg-superficie shadow-card', aberta ? 'border-borda' : 'border-borda/70')}>
      {aberta && p.aviso && (
        <p className="mx-4 mt-3 flex items-start gap-2 rounded-xl bg-amarelo-100 px-3 py-2 text-xs text-amarelo-700 [&_svg]:mt-px [&_svg]:size-4">
          <Icone nome="alerta" /><span>{p.aviso}</span>
        </p>
      )}

      {aberta && varios && (
        <div className="flex items-center justify-between gap-3 border-b border-borda px-4 pt-3 pb-2">
          <button type="button" className={linkSeta} onClick={() => setItens(l => l.map(i => ({ ...i, marcado: !todosMarcados })))}>
            {todosMarcados ? 'Desmarcar todos' : 'Marcar todos'}
          </button>
          {comLancamentos ? (
            <span className="text-xs text-texto-2 tabular-nums">
              <span className="text-verde-700">+ {fmt(total('entrada'))}</span> · <span className="text-vermelho-600">− {fmt(total('saida'))}</span>
            </span>
          ) : <span className="text-xs text-texto-2">{resumoDosItens(itens)}</span>}
        </div>
      )}

      <ul className={cx('flex flex-col px-4', !aberta && 'opacity-65', varios && aberta && 'max-h-[60vh] overflow-y-auto overscroll-contain')}>
        {lista.map(item => (ehAcao(item) ? (
          <ItemAcao key={item.chave} item={item} comCaixa={varios} travado={!aberta} aoMarcar={marcado => mudar(item.chave, { marcado })} />
        ) : (
          <ItemLancamento
            key={item.chave} item={item} contexto={contexto}
            comCaixa={varios} travado={!aberta}
            aoMarcar={marcado => mudar(item.chave, { marcado })}
            aoTrocarTipo={() => {
              const tipo = item.tipo === 'entrada' ? 'saida' : 'entrada';
              mudar(item.chave, { tipo, categoria: sugerirCategoria(item.descricao, contexto, tipo) || '' });
            }}
            aoCategoria={categoria => mudar(item.chave, { categoria })}
            aoTrocarStatus={() => mudar(item.chave, { status: item.status === 'pendente' ? 'pago' : 'pendente' })}
            aoEditar={campos => mudar(item.chave, { ...campos, duplicado: jaLancado({ ...item, ...campos }, contexto) })}
          />
        )))}
      </ul>

      {aberta ? (
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-borda px-4 py-3">
          {erro && <p className="mr-auto basis-full text-xs text-vermelho-600 sm:basis-auto" role="alert">{erro}</p>}
          <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={descartar} disabled={!!salvando}>
            {salvando === 'descartar' ? 'Descartando…' : 'Descartar'}
          </button>
          <button type="button" className={btn('marca', { tamanho: 'sm' })} onClick={lancar} disabled={!!salvando || !marcados.length}>
            <Icone nome={salvando === 'lancar' ? 'relogio' : 'check'} />
            {salvando === 'lancar' ? (comAcoes ? 'Salvando…' : 'Lançando…')
              : !marcados.length ? 'Nada marcado'
              : `${comAcoes ? 'Confirmar' : 'Lançar'}${varios ? ` ${marcados.length}` : ''}`}
          </button>
        </footer>
      ) : fechado && (
        <footer className={cx('flex items-center gap-1.5 border-t border-borda px-4 py-2.5 text-xs font-semibold [&_svg]:size-4', fechado.classe)}>
          <Icone nome={fechado.icone} />{fechado.texto(p)}
        </footer>
      )}
    </div>
  );
}

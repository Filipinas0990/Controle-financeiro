import { useEffect } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { metas, carregarMetas, situacaoDaMeta } from '../../lib/metas.js';
import { metaDoMes } from '../../lib/calculos.js';
import { rotuloMes } from '../../lib/datas.js';
import { fmt } from '../../lib/formato.js';
import { traduzirErro } from '../../lib/erros.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, cx, erro as classeErro, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Bloco } from './pecas.jsx';

/* Aba Metas financeiras: metas de dinheiro guardado e a renda de referência. */

export function AbaMetas() {
  const { contexto, mesSel } = useEstado();
  const { contexto: carregado, lista, erro } = useLoja(metas);

  useEffect(() => { if (carregado !== contexto) carregarMetas(contexto); }, [contexto, carregado]);

  const totalAlvo = (lista ?? []).reduce((s, m) => s + m.valor_alvo, 0);
  const totalGuardado = (lista ?? []).reduce((s, m) => s + Math.min(m.valor_guardado, m.valor_alvo), 0);
  const renda = metaDoMes(mesSel);

  let conteudo;
  if (erro) conteudo = <p className={classeErro} role="alert">{traduzirErro(erro)}</p>;
  else if (!lista) conteudo = <p className="py-2 text-md text-texto-2">Carregando…</p>;
  else if (!lista.length) {
    conteudo = (
      <div className="flex flex-col items-center gap-2 rounded-xl bg-superficie-2/60 px-4 py-8 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-marca-100 text-marca-700 [&_svg]:size-6"><Icone nome="porquinho" /></span>
        <strong className="text-md">Nenhuma meta ainda</strong>
        <p className="max-w-[44ch] text-sm text-texto-2">Reserva de emergência, viagem, carro novo: diga quanto quer juntar e até quando, e acompanhe aqui.</p>
      </div>
    );
  } else {
    conteudo = <>
      <p className="text-sm text-texto-2">
        <b className="text-texto tabular-nums">{fmt(totalGuardado)}</b> guardados de <b className="text-texto tabular-nums">{fmt(totalAlvo)}</b> nas suas metas
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {lista.map(m => <CartaoMeta key={m.id} meta={m} />)}
      </div>
    </>;
  }

  return <>
    <Bloco
      titulo="Metas financeiras"
      descricao={contexto === 'empresa' ? 'Metas da empresa.' : 'Metas da sua vida financeira.'}
      acao={(
        <button type="button" className={btn('marca', { tamanho: 'sm' })} onClick={() => abrirModal('meta-financeira')}>
          <Icone nome="mais" />Nova meta
        </button>
      )}
    >
      {conteudo}
    </Bloco>

    <Bloco
      titulo="Renda de referência"
      descricao={`Base da regra 50-30-20 em ${rotuloMes(mesSel).toLowerCase()}. Sem ela, o app usa as receitas do mês.`}
      acao={(
        <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('meta')}>
          <Icone nome="editar" />{renda ? 'Alterar' : 'Definir'}
        </button>
      )}
    >
      <p className="text-md">
        {renda ? <b className="tabular-nums">{fmt(renda)} por mês</b> : <span className="text-texto-2">Usando as receitas do mês</span>}
      </p>
    </Bloco>
  </>;
}

function CartaoMeta({ meta }) {
  const s = situacaoDaMeta(meta);
  let linha;
  if (s.cumprida) linha = <span className="inline-flex items-center gap-1 font-semibold text-verde-700 [&_svg]:size-3.5"><Icone nome="check" />Meta cumprida</span>;
  else if (s.vencida) linha = <span className="font-semibold text-amarelo-700">O prazo ({s.prazoTexto}) passou · faltam {fmt(s.falta)}</span>;
  else if (s.porMes) linha = <>Até {s.prazoTexto} · guarde <b className="text-texto tabular-nums">{fmt(s.porMes)}</b> por mês</>;
  else linha = <>Faltam <b className="text-texto tabular-nums">{fmt(s.falta)}</b> · sem prazo</>;

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-borda/80 p-4">
      <div className="flex items-start gap-2">
        <h3 className="min-w-0 flex-1 truncate pt-1 text-md font-bold" title={meta.nome}>{meta.nome}</h3>
        <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => abrirModal('meta-financeira', { meta })}
                aria-label={`Editar a meta ${meta.nome}`} title="Editar">
          <Icone nome="editar" />
        </button>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <strong className="tabular-nums">{fmt(meta.valor_guardado)}</strong>
          <span className="text-texto-2 tabular-nums">de {fmt(meta.valor_alvo)}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-superficie-2" role="progressbar" aria-valuenow={s.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${s.pct}% da meta`}>
          <div className={cx('h-full rounded-full transition-[width] duration-300', s.cumprida ? 'bg-verde-600' : 'bg-marca-600')} style={{ width: `${s.pct}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-texto-2">{s.pct}% · {linha}</p>
      </div>
      {!s.cumprida && (
        <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'self-start')} onClick={() => abrirModal('meta-financeira', { meta, guardar: true })}>
          <Icone nome="porquinho" />Guardar valor
        </button>
      )}
    </article>
  );
}

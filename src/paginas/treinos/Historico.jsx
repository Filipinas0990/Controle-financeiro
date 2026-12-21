import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { treinos, apagarTreino, resumoDaSessao, serieValida, TIPOS_TREINO } from '../../lib/treinos.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { dataLonga, nomeMes, chaveDe, deIso, anoDe } from '../../lib/datas.js';
import { btn, card, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { comecarTreino, fmtCarga, fmtDuracao } from './pecas.jsx';

/* Aba Histórico: as sessões do último ano, por mês, com as séries de cada uma. */

export function Historico() {
  const { sessoes } = useLoja(treinos);

  const meses = [];
  for (const s of sessoes) {
    const chave = chaveDe(deIso(s.data));
    if (meses.at(-1)?.chave !== chave) meses.push({ chave, sessoes: [] });
    meses.at(-1).sessoes.push(s);
  }

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-texto-2">{sessoes.length ? `${sessoes.length} ${sessoes.length === 1 ? 'treino' : 'treinos'} nos últimos 12 meses.` : 'Nenhum treino registrado ainda.'}</p>
      <button type="button" className={btn('secundario')} onClick={() => abrirModal('atividade')}><Icone nome="mais" />Registrar atividade</button>
    </div>
    {meses.map(m => (
      <section key={m.chave} className={card('lista')}>
        <h2 className="border-b border-borda px-5 py-3 text-sm font-bold">{nomeMes(m.chave)} de {anoDe(m.chave)}</h2>
        <ul className="flex flex-col divide-y divide-borda">
          {m.sessoes.map(s => <LinhaSessao key={s.id} sessao={s} />)}
        </ul>
      </section>
    ))}
  </>;
}

function LinhaSessao({ sessao: s }) {
  const [aberta, setAberta] = useState(false);
  const [apagando, setApagando] = useState(false);
  const porExercicio = [];
  for (const serie of (s.series ?? []).filter(serieValida)) {
    if (porExercicio.at(-1)?.exercicio !== serie.exercicio) porExercicio.push({ exercicio: serie.exercicio, nome: serie.nome, series: [] });
    porExercicio.at(-1).series.push(serie);
  }

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar "${s.nome}" de ${dataLonga(s.data)}?`, mensagem: 'Some do histórico, da evolução e dos recordes.', botao: 'Apagar' });
    if (!ok) return;
    setApagando(true);
    try {
      await apagarTreino(s.id);
      toast('Treino apagado.');
    } catch (falha) {
      setApagando(false);
      toast(traduzirErro(falha), 'erro');
    }
  }

  return (
    <li className="px-5 py-3">
      <div className="flex items-center gap-3">
        <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-4.5', s.tipo === 'forca' ? 'bg-laranja-100 text-laranja-700' : 'bg-azul-100 text-azul-700')}>
          <Icone nome={s.tipo === 'forca' ? 'haltere' : 'cronometro'} />
        </span>
        <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => setAberta(a => !a)} aria-expanded={aberta} disabled={!porExercicio.length && !s.notas}>
          <b className="block truncate text-sm">{s.nome}</b>
          <span className="text-xs text-texto-2">{dataLonga(s.data)} · {fmtDuracao(s.duracao_min)} · {resumoDaSessao(s)}</span>
        </button>
        {s.tipo === 'forca' && porExercicio.length > 0 && (
          <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => comecarTreino({ repetir: s })} aria-label="Repetir este treino" title="Repetir">
            <Icone nome="repetir" />
          </button>
        )}
        <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={apagar} disabled={apagando} aria-label="Apagar treino" title="Apagar">
          <Icone nome="lixeira" />
        </button>
      </div>
      {aberta && (
        <div className="mt-2.5 ml-12 flex flex-col gap-1.5 text-sm">
          {porExercicio.map(e => (
            <p key={e.exercicio} className="flex flex-wrap gap-x-2">
              <b className="font-semibold">{e.nome}</b>
              <span className="font-mono text-xs tabular-nums text-texto-2 leading-5">{e.series.map(x => `${x.carga ? fmtCarga(x.carga) : 'corpo'}×${x.reps}`).join(' · ')}</span>
            </p>
          ))}
          {s.tipo !== 'forca' && <p className="text-texto-2">{TIPOS_TREINO[s.tipo]}</p>}
          {s.notas && <p className="whitespace-pre-line text-texto-2">{s.notas}</p>}
        </div>
      )}
    </li>
  );
}

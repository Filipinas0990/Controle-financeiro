import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { estudos, apagarSessaoEstudo, materiaPorId } from '../../lib/estudos.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { dataLonga, nomeMes, chaveDe, deIso, anoDe } from '../../lib/datas.js';
import { btn, card, cx, iconeBtn, seletor } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { corDe, fmtMinutos } from './pecas.jsx';

/* Aba Histórico: as sessões do último ano, por mês, com filtro por matéria. */

export function Historico() {
  const { sessoes, materias } = useLoja(estudos);
  const [materiaId, setMateriaId] = useState('');
  const lista = materiaId ? sessoes.filter(s => (materiaId === 'sem' ? !materiaPorId(materias, s.materia_id) : s.materia_id === materiaId)) : sessoes;

  const meses = [];
  for (const s of lista) {
    const chave = chaveDe(deIso(s.data));
    if (meses.at(-1)?.chave !== chave) meses.push({ chave, sessoes: [], min: 0 });
    meses.at(-1).sessoes.push(s);
    meses.at(-1).min += s.minutos;
  }

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {materias.length > 0 && (
          <select className={seletor()} value={materiaId} onChange={e => setMateriaId(e.target.value)} aria-label="Filtrar por matéria">
            <option value="">Todas as matérias</option>
            {materias.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
            <option value="sem">Sem matéria</option>
          </select>
        )}
        <p className="text-sm text-texto-2">
          {lista.length ? `${lista.length} ${lista.length === 1 ? 'sessão' : 'sessões'}, ${fmtMinutos(lista.reduce((t, s) => t + s.minutos, 0))} nos últimos 12 meses.` : 'Nenhum estudo registrado ainda.'}
        </p>
      </div>
      <button type="button" className={btn('secundario')} onClick={() => abrirModal('sessao-estudo')}><Icone nome="mais" />Registrar estudo</button>
    </div>
    {meses.map(m => (
      <section key={m.chave} className={card('lista')}>
        <h2 className="flex items-baseline justify-between border-b border-borda px-5 py-3 text-sm font-bold">
          <span>{nomeMes(m.chave)} de {anoDe(m.chave)}</span>
          <span className="font-mono text-xs font-normal tabular-nums text-texto-2">{fmtMinutos(m.min)}</span>
        </h2>
        <ul className="flex flex-col divide-y divide-borda">
          {m.sessoes.map(s => <LinhaSessao key={s.id} sessao={s} materia={materiaPorId(materias, s.materia_id)} />)}
        </ul>
      </section>
    ))}
  </>;
}

function LinhaSessao({ sessao: s, materia }) {
  const [apagando, setApagando] = useState(false);

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar ${fmtMinutos(s.minutos)} de ${dataLonga(s.data)}?`, mensagem: 'Sai do histórico, das metas e da sequência.', botao: 'Apagar' });
    if (!ok) return;
    setApagando(true);
    try {
      await apagarSessaoEstudo(s.id);
      toast('Sessão apagada.');
    } catch (falha) {
      setApagando(false);
      toast(traduzirErro(falha), 'erro');
    }
  }

  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-4.5', corDe(materia).suave)}>
        <Icone nome={s.origem === 'foco' ? 'cronometro' : 'capelo'} />
      </span>
      <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => abrirModal('sessao-estudo', { sessao: s })}>
        <b className="block truncate text-sm">{materia?.nome ?? 'Sem matéria'}{s.assunto && <span className="font-normal text-texto-2"> · {s.assunto}</span>}</b>
        <span className="text-xs text-texto-2">{dataLonga(s.data)} · {fmtMinutos(s.minutos)} · {s.origem === 'foco' ? 'foco' : 'registrado à mão'}</span>
      </button>
      <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={apagar} disabled={apagando} aria-label="Apagar sessão" title="Apagar">
        <Icone nome="lixeira" />
      </button>
    </li>
  );
}

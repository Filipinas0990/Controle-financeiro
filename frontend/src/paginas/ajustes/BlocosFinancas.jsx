import { useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { metaDoMes } from '../../lib/calculos.js';
import { rotuloMes } from '../../lib/datas.js';
import { fmt } from '../../lib/formato.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { abrirModal } from '../../lib/modais.js';
import { usoDosLimites } from '../../lib/limites.js';
import { removerLimite } from '../../lib/acoes.js';
import { areaDisponivel } from '../../lib/areas.js';
import { mudarRel } from '../relatorios/periodo.js';
import { FORMATOS_META, DIAS_SEMANA_REVISAO, DIAS_MES_REVISAO, salvarPrefsMetas, areasDaRoda, PREFS_METAS_PADRAO } from '../../lib/metas.js';
import { btn, campo, campoRotulo, campos2, iconeBtn, linkSeta } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { IconeCategoria } from '../../componentes/IconeCategoria.jsx';
import { Seletor } from '../../componentes/Seletor.jsx';
import { Bloco, AvisoDemo } from './pecas.jsx';

/* Blocos da aba Finanças: limites de gastos, o jeito do módulo de Metas
   (formato, revisões, áreas, atalhos) e a renda de referência. */

/** Teto de cada categoria no mês aberto; a janela de limite faz o resto (este mês ou daqui em diante). */
export function BlocoLimites() {
  const estado = useEstado();
  const mes = rotuloMes(estado.mesSel).toLowerCase();
  const itens = usoDosLimites(estado.mesSel).filter(u => u.limite);
  const total = itens.reduce((a, u) => a + u.limite, 0);

  return (
    <Bloco
      titulo="Limites de gastos"
      descricao={`Quanto você quer gastar por mês em cada categoria. Vale de ${mes} em diante; os meses anteriores não mudam.`}
      acao={<button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('limite')}><Icone nome="mais" />Definir limite</button>}
    >
      {itens.length === 0 ? <p className="text-md text-texto-2">Nenhuma categoria com limite em {mes}.</p> : <>
        <ul className="-my-1 flex flex-col">
          {itens.map(u => (
            <li key={u.id} className="flex items-center gap-3 border-b border-borda py-2 last:border-b-0">
              <IconeCategoria cat={u} pequeno />
              <span className="min-w-0 flex-1 truncate text-md">{u.rotulo}</span>
              <b className="text-md tabular-nums">{fmt(u.limite)}</b>
              <span className="flex shrink-0 items-center">
                <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={() => abrirModal('limite', { categoria: u.id })}
                        title="Editar limite" aria-label={`Editar o limite de ${u.rotulo}`}>
                  <Icone nome="editar" />
                </button>
                <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={() => removerLimite(u.id)}
                        title="Remover limite" aria-label={`Remover o limite de ${u.rotulo}`}>
                  <Icone nome="lixeira" />
                </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-texto-2">
          <span>Total: <b className="text-texto tabular-nums">{fmt(total)}</b> por mês</span>
          {areaDisponivel('relatorios') && <a href="#/relatorios" className={linkSeta} onClick={() => mudarRel({ aba: 'limites' })}>Ver nos Relatórios<Icone nome="seta-dir" /></a>}
        </div>
      </>}
    </Bloco>
  );
}

export function BlocoMetas() {
  const estado = useEstado();
  const prefs = estado.prefsMetas ?? PREFS_METAS_PADRAO;
  const [salvando, setSalvando] = useState(false);
  const ocultas = areasDaRoda(prefs, { escondidas: true }).filter(a => a.oculta).length;

  async function mudar(campos) {
    setSalvando(true);
    try {
      await salvarPrefsMetas(campos);
      toast('Ajuste salvo.');
    } catch (erro) { toast(traduzirErro(erro), 'erro'); } finally { setSalvando(false); }
  }

  return (
    <Bloco
      titulo="Metas"
      descricao="Como as metas novas começam e quando as revisões aparecem. Suas metas ficam em Metas, no menu."
      acao={<a href="#/metas/ativas" className={btn('secundario', { tamanho: 'sm' })}><Icone nome="alvo" />Abrir Metas</a>}
    >
      {estado.demo ? <AvisoDemo /> : !estado.metasCarregadas ? <p className="text-md text-texto-2">Carregando…</p> : (
        <div className="flex flex-col gap-4">
          <div className={campos2}>
            <label className={campo}>
              <span className={campoRotulo}>Formato de uma meta nova</span>
              <Seletor tamanho="campo" value={prefs.formato_padrao} disabled={salvando} onChange={e => mudar({ formato_padrao: e.target.value })}>
                {Object.entries(FORMATOS_META).map(([v, x]) => <option key={v} value={v}>{x.rotulo}</option>)}
              </Seletor>
            </label>
            <div className={campo}>
              <span className={campoRotulo}>Áreas da roda da vida</span>
              <button type="button" className={btn('secundario')} onClick={() => abrirModal('areas-roda')}>
                <Icone nome="editar" />{ocultas ? `Renomear ou mostrar (${ocultas} escondida${ocultas > 1 ? 's' : ''})` : 'Renomear ou esconder'}
              </button>
            </div>
            <label className={campo}>
              <span className={campoRotulo}>Revisão da semana</span>
              <Seletor tamanho="campo" value={String(prefs.dia_semana)} disabled={salvando} onChange={e => mudar({ dia_semana: Number(e.target.value) })}>
                {DIAS_SEMANA_REVISAO.map((d, i) => <option key={d} value={i}>{i === 0 ? 'Domingo (fim da semana)' : `${d} seguinte`}</option>)}
              </Seletor>
            </label>
            <label className={campo}>
              <span className={campoRotulo}>Revisão do mês</span>
              <Seletor tamanho="campo" value={prefs.dia_mes} disabled={salvando} onChange={e => mudar({ dia_mes: e.target.value })}>
                {Object.entries(DIAS_MES_REVISAO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </Seletor>
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-texto">
            <input type="checkbox" className="size-4 accent-marca-600" checked={prefs.atalhos} disabled={salvando} onChange={e => mudar({ atalhos: e.target.checked })} />
            Atalhos de teclado em Metas (C, J, K, G…)
          </label>
        </div>
      )}
    </Bloco>
  );
}

export function BlocoRenda() {
  const estado = useEstado();
  const renda = metaDoMes(estado.mesSel);
  return (
    <Bloco
      titulo="Renda de referência"
      descricao={`Base da regra 50-30-20 em ${rotuloMes(estado.mesSel).toLowerCase()}. Sem ela, o app usa as receitas do mês.`}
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
  );
}

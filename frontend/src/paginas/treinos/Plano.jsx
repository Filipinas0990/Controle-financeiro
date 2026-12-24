import { useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { treinos, salvarPlanejado, apagarPrograma, somarDias, inicioDaSemana, TIPOS_TREINO } from '../../lib/treinos.js';
import { itensDoDia, semanasDoMes, estadoDoPlanejado, ESTADOS_PLANO, MODALIDADES_PROGRAMA } from '../../lib/plano-treino.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { hojeIso, deIso, isoLocal, rotuloMes, chaveDe, MESES, dataLonga } from '../../lib/datas.js';
import { btn, card, cardSub, cardTitulo, cx, iconeBtn, seletor } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { NOMES_DIAS } from '../../lib/treinos.js';
import { SubAbas, ddmm } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Plano: calendário (mês ou semana) e programas
 *
 *  Toque num dia para planejar; toque num treino para começar, pular,
 *  mover ou apagar. No computador dá para arrastar o treino para outro
 *  dia ou para a faixa "Sem dia".
 * ------------------------------------------------------------------ */

const SUBS = [['calendario', 'Calendário'], ['programas', 'Programas']];

export function Plano({ sub }) {
  const ativa = sub === 'programas' ? 'programas' : 'calendario';
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <SubAbas base="treinos/plano" abas={SUBS} ativa={ativa} rotulo="Plano" />
      <div className="flex gap-2">
        <button type="button" className={btn('secundario')} onClick={() => abrirModal('planejar-treino', { data: hojeIso() })}><Icone nome="mais" />Planejar treino</button>
        <button type="button" className={btn('primario')} onClick={() => abrirModal('programa')}><Icone nome="calendario" />Novo programa</button>
      </div>
    </div>
    <p className="-mt-1 text-sm text-texto-2">Planeje a semana no seu ritmo. Nada aqui é obrigação: descansar também está no plano.</p>
    {ativa === 'programas' ? <Programas /> : <Calendario />}
  </>;
}

/* ---------- Calendário ---------- */

const FILTROS = [['todas', 'Todas as modalidades'], ['forca', 'Musculação'], ['corrida', 'Corrida, caminhada e bike'], ['outras', 'Outras']];
const GRUPO_FILTRO = { forca: 'forca', corrida: 'corrida', caminhada: 'corrida', bicicleta: 'corrida' };

export const ESTILO_ESTADO = {
  planejado: { chip: 'border-marca-600/35 bg-marca-50 text-marca-800', ponto: 'bg-marca-600', icone: null },
  feito:     { chip: 'border-verde-600/35 bg-verde-100 text-verde-700', ponto: 'bg-verde-600', icone: 'check' },
  pulado:    { chip: 'border-borda bg-superficie-2 text-texto-3 line-through', ponto: 'bg-texto-3', icone: null },
  descanso:  { chip: 'border-borda bg-superficie-2 text-texto-2', ponto: 'bg-borda-forte', icone: 'cafe' },
  prova:     { chip: 'border-violeta-600/40 bg-violeta-100 text-violeta-700', ponto: 'bg-violeta-600', icone: 'trofeu' },
};

function Calendario() {
  const { planejados, sessoes } = useLoja(treinos);
  const hoje = hojeIso();
  const [modo, setModo] = useState('mes');
  const [ref, setRef] = useState(hoje);
  const [filtro, setFiltro] = useState('todas');
  const [arrastando, setArrastando] = useState(null);

  const semanas = modo === 'mes' ? semanasDoMes(ref) : [Array.from({ length: 7 }, (_, i) => somarDias(inicioDaSemana(ref), i))];
  const mesRef = ref.slice(0, 7);
  const passa = n => {
    if (modo === 'semana') return setRef(somarDias(ref, n * 7));
    const d = deIso(ref);
    return setRef(isoLocal(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  };
  const inicioSemana = semanas[0][0];
  const fimSemana = semanas[0][6];
  const titulo = modo === 'mes' ? rotuloMes(chaveDe(deIso(ref)))
    : `${Number(inicioSemana.slice(8))} de ${MESES[deIso(inicioSemana).getMonth()]} a ${Number(fimSemana.slice(8))} de ${MESES[deIso(fimSemana).getMonth()]}`;

  const passaFiltro = item => filtro === 'todas' || item.tipo === 'descanso' || (GRUPO_FILTRO[item.tipo] ?? 'outras') === filtro;
  const semDia = planejados.filter(p => !p.data);

  async function soltar(data) {
    const id = arrastando;
    setArrastando(null);
    const p = planejados.find(x => x.id === id);
    if (!p || p.data === data) return;
    try {
      await salvarPlanejado(id, { data });
      toast(data ? `${p.nome} foi para ${dataLonga(data)}.` : `${p.nome} saiu do calendário.`);
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    }
  }
  const alvo = data => ({
    onDragOver: e => { if (arrastando) e.preventDefault(); },
    onDrop: e => { e.preventDefault(); soltar(data); },
  });

  return <>
    {!planejados.length && (
      <section className={cx(card(), 'items-center py-8 text-center')}>
        <span className="grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-700 [&_svg]:size-6"><Icone nome="calendario" /></span>
        <h2 className="font-titulo text-2xl font-normal">Calendário livre</h2>
        <p className="max-w-[52ch] text-sm text-texto-2">Crie um programa e o Kelmor distribui os treinos pelas semanas, ou toque num dia para planejar só aquele. Dia de descanso também entra.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={btn('primario')} onClick={() => abrirModal('programa')}>Criar programa</button>
          <button type="button" className={btn('secundario')} onClick={() => abrirModal('planejar-treino', { data: hoje })}>Planejar um treino</button>
        </div>
      </section>
    )}

    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-lg bg-superficie-2 p-0.5" role="group" aria-label="Ver por">
        {[['mes', 'Mês'], ['semana', 'Semana']].map(([m, t]) => (
          <button key={m} type="button" aria-pressed={modo === m} onClick={() => setModo(m)}
                  className={cx('cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold', modo === m ? 'bg-superficie text-texto shadow-[0_1px_3px_rgb(0_0_0/0.1)]' : 'text-texto-2')}>{t}</button>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className={iconeBtn()} onClick={() => passa(-1)} aria-label="Anterior"><Icone nome="chev-esq" /></button>
        <h2 className="min-w-44 text-center text-md font-bold">{titulo}</h2>
        <button type="button" className={iconeBtn()} onClick={() => passa(1)} aria-label="Próximo"><Icone nome="chev-dir" /></button>
      </div>
      <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => setRef(hoje)}>Hoje</button>
      <select className={cx(seletor(), 'ml-auto')} value={filtro} onChange={e => setFiltro(e.target.value)} aria-label="Modalidade">
        {FILTROS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </div>

    <section className={cx(card('lista'), 'overflow-hidden')}>
      <div className="grid grid-cols-7 border-b border-borda bg-superficie-2/60">
        {[1, 2, 3, 4, 5, 6, 7].map(d => <span key={d} className="px-2 py-2 font-mono text-2xs font-bold uppercase tracking-wider text-texto-3">{NOMES_DIAS[d]}</span>)}
      </div>
      {semanas.map(semana => (
        <div key={semana[0]} className="grid grid-cols-7 border-b border-borda last:border-b-0">
          {semana.map(iso => {
            const itens = itensDoDia(iso, planejados, sessoes).filter(passaFiltro);
            const fora = modo === 'mes' && iso.slice(0, 7) !== mesRef;
            return (
              <div key={iso} {...alvo(iso)}
                   className={cx('group relative flex min-w-0 flex-col gap-1 border-r border-borda p-1.5 last:border-r-0 sm:p-2',
                     modo === 'mes' ? 'min-h-21 sm:min-h-26' : 'min-h-44', fora && 'bg-superficie-2/50', arrastando && 'hover:bg-marca-50/60')}>
                <button type="button" onClick={() => abrirModal('planejar-treino', { data: iso })} aria-label={`Planejar para ${dataLonga(iso)}`}
                        className="absolute inset-0 cursor-pointer rounded-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marca-600" />
                <span className={cx('relative w-fit rounded-md px-1 font-mono text-xs tabular-nums pointer-events-none',
                  iso === hoje ? 'bg-marca-600 font-bold text-sobre-marca' : fora ? 'text-texto-3' : 'text-texto-2')}>{iso.slice(8)}</span>
                {itens.map(item => <ChipDoDia key={item.chave} item={item} aoArrastar={setArrastando} />)}
                <Icone nome="mais" className="pointer-events-none absolute top-1.5 right-1.5 size-3.5 text-texto-3 opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
            );
          })}
        </div>
      ))}
    </section>

    <section {...alvo(null)} className={cx('flex flex-col gap-2 rounded-2xl border border-dashed px-4 py-3', arrastando ? 'border-marca-600 bg-marca-50/50' : 'border-borda-forte')}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-2xs font-bold uppercase tracking-wider text-texto-3">Sem dia</h3>
        <span className="text-xs text-texto-3">Arraste um treino para cá para tirar do calendário, ou daqui para um dia.</span>
      </div>
      {semDia.length ? (
        <div className="flex flex-wrap gap-1.5">
          {semDia.map(p => <ChipDoDia key={p.id} item={{ chave: p.id, nome: p.nome, tipo: p.tipo, estado: estadoDoPlanejado(p, sessoes), planejado: p }} aoArrastar={setArrastando} solto />)}
        </div>
      ) : <p className="text-sm text-texto-3">Nada sem dia.</p>}
    </section>

    <Legenda />
  </>;
}

function ChipDoDia({ item, aoArrastar, solto = false }) {
  const estilo = ESTILO_ESTADO[item.estado];
  const abrir = () => {
    if (item.planejado) abrirModal('planejado', { planejadoId: item.planejado.id });
    else location.hash = `#/treinos/historico/sessao/${item.sessao.id}`;
  };
  return (
    <button type="button" onClick={abrir} draggable={!!item.planejado}
            onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.planejado.id); aoArrastar(item.planejado.id); }}
            onDragEnd={() => aoArrastar(null)}
            title={`${item.nome} · ${ESTADOS_PLANO[item.estado]}`}
            className={cx('relative z-1 flex min-w-0 cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 text-left text-[11px] font-semibold leading-tight sm:text-xs [&_svg]:size-3 [&_svg]:shrink-0',
              estilo.chip, solto ? 'max-w-56' : 'w-full', item.planejado && 'active:cursor-grabbing')}>
      {estilo.icone && <Icone nome={estilo.icone} />}
      <span className="truncate">{item.nome}</span>
    </button>
  );
}

function Legenda() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-texto-2">
      {Object.entries(ESTADOS_PLANO).map(([e, t]) => (
        <span key={e} className="inline-flex items-center gap-1.5"><span className={cx('size-2.5 rounded-full', ESTILO_ESTADO[e].ponto)} />{t}</span>
      ))}
    </div>
  );
}

/* ---------- Programas ---------- */

function Programas() {
  const { programas, planejados, sessoes } = useLoja(treinos);
  const hoje = hojeIso();

  async function apagar(p) {
    const ok = await confirmar({
      titulo: `Apagar o programa "${p.nome}"?`,
      mensagem: 'Os treinos planejados dele saem do calendário. Os treinos que você já fez continuam no histórico.',
      botao: 'Apagar programa',
    });
    if (!ok) return;
    try {
      await apagarPrograma(p.id);
      toast('Programa apagado.');
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    }
  }

  if (!programas.length) {
    return (
      <section className={cx(card(), 'items-center py-10 text-center')}>
        <h2 className="font-titulo text-2xl font-normal">Nenhum programa ainda</h2>
        <p className="max-w-[54ch] text-sm text-texto-2">Um programa distribui os treinos por algumas semanas: musculação, corrida (até uma prova, se tiver) ou os dois. Ele sobe a carga aos poucos e alivia de tempos em tempos.</p>
        <button type="button" className={btn('primario')} onClick={() => abrirModal('programa')}>Criar programa</button>
      </section>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {programas.map(p => {
        const doPrograma = planejados.filter(x => x.programa_id === p.id && x.tipo !== 'descanso');
        const feitos = doPrograma.filter(x => estadoDoPlanejado(x, sessoes) === 'feito').length;
        const fim = somarDias(inicioDaSemana(p.inicio), p.semanas * 7 - 1);
        const situacao = hoje < p.inicio ? 'Começa em breve' : hoje > (p.prova_data ?? fim) ? 'Concluído' : 'Em andamento';
        const proximo = doPrograma.find(x => x.data >= hoje && estadoDoPlanejado(x, sessoes) === 'planejado');
        return (
          <section key={p.id} className={card()}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className={cardTitulo}>{p.nome}</h2>
                <p className={cardSub}>{MODALIDADES_PROGRAMA[p.modalidade]} · {p.semanas} {p.semanas === 1 ? 'semana' : 'semanas'} · {[...p.dias].sort().map(d => NOMES_DIAS[d]).join(', ')}</p>
              </div>
              <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-2xs font-bold', situacao === 'Concluído' ? 'bg-verde-100 text-verde-700' : 'bg-marca-50 text-marca-700')}>{situacao}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="flex justify-between text-xs text-texto-2"><span>{feitos} de {doPrograma.length} treinos feitos</span><span className="font-mono">{ddmm(p.inicio)} a {ddmm(p.prova_data ?? fim)}</span></span>
              <span className="block h-2 overflow-hidden rounded-full bg-superficie-2">
                <span className="block h-full rounded-full bg-verde-600" style={{ width: `${doPrograma.length ? (feitos / doPrograma.length) * 100 : 0}%` }} />
              </span>
            </div>
            {p.prova_data && <p className="inline-flex items-center gap-1.5 text-sm text-violeta-700"><Icone nome="trofeu" className="size-4" />{p.prova_nome || 'Prova'} em {dataLonga(p.prova_data)}</p>}
            {proximo && <p className="text-sm text-texto-2">Próximo: <b className="text-texto">{proximo.nome}</b> · {dataLonga(proximo.data)} {proximo.tipo !== 'forca' && `· ${TIPOS_TREINO[proximo.tipo]}`}</p>}
            <div className="mt-auto flex gap-2">
              <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'text-vermelho-600')} onClick={() => apagar(p)}><Icone nome="lixeira" />Apagar</button>
            </div>
          </section>
        );
      })}
    </div>
  );
}

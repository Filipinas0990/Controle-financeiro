import { useMemo, useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { treinos, exerciciosComHistorico } from '../lib/treinos.js';
import { biblioteca, filtrarExercicios, GRUPOS, EQUIPAMENTOS, REGIOES } from '../lib/exercicios.js';
import { abrirModal, fecharModal } from '../lib/modais.js';
import { btn, campoInput, cx } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { MapaMuscular, MiniaturaMusculo } from '../componentes/MapaMuscular.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: escolher exercício da biblioteca
 *
 *  Feita para achar o exercício mesmo sem saber o nome técnico:
 *  busca por apelido/movimento ("abrir perna", "empurrar peito",
 *  "corda"), toque no corpo, filtro por região simples e por aparelho,
 *  além da descrição curta e da miniatura muscular direto na lista.
 *
 *  Cada toque chama aoEscolher(exercicio) e a janela continua aberta
 *  (dá para montar o treino inteiro de uma vez); "Pronto" fecha.
 * ------------------------------------------------------------------ */

const APARELHOS_RAPIDOS = [
  ['', 'Qualquer aparelho'],
  ['maquina', 'Máquina'],
  ['polia', 'Polia / cabo'],
  ['halteres', 'Halteres'],
  ['barra', 'Barra'],
  ['peso-corporal', 'Peso do corpo'],
];

const chip = ativo => cx(
  'shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-150',
  ativo
    ? 'border-marca-600 bg-marca-600 text-sobre-marca'
    : 'border-borda bg-superficie text-texto-2 hover:border-marca-600/40 hover:text-texto',
);

export function ModalEscolherExercicio({ id, aoEscolher }) {
  const { exercicios, sessoes, preferencias } = useLoja(treinos);
  const [texto, setTexto] = useState('');
  const [escopo, setEscopo] = useState('todos');
  const [regiao, setRegiao] = useState('');
  const [musculo, setMusculo] = useState('');
  const [equipamento, setEquipamento] = useState('');
  const [verCorpo, setVerCorpo] = useState(false);
  const [escolhidos, setEscolhidos] = useState([]);

  const todos = useMemo(() => biblioteca(exercicios), [exercicios]);
  const historico = useMemo(() => exerciciosComHistorico(sessoes), [sessoes]);
  const vezesMap = useMemo(() => new Map(historico.map(e => [e.id, e.vezes])), [historico]);
  const ordemRecentes = useMemo(() => new Map(historico.map((e, i) => [e.id, i])), [historico]);
  const favoritos = useMemo(() => new Set(preferencias.favoritos ?? []), [preferencias.favoritos]);

  const base = useMemo(() => {
    if (escopo === 'recentes') {
      return todos
        .filter(e => ordemRecentes.has(e.id))
        .sort((a, b) => (ordemRecentes.get(a.id) ?? 999) - (ordemRecentes.get(b.id) ?? 999));
    }
    if (escopo === 'favoritos') return todos.filter(e => favoritos.has(e.id));
    return todos;
  }, [escopo, todos, ordemRecentes, favoritos]);

  const lista = useMemo(
    () => filtrarExercicios(base, { texto, regiao, musculo, equipamento }),
    [base, texto, regiao, musculo, equipamento],
  );

  const temFiltro = Boolean(texto || regiao || musculo || equipamento);
  const limparFiltros = () => { setTexto(''); setRegiao(''); setMusculo(''); setEquipamento(''); };

  function escolher(e) {
    aoEscolher(e);
    setEscolhidos(l => [...l, e.id]);
  }

  function tocarRegiao(r) {
    setMusculo('');
    setRegiao(atual => (atual === r ? '' : r));
  }

  function tocarMusculo(m) {
    setRegiao('');
    setMusculo(atual => (atual === m ? '' : m));
  }

  const abas = [
    ['todos', 'Todos', todos.length],
    ['recentes', 'Recentes', historico.length],
    ['favoritos', 'Favoritos', favoritos.size],
  ];

  return (
    <Modal id={id} titulo="Escolher exercício" tamanho="larga" corpo="lista"
           subtitulo={escolhidos.length ? `${escolhidos.length} adicionado(s) — toque em mais ou clique em Pronto` : 'Busque pelo movimento, toque no corpo ou filtre pelo aparelho'}
           rodape={<button type="button" className={btn('primario')} onClick={() => fecharModal(id)}>Pronto{escolhidos.length ? ` (${escolhidos.length})` : ''}</button>}>

      {/* Abas rápidas + botão de tocar no corpo */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex gap-1 rounded-xl bg-superficie-2 p-1" role="group" aria-label="Mostrar">
          {abas.map(([v, rotulo, qtd]) => (
            <button key={v} type="button" aria-pressed={escopo === v} onClick={() => setEscopo(v)}
                    className={cx('cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors',
                      escopo === v ? 'bg-superficie text-texto shadow-[0_1px_3px_rgb(0_0_0/0.1)]' : 'text-texto-2 hover:text-texto')}>
              {rotulo}{qtd > 0 && <span className="ml-1 font-mono text-2xs text-texto-3">{qtd}</span>}
            </button>
          ))}
        </div>
        <button type="button" className={btn(verCorpo || musculo ? 'marca' : 'secundario', { tamanho: 'sm' })}
                aria-pressed={verCorpo} onClick={() => setVerCorpo(v => !v)}>
          {musculo ? `Corpo: ${GRUPOS[musculo]}` : 'Tocar no corpo'}
        </button>
      </div>

      {/* Busca por nome ou jeito de fazer */}
      <div className="relative pb-2.5">
        <span className="pointer-events-none absolute top-[1.15rem] left-3 -translate-y-1/2 text-texto-3 [&_svg]:size-4"><Icone nome="busca" /></span>
        <input className={cx(campoInput(), 'pl-9')} type="search" value={texto} autoFocus
               placeholder="Nome ou como faz (ex: abrir perna, máquina peito, corda…)"
               onChange={e => setTexto(e.target.value)} />
      </div>

      {/* Mapa do corpo clicável (opcional) */}
      {verCorpo && (
        <div className="mb-2.5 flex flex-col items-center gap-2 rounded-2xl border border-borda bg-superficie-2/60 px-3 py-3">
          <div className="flex w-full items-center justify-between text-xs text-texto-2">
            <span>Toque na parte do corpo que você treinou:</span>
            {musculo && <button type="button" className="cursor-pointer font-semibold text-marca-700 hover:underline" onClick={() => setMusculo('')}>Limpar ({GRUPOS[musculo]})</button>}
          </div>
          <MapaMuscular marcados={musculo ? [musculo] : []} aoTocar={tocarMusculo} className="w-full max-w-60" />
        </div>
      )}

      {/* Chips de região simples */}
      <div className="flex gap-1.5 overflow-x-auto pb-2 [scrollbar-width:none]" role="group" aria-label="Parte do corpo">
        <button type="button" className={chip(!regiao && !musculo)} aria-pressed={!regiao && !musculo} onClick={() => { setRegiao(''); setMusculo(''); }}>Tudo</button>
        {Object.entries(REGIOES).map(([chave, { rotulo }]) => (
          <button key={chave} type="button" className={chip(regiao === chave)} aria-pressed={regiao === chave} onClick={() => tocarRegiao(chave)}>{rotulo}</button>
        ))}
      </div>

      {/* Chips de equipamento / aparelho */}
      <div className="flex gap-1.5 overflow-x-auto pb-3 [scrollbar-width:none]" role="group" aria-label="Aparelho">
        {APARELHOS_RAPIDOS.map(([chave, rotulo]) => (
          <button key={chave || 'todos'} type="button" className={chip(equipamento === chave)} aria-pressed={equipamento === chave}
                  onClick={() => setEquipamento(atual => (atual === chave ? '' : chave))}>
            {rotulo}
          </button>
        ))}
      </div>

      {/* Contagem + limpar */}
      <div className="flex items-center justify-between pb-1.5 text-xs text-texto-3">
        <span>{lista.length} {lista.length === 1 ? 'exercício' : 'exercícios'}</span>
        {temFiltro && <button type="button" className="cursor-pointer font-semibold text-marca-700 hover:underline" onClick={limparFiltros}>Limpar filtros</button>}
      </div>

      {/* Lista com miniatura muscular + dica curta do movimento */}
      <ul className="-mx-1 flex max-h-[44vh] flex-col divide-y divide-borda/60 overflow-y-auto">
        {lista.map(e => {
          const vezes = escolhidos.filter(x => x === e.id).length;
          const feito = vezesMap.get(e.id);
          return (
            <li key={e.id}>
              <button type="button" onClick={() => escolher(e)}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors duration-150 hover:bg-superficie-2">
                <MiniaturaMusculo grupo={e.grupo} auxiliares={e.auxiliares} className="size-11" />
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm text-texto">
                    {e.nome}
                    {!e.pronto && <span className="ml-1.5 rounded bg-marca-100 px-1.5 py-0.5 text-2xs font-bold text-marca-700">seu</span>}
                  </b>
                  <span className="block text-2xs font-medium text-texto-3">
                    {GRUPOS[e.grupo]} · {EQUIPAMENTOS[e.equipamento] ?? 'Outro'}{feito ? ` · ${feito}× feito` : ''}
                  </span>
                  {e.dica && <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-texto-2">{e.dica}</span>}
                </span>
                <span className={cx('grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold [&_svg]:size-4',
                  vezes ? 'bg-verde-600 text-superficie' : 'bg-superficie-2 text-texto-2')}>
                  {vezes > 1 ? `${vezes}×` : <Icone nome={vezes ? 'check' : 'mais'} />}
                </span>
              </button>
            </li>
          );
        })}
        {!lista.length && (
          <li className="px-3 py-8 text-center text-sm text-texto-2">
            {escopo === 'recentes' && !temFiltro
              ? 'Os exercícios que você fizer vão aparecer aqui para achar num toque.'
              : escopo === 'favoritos' && !temFiltro
                ? 'Marque exercícios com estrela na Biblioteca para aparecerem aqui.'
                : 'Nenhum exercício bateu com esse filtro.'}
          </li>
        )}
      </ul>

      <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'mt-2 self-start')}
              onClick={() => abrirModal('exercicio', { nomeInicial: texto.trim(), aoCriar: escolher })}>
        <Icone nome="mais" />Não achou? Criar exercício{texto.trim() ? ` "${texto.trim()}"` : ''}
      </button>
    </Modal>
  );
}

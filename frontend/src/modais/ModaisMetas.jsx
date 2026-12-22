import { useEffect, useState } from 'react';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { estado } from '../lib/estado.js';
import { lerValor } from '../lib/formato.js';
import { hojeIso, diasEntre } from '../lib/datas.js';
import { btn, campo, campoRotulo, campoInput, campos2, cx, erro as classeErro } from '../estilos/classes.js';
import { Seletor } from '../componentes/Seletor.jsx';
import { Icone } from '../componentes/Icone.jsx';
import { Modal, modalInfo } from './Modal.jsx';
import {
  FORMATOS_META, HORIZONTES, FONTES, METRICAS, MOVIMENTOS, LIMITES_METAS, periodoDe, andarPeriodo, rotuloDoPeriodo, prazoDoPeriodo,
  acharMeta, criarMeta, salvarMeta, salvarResultado, salvarPrefsMetas, areasDaRoda, progressoDaMeta, ritmoDaMeta, fmtValor,
  unidadeDaFonte, descreverFonte, AREAS_RODA,
} from '../lib/metas.js';
import { listasDaConta, projetosDaConta } from '../lib/tarefas.js';
import { categoriasDe } from '../lib/categorias.js';
import { TIPOS_TREINO } from '../../../backend/src/compartilhado/treinos.js';
import { lerMaterias, nomesDasFontes } from '../paginas/metas/fontes.js';
import { abrirMeta } from '../paginas/metas/pecas.jsx';
import { fmtData, Tecla } from '../paginas/tarefas/pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Janelas de Metas: nova meta, atualizar o número, ligar uma fonte,
 *  ajustar, como foi calculado, áreas da roda e atalhos.
 * ------------------------------------------------------------------ */

const textoDoNumero = n => (n == null ? '' : String(n).replace('.', ','));
const numero = (texto) => { const n = lerValor(texto); return Number.isFinite(n) ? n : NaN; };

/** Botões lado a lado (escolha única). */
function Escolha({ valor, aoMudar, opcoes, colunas = opcoes.length, rotulo }) {
  return (
    <div className="grid gap-1 rounded-xl border border-borda bg-superficie-2 p-1" style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}
         role="radiogroup" aria-label={rotulo}>
      {opcoes.map(([v, r, dica]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => aoMudar(v)}
                className={cx('flex cursor-pointer flex-col items-start rounded-lg px-3 py-2 text-left transition-colors', valor === v ? 'bg-superficie shadow-opcao' : 'hover:bg-superficie/60')}>
          <span className="text-sm font-bold text-texto">{r}</span>
          {dica && <span className="text-2xs leading-snug text-texto-2">{dica}</span>}
        </button>
      ))}
    </div>
  );
}

/** Fichas que ligam e desligam (escolha múltipla). */
function Fichas({ opcoes, valor, aoMudar, vazio = 'Nada para escolher.' }) {
  if (!opcoes.length) return <p className="text-xs text-texto-3">{vazio}</p>;
  const alternar = v => aoMudar(valor.includes(v) ? valor.filter(x => x !== v) : [...valor, v]);
  return (
    <div className="flex flex-wrap gap-1.5">
      {opcoes.map(([v, r]) => (
        <button key={v} type="button" aria-pressed={valor.includes(v)} onClick={() => alternar(v)}
                className={cx('inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border px-2.75 py-1 text-xs font-semibold transition-colors',
                  valor.includes(v) ? 'border-marca-600 bg-marca-50 text-marca-800' : 'border-borda bg-superficie text-texto-2 hover:border-borda-forte')}>
          {valor.includes(v) && <Icone nome="check" className="size-3" />}<span className="truncate">{r}</span>
        </button>
      ))}
    </div>
  );
}

/** Horizonte + período (atual e os próximos) + prazo. */
function CamposHorizonte({ horizonte, periodo, prazo, aoMudar }) {
  const hoje = hojeIso();
  const periodos = horizonte === 'personalizado' ? [] : (() => {
    const atual = periodoDe(horizonte, hoje);
    const lista = [-1, 0, 1, 2, 3].map(n => andarPeriodo(horizonte, atual, n));
    return periodo && !lista.includes(periodo) ? [periodo, ...lista] : lista;
  })();
  return (
    <div className={campos2}>
      <label className={campo}>
        <span className={campoRotulo}>Horizonte</span>
        <Seletor tamanho="campo" value={horizonte}
                 onChange={(e) => { const h = e.target.value; aoMudar({ horizonte: h, periodo: h === 'personalizado' ? null : periodoDe(h, hoje) }); }}>
          {Object.entries(HORIZONTES).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </Seletor>
      </label>
      {horizonte !== 'personalizado' ? (
        <label className={campo}>
          <span className={campoRotulo}>Período</span>
          <Seletor tamanho="campo" value={periodo ?? ''} onChange={e => aoMudar({ periodo: e.target.value })}>
            {periodos.map(p => <option key={p} value={p}>{rotuloDoPeriodo(horizonte, p)}</option>)}
          </Seletor>
        </label>
      ) : <span className="max-sm:hidden" />}
      <label className={cx(campo, 'sm:col-span-2')}>
        <span className={campoRotulo}>Prazo <small>{!prazo && periodo ? `(sem data, vale ${fmtData(prazoDoPeriodo(horizonte, periodo))})` : '(opcional)'}</small></span>
        <input type="date" className={campoInput()} value={prazo ?? ''} onChange={e => aoMudar({ prazo: e.target.value || null })} />
      </label>
    </div>
  );
}

function CampoArea({ valor, aoMudar }) {
  return (
    <label className={campo}>
      <span className={campoRotulo}>Área da vida <small>(opcional)</small></span>
      <Seletor tamanho="campo" value={valor ?? ''} onChange={e => aoMudar(e.target.value || null)}>
        <option value="">Sem área</option>
        {areasDaRoda().map(a => <option key={a.chave} value={a.chave}>{a.nome}</option>)}
      </Seletor>
    </label>
  );
}

const PERGUNTAS_SMART = [
  ['especifica', 'O que exatamente você quer?', 'Ex.: terminar 12 livros de ficção, um por mês.'],
  ['atingivel', 'Por que é possível com o que você tem hoje?', 'Ex.: leio 20 minutos antes de dormir.'],
  ['relevante', 'Por que isso importa para você?', 'Ex.: quero menos tela à noite.'],
];

function CamposSmart({ smart, aoMudar }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-borda p-3">
      {PERGUNTAS_SMART.map(([k, pergunta, dica]) => (
        <label key={k} className={campo}>
          <span className={campoRotulo}>{pergunta}</span>
          <textarea rows={2} maxLength={800} className={cx(campoInput(), 'h-auto py-2.5')} placeholder={dica}
                    value={smart[k] ?? ''} onChange={e => aoMudar({ ...smart, [k]: e.target.value })} />
        </label>
      ))}
      <p className="text-2xs text-texto-3">Mensurável e com prazo: o alvo e o prazo da meta respondem as outras duas.</p>
    </div>
  );
}

/* ---------- Nova meta ---------- */

export function ModalNovaMeta({ id, padrao = {} }) {
  const formatoInicial = padrao.formato ?? estado.prefsMetas?.formato_padrao ?? 'personalizado';
  const [f, setF] = useState({
    titulo: padrao.titulo ?? '',
    formato: formatoInicial,
    contexto: padrao.contexto ?? 'vida',
    alvo: textoDoNumero(padrao.alvo),
    unidade: padrao.unidade ?? '',
    dinheiro: !!padrao.dinheiro,
    smart: {},
    resultados: [{ titulo: '', alvo: '', unidade: '' }, { titulo: '', alvo: '', unidade: '' }],
    atual: '',
    horizonte: padrao.horizonte ?? 'personalizado',
    periodo: padrao.periodo ?? (padrao.horizonte ? periodoDe(padrao.horizonte, hojeIso()) : null),
    prazo: padrao.prazo ?? null,
    area: padrao.area ?? null,
    descricao: '',
  });
  const [mais, setMais] = useState(!!(padrao.horizonte || padrao.area || padrao.prazo));
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const mudar = campos => setF(x => ({ ...x, ...campos }));
  const okr = f.formato === 'okr';
  const abertas = estado.metas.filter(m => ['ativa', 'pausada'].includes(m.estado)).length;

  async function enviar() {
    const titulo = f.titulo.replace(/\s+/g, ' ').trim();
    if (!titulo) { setFalha(okr ? 'Escreva o objetivo.' : 'Dê um nome para a meta.'); return; }
    const corpo = {
      titulo: titulo.slice(0, 120), formato: f.formato, contexto: f.contexto, horizonte: f.horizonte,
      ...(f.periodo && { periodo: f.periodo }), ...(f.prazo && { prazo: f.prazo }),
      ...(f.contexto === 'vida' && f.area && { area: f.area }), ...(f.descricao.trim() && { descricao: f.descricao.trim() }),
    };
    if (okr) {
      const resultados = f.resultados.filter(r => r.titulo.trim() || r.alvo.trim());
      if (resultados.length < LIMITES_METAS.resultadosMin) { setFalha(`Um OKR tem de ${LIMITES_METAS.resultadosMin} a ${LIMITES_METAS.resultadosMax} resultados-chave.`); return; }
      const ruim = resultados.find(r => !(numero(r.alvo) > 0));
      if (ruim) { setFalha('Cada resultado-chave precisa de um número maior que zero.'); return; }
      corpo.resultados = resultados.map(r => ({ titulo: r.titulo.trim() || null, alvo: numero(r.alvo), unidade: r.unidade.trim() || null }));
    } else {
      const alvo = numero(f.alvo);
      if (!(alvo > 0)) { setFalha('Diga o alvo: o número que fecha a meta.'); return; }
      corpo.alvo = alvo;
      corpo.dinheiro = f.dinheiro;
      if (!f.dinheiro && f.unidade.trim()) corpo.unidade = f.unidade.trim().slice(0, 30);
      if (f.atual.trim()) {
        const atual = numero(f.atual);
        if (!(atual >= 0)) { setFalha('O número de partida precisa ser zero ou mais.'); return; }
        corpo.atual = atual;
      }
      if (f.formato === 'smart') {
        const smart = Object.fromEntries(Object.entries(f.smart).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
        if (Object.keys(smart).length) corpo.smart = smart;
      }
    }
    setEnviando(true);
    setFalha('');
    try {
      const meta = await criarMeta(corpo);
      fecharModal(id);
      abrirMeta(meta.id);
    } catch (erro) {
      setFalha(traduzirErro(erro));
      setEnviando(false);
    }
  }

  const mudarResultado = (i, campos) => mudar({ resultados: f.resultados.map((r, j) => (j === i ? { ...r, ...campos } : r)) });

  return (
    <Modal id={id} titulo="Nova meta" tamanho="larga" aoEnviar={enviar}
           rodape={<>
             <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
             <button type="submit" className={btn('primario')} disabled={enviando}>{enviando ? 'Criando…' : 'Criar meta'}</button>
           </>}>
      <Escolha rotulo="Formato" valor={f.formato} aoMudar={v => mudar({ formato: v })}
               opcoes={Object.entries(FORMATOS_META).map(([v, x]) => [v, x.rotulo])} />
      <p className="-mt-2 text-xs text-texto-2">{FORMATOS_META[f.formato].frase}</p>

      <label className={campo}>
        <span className={campoRotulo}>{okr ? 'Objetivo' : 'Meta'}</span>
        <input className={campoInput()} value={f.titulo} maxLength={120} onChange={e => mudar({ titulo: e.target.value })}
               placeholder={okr ? 'Ex.: Ter mais fôlego' : 'Ex.: Ler 12 livros'} />
      </label>

      {!okr && (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <label className={campo}>
            <span className={campoRotulo}>Alvo</span>
            <input className={cx(campoInput(), 'tabular-nums')} inputMode="decimal" value={f.alvo} onChange={e => mudar({ alvo: e.target.value })}
                   placeholder={f.dinheiro ? 'R$ 10.000' : '12'} />
          </label>
          {!f.dinheiro ? (
            <label className={campo}>
              <span className={campoRotulo}>Unidade <small>(opcional)</small></span>
              <input className={campoInput()} value={f.unidade} maxLength={30} onChange={e => mudar({ unidade: e.target.value })} placeholder="livros, km, vezes" />
            </label>
          ) : <span className="max-sm:hidden" />}
          <label className="flex cursor-pointer items-center gap-2 text-sm text-texto-2 sm:col-span-2">
            <input type="checkbox" className="size-4 accent-marca-600" checked={f.dinheiro} onChange={e => mudar({ dinheiro: e.target.checked })} />
            É dinheiro (mostra em R$)
          </label>
        </div>
      )}

      {f.formato === 'smart' && <CamposSmart smart={f.smart} aoMudar={smart => mudar({ smart })} />}

      {okr && (
        <div className="flex flex-col gap-2">
          <span className={campoRotulo}>Resultados-chave <small>(de {LIMITES_METAS.resultadosMin} a {LIMITES_METAS.resultadosMax}: o número que mostra que chegou)</small></span>
          {f.resultados.map((r, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_5rem_6rem_auto] items-center gap-2 max-sm:grid-cols-[minmax(0,1fr)_4.5rem_auto]">
              <input className={cx(campoInput(), 'h-10')} value={r.titulo} maxLength={120} placeholder={i === 0 ? 'Ex.: Correr 50 km' : 'Resultado-chave'}
                     onChange={e => mudarResultado(i, { titulo: e.target.value })} aria-label={`Resultado-chave ${i + 1}`} />
              <input className={cx(campoInput(), 'h-10 px-2.5 tabular-nums')} inputMode="decimal" value={r.alvo} placeholder="Alvo"
                     onChange={e => mudarResultado(i, { alvo: e.target.value })} aria-label={`Alvo do resultado-chave ${i + 1}`} />
              <input className={cx(campoInput(), 'h-10 px-2.5 max-sm:hidden')} value={r.unidade} maxLength={30} placeholder="Unidade"
                     onChange={e => mudarResultado(i, { unidade: e.target.value })} aria-label={`Unidade do resultado-chave ${i + 1}`} />
              <button type="button" disabled={f.resultados.length <= LIMITES_METAS.resultadosMin} aria-label={`Tirar o resultado-chave ${i + 1}`}
                      onClick={() => mudar({ resultados: f.resultados.filter((_, j) => j !== i) })}
                      className="grid size-9 cursor-pointer place-items-center rounded-lg text-texto-3 hover:bg-superficie-2 hover:text-vermelho-600 disabled:cursor-default disabled:opacity-30">
                <Icone nome="fechar" className="size-4" />
              </button>
            </div>
          ))}
          {f.resultados.length < LIMITES_METAS.resultadosMax && (
            <button type="button" onClick={() => mudar({ resultados: [...f.resultados, { titulo: '', alvo: '', unidade: '' }] })}
                    className="flex cursor-pointer items-center gap-1.5 self-start rounded-lg px-2 py-1 text-sm font-semibold text-marca-700 hover:bg-marca-50">
              <Icone nome="mais" className="size-4" />Resultado-chave
            </button>
          )}
        </div>
      )}

      <div className={campo}>
        <span className={campoRotulo}>Onde</span>
        <Escolha rotulo="Onde" valor={f.contexto} aoMudar={v => mudar({ contexto: v })} opcoes={[['vida', 'Vida'], ['trabalho', 'Trabalho']]} />
      </div>

      <button type="button" onClick={() => setMais(x => !x)} aria-expanded={mais}
              className="flex cursor-pointer items-center gap-1.5 self-start text-sm font-semibold text-texto-2 hover:text-texto">
        <Icone nome="chev-baixo" className={cx('size-4 transition-transform', !mais && '-rotate-90')} />Mais opções
      </button>
      {mais && (
        <div className="flex flex-col gap-3">
          <CamposHorizonte horizonte={f.horizonte} periodo={f.periodo} prazo={f.prazo} aoMudar={mudar} />
          <div className={campos2}>
            {!okr && (
              <label className={campo}>
                <span className={campoRotulo}>Começa em <small>(se já andou)</small></span>
                <input className={cx(campoInput(), 'tabular-nums')} inputMode="decimal" value={f.atual} onChange={e => mudar({ atual: e.target.value })} placeholder="0" />
              </label>
            )}
            {f.contexto === 'vida' && <CampoArea valor={f.area} aoMudar={area => mudar({ area })} />}
          </div>
          <label className={campo}>
            <span className={campoRotulo}>Descrição <small>(opcional)</small></span>
            <textarea rows={3} maxLength={5000} className={cx(campoInput(), 'h-auto py-2.5')} value={f.descricao}
                      onChange={e => mudar({ descricao: e.target.value })} placeholder="Por que esta meta importa? O plano?" />
          </label>
        </div>
      )}

      {abertas >= LIMITES_METAS.abertas && <p className={modalInfo}>Você tem {abertas} metas abertas, o máximo. Conclua ou arquive uma para abrir vaga.</p>}
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

/* ---------- Atualizar o número ---------- */

export function ModalAtualizarMeta({ id, metaId, resultadoId = null }) {
  const meta = acharMeta(metaId);
  const item = resultadoId ? meta?.resultados?.find(r => r.id === resultadoId) : meta;
  const [modo, setModo] = useState('total');
  const [texto, setTexto] = useState('');
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  if (!meta || !item) return <Modal id={id} titulo="Atualizar"><p className="pb-4 text-sm text-texto-2">Esta meta não existe mais.</p></Modal>;

  const opcoes = { dinheiro: item.dinheiro, unidade: item.unidade };
  const valor = numero(texto);
  const novo = Number.isFinite(valor) ? (modo === 'somar' ? item.atual + valor : valor) : null;
  const pctNovo = novo != null ? Math.min(100, Math.round((Math.max(0, novo) / item.alvo) * 100)) : null;

  async function enviar() {
    if (novo == null) { setFalha('Escreva um número.'); return; }
    if (novo < 0) { setFalha('O número não pode ficar abaixo de zero.'); return; }
    setEnviando(true);
    try {
      const final = Math.round(novo * 100) / 100;
      if (resultadoId) await salvarResultado(metaId, resultadoId, { atual: final });
      else await salvarMeta(metaId, { atual: final });
      fecharModal(id);
      if (final >= item.alvo && item.atual < item.alvo) toast(resultadoId ? 'Resultado-chave no alvo!' : 'Alvo alcançado! Dá para concluir a meta.');
    } catch (erro) { setFalha(traduzirErro(erro)); setEnviando(false); }
  }

  return (
    <Modal id={id} titulo="Atualizar o número" subtitulo={resultadoId ? item.titulo ?? meta.titulo : meta.titulo} tamanho="estreita" aoEnviar={enviar}
           rodape={<>
             <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
             <button type="submit" className={btn('primario')} disabled={enviando}>Salvar</button>
           </>}>
      <p className="text-sm text-texto-2">Agora: <b className="text-texto tabular-nums">{fmtValor(item.atual, { dinheiro: item.dinheiro })}</b> de {fmtValor(item.alvo, opcoes)}</p>
      <Escolha rotulo="Como" valor={modo} aoMudar={setModo} opcoes={[['total', 'Novo total'], ['somar', 'Somar']]} />
      <label className={campo}>
        <span className={campoRotulo}>{modo === 'somar' ? 'Quanto somar' : 'Quanto tem agora'}{!item.dinheiro && item.unidade && <small> ({item.unidade})</small>}</span>
        <input autoFocus className={cx(campoInput(), 'text-lg tabular-nums')} inputMode="decimal" value={texto} onChange={e => setTexto(e.target.value)} />
      </label>
      {novo != null && novo >= 0 && <p className="text-sm text-texto-2">Fica <b className="text-texto tabular-nums">{fmtValor(novo, opcoes)}</b> · {pctNovo}%</p>}
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

/* ---------- Ligar a uma fonte ---------- */

const ICONE_FONTE = { tarefas: 'tarefas', treinos: 'haltere', estudos: 'capelo', financas: 'carteira' };

export function ModalFonteMeta({ id, metaId, resultadoId = null }) {
  const meta = acharMeta(metaId);
  const item = resultadoId ? meta?.resultados?.find(r => r.id === resultadoId) : meta;
  const atual = item?.fonte ?? null;
  const [tipo, setTipo] = useState(atual?.tipo ?? 'treinos');
  const [metrica, setMetrica] = useState(atual?.metrica ?? null);
  const [filtros, setFiltros] = useState({
    listas: atual?.listas ?? [], projetos: atual?.projetos ?? [], tipos: atual?.tipos ?? [], materias: atual?.materias ?? [],
    categorias: atual?.categorias ?? [],
  });
  const [movimento, setMovimento] = useState(atual?.movimento ?? 'saida');
  const [espaco, setEspaco] = useState(atual?.espaco ?? (estado.contexto === 'empresa' ? 'empresa' : 'pessoal'));
  const [materias, setMaterias] = useState(null);
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (tipo !== 'estudos' || materias) return;
    lerMaterias().then(setMaterias).catch(() => setMaterias([]));
  }, [tipo, materias]);

  if (!meta || !item) return <Modal id={id} titulo="Ligar a uma fonte"><p className="pb-4 text-sm text-texto-2">Esta meta não existe mais.</p></Modal>;

  const metricas = Object.entries(METRICAS[tipo]);
  const metricaFinal = METRICAS[tipo][metrica] ? metrica : metricas[0][0];
  const mudarFiltro = (k, v) => setFiltros(x => ({ ...x, [k]: v }));
  const trocarTipo = (t) => { setTipo(t); setMetrica(null); };

  async function enviar() {
    const fonte = { tipo, metrica: metricaFinal };
    if (tipo === 'tarefas') Object.assign(fonte, { listas: filtros.listas, projetos: filtros.projetos });
    if (tipo === 'treinos') fonte.tipos = filtros.tipos;
    if (tipo === 'estudos') fonte.materias = filtros.materias;
    if (tipo === 'financas') Object.assign(fonte, { movimento, espaco, categorias: filtros.categorias });
    setEnviando(true);
    try {
      const extra = tipo === 'financas' ? { dinheiro: true } : {};
      if (resultadoId) await salvarResultado(metaId, resultadoId, { fonte, ...extra });
      else await salvarMeta(metaId, { fonte, ...extra });
      fecharModal(id);
      toast('Fonte ligada. O número agora anda sozinho.');
    } catch (erro) { setFalha(traduzirErro(erro)); setEnviando(false); }
  }

  return (
    <Modal id={id} titulo={atual ? 'Trocar a fonte' : 'Ligar a uma fonte'} subtitulo={resultadoId ? item.titulo ?? meta.titulo : meta.titulo} aoEnviar={enviar}
           rodape={<>
             <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
             <button type="submit" className={btn('primario')} disabled={enviando}>{atual ? 'Trocar' : 'Ligar'}</button>
           </>}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Fonte">
        {Object.entries(FONTES).map(([t, x]) => (
          <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => trocarTipo(t)}
                  className={cx('flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-sm font-semibold transition-colors',
                    tipo === t ? 'border-marca-600 bg-marca-50 text-marca-800' : 'border-borda text-texto-2 hover:border-borda-forte hover:text-texto')}>
            <Icone nome={ICONE_FONTE[t]} className="size-5" />{x.rotulo}
          </button>
        ))}
      </div>

      {metricas.length > 1 && (
        <div className={campo}>
          <span className={campoRotulo}>O que contar</span>
          <Escolha rotulo="O que contar" valor={metricaFinal} aoMudar={setMetrica}
                   opcoes={metricas.map(([v, r]) => [v, r.charAt(0).toUpperCase() + r.slice(1)])} />
        </div>
      )}

      {tipo === 'tarefas' && <>
        <div className={campo}>
          <span className={campoRotulo}>Só destas listas <small>(nenhuma = todas)</small></span>
          <Fichas opcoes={listasDaConta().map(l => [l.id, `${l.chave} · ${l.nome}`])} valor={filtros.listas} aoMudar={v => mudarFiltro('listas', v)} vazio="Você ainda não tem listas." />
        </div>
        {projetosDaConta().length > 0 && (
          <div className={campo}>
            <span className={campoRotulo}>Ou destes projetos</span>
            <Fichas opcoes={projetosDaConta().map(p => [p.id, p.nome])} valor={filtros.projetos} aoMudar={v => mudarFiltro('projetos', v)} />
          </div>
        )}
      </>}
      {tipo === 'treinos' && (
        <div className={campo}>
          <span className={campoRotulo}>Só estes tipos <small>(nenhum = todos)</small></span>
          <Fichas opcoes={Object.entries(TIPOS_TREINO)} valor={filtros.tipos} aoMudar={v => mudarFiltro('tipos', v)} />
        </div>
      )}
      {tipo === 'estudos' && (
        <div className={campo}>
          <span className={campoRotulo}>Só estas matérias <small>(nenhuma = todas)</small></span>
          {materias ? <Fichas opcoes={materias.map(m => [m.id, m.nome])} valor={filtros.materias} aoMudar={v => mudarFiltro('materias', v)} vazio="Você ainda não tem matérias." />
            : <p className="text-xs text-texto-3">Carregando matérias…</p>}
        </div>
      )}
      {tipo === 'financas' && <>
        <div className={campos2}>
          <div className={campo}>
            <span className={campoRotulo}>Somar</span>
            <Escolha rotulo="Somar" valor={movimento} aoMudar={(v) => { setMovimento(v); mudarFiltro('categorias', []); }}
                     opcoes={Object.entries(MOVIMENTOS)} />
          </div>
          <div className={campo}>
            <span className={campoRotulo}>De qual espaço</span>
            <Escolha rotulo="Espaço" valor={espaco} aoMudar={(v) => { setEspaco(v); mudarFiltro('categorias', []); }}
                     opcoes={[['pessoal', 'Pessoal'], ['empresa', 'Empresa']]} />
          </div>
        </div>
        <div className={campo}>
          <span className={campoRotulo}>Só estas categorias <small>(nenhuma = todas)</small></span>
          <Fichas opcoes={categoriasDe(espaco, movimento).map(c => [c.id, c.rotulo])} valor={filtros.categorias} aoMudar={v => mudarFiltro('categorias', v)} />
        </div>
      </>}

      <p className={modalInfo}>
        <span>Conta {FONTES[tipo].frase} desde <b>{fmtData(meta.inicio)}</b>, o início da meta{tipo === 'financas' ? ', só o que já foi pago ou recebido' : ''}.</span>
        <span>Enquanto a fonte estiver ligada, o número não é editado à mão. Ao desligar, ele fica onde estiver.</span>
      </p>
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

/* ---------- Ajustar ---------- */

export function ModalAjustarMeta({ id, metaId }) {
  const meta = acharMeta(metaId);
  const [f, setF] = useState(() => (meta ? {
    titulo: meta.titulo, contexto: meta.contexto, formato: meta.formato, alvo: textoDoNumero(meta.alvo), unidade: meta.unidade ?? '',
    dinheiro: meta.dinheiro, smart: meta.smart ?? {}, horizonte: meta.horizonte, periodo: meta.periodo, prazo: meta.prazo,
    inicio: meta.inicio, area: meta.area, descricao: meta.descricao ?? '',
  } : null));
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  if (!meta || !f) return <Modal id={id} titulo="Ajustar a meta"><p className="pb-4 text-sm text-texto-2">Esta meta não existe mais.</p></Modal>;
  const mudar = campos => setF(x => ({ ...x, ...campos }));
  const okr = meta.formato === 'okr';

  async function enviar() {
    const titulo = f.titulo.replace(/\s+/g, ' ').trim();
    if (!titulo) { setFalha('Dê um nome para a meta.'); return; }
    if (!f.inicio) { setFalha('Diga quando a meta começou.'); return; }
    const mudancas = {};
    const se = (campo, valor) => { if (JSON.stringify(valor) !== JSON.stringify(meta[campo] ?? null)) mudancas[campo] = valor; };
    se('titulo', titulo.slice(0, 120));
    se('contexto', f.contexto);
    if (!okr) {
      const alvo = numero(f.alvo);
      if (!(alvo > 0)) { setFalha('O alvo precisa ser maior que zero.'); return; }
      se('alvo', alvo);
      se('dinheiro', f.dinheiro);
      se('unidade', f.dinheiro ? null : (f.unidade.trim() || null));
      se('formato', f.formato);
      if (f.formato === 'smart') {
        const smart = Object.fromEntries(Object.entries(f.smart).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v));
        se('smart', Object.keys(smart).length ? smart : null);
      }
    }
    if (f.horizonte !== meta.horizonte || f.periodo !== meta.periodo) Object.assign(mudancas, { horizonte: f.horizonte, periodo: f.periodo });
    se('prazo', f.prazo || null);
    se('inicio', f.inicio);
    if (f.contexto === 'vida') se('area', f.area || null);
    se('descricao', f.descricao.trim() || null);
    if (!Object.keys(mudancas).length) { fecharModal(id); return; }
    setEnviando(true);
    try {
      await salvarMeta(metaId, mudancas);
      fecharModal(id);
    } catch (erro) { setFalha(traduzirErro(erro)); setEnviando(false); }
  }

  return (
    <Modal id={id} titulo="Ajustar a meta" tamanho="larga" aoEnviar={enviar}
           rodape={<>
             <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
             <button type="submit" className={btn('primario')} disabled={enviando}>Salvar</button>
           </>}>
      <label className={campo}>
        <span className={campoRotulo}>{okr ? 'Objetivo' : 'Meta'}</span>
        <input className={campoInput()} value={f.titulo} maxLength={120} onChange={e => mudar({ titulo: e.target.value })} />
      </label>
      {!okr && <>
        <div className={campo}>
          <span className={campoRotulo}>Formato</span>
          <Escolha rotulo="Formato" valor={f.formato} aoMudar={v => mudar({ formato: v })}
                   opcoes={[['personalizado', 'Personalizado'], ['smart', 'SMART']]} />
        </div>
        <div className={campos2}>
          <label className={campo}>
            <span className={campoRotulo}>Alvo</span>
            <input className={cx(campoInput(), 'tabular-nums')} inputMode="decimal" value={f.alvo} onChange={e => mudar({ alvo: e.target.value })} />
          </label>
          {!f.dinheiro ? (
            <label className={campo}>
              <span className={campoRotulo}>Unidade</span>
              <input className={campoInput()} value={f.unidade} maxLength={30} onChange={e => mudar({ unidade: e.target.value })} placeholder={unidadeDaFonte(meta.fonte) ?? 'livros, km, vezes'} />
            </label>
          ) : <span className="max-sm:hidden" />}
          <label className="flex cursor-pointer items-center gap-2 text-sm text-texto-2 sm:col-span-2">
            <input type="checkbox" className="size-4 accent-marca-600" checked={f.dinheiro} onChange={e => mudar({ dinheiro: e.target.checked })} />
            É dinheiro (mostra em R$)
          </label>
        </div>
        {f.formato === 'smart' && <CamposSmart smart={f.smart} aoMudar={smart => mudar({ smart })} />}
      </>}
      {okr && <p className={modalInfo}>Os resultados-chave se ajustam na própria meta: cada um tem o menu ··· ao lado.</p>}
      <div className={campo}>
        <span className={campoRotulo}>Onde</span>
        <Escolha rotulo="Onde" valor={f.contexto} aoMudar={v => mudar({ contexto: v })} opcoes={[['vida', 'Vida'], ['trabalho', 'Trabalho']]} />
      </div>
      <CamposHorizonte horizonte={f.horizonte} periodo={f.periodo} prazo={f.prazo} aoMudar={mudar} />
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Começou em <small>{meta.fonte || meta.resultados?.some(r => r.fonte) ? '(a fonte conta daqui)' : ''}</small></span>
          <input type="date" className={campoInput()} value={f.inicio ?? ''} onChange={e => mudar({ inicio: e.target.value })} />
        </label>
        {f.contexto === 'vida' && <CampoArea valor={f.area} aoMudar={area => mudar({ area })} />}
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Descrição</span>
        <textarea rows={3} maxLength={5000} className={cx(campoInput(), 'h-auto py-2.5')} value={f.descricao} onChange={e => mudar({ descricao: e.target.value })} />
      </label>
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

/* ---------- Como foi calculado ---------- */

const COMO_FONTE = {
  tarefas: 'conta as tarefas marcadas como feitas (as da lixeira não contam)',
  treinos: { sessoes: 'conta os treinos registrados', minutos: 'soma os minutos dos treinos registrados', km: 'soma os quilômetros dos treinos registrados' },
  estudos: { minutos: 'soma os minutos das sessões de estudo', horas: 'soma o tempo das sessões de estudo, em horas', sessoes: 'conta as sessões de estudo' },
  financas: 'soma os lançamentos já pagos ou recebidos',
};

function fraseDaFonte(fonte, nomes) {
  const base = typeof COMO_FONTE[fonte.tipo] === 'string' ? COMO_FONTE[fonte.tipo] : COMO_FONTE[fonte.tipo][fonte.metrica];
  return `${base} (${descreverFonte(fonte, nomes)})`;
}

export function ModalComoCalculado({ id, metaId }) {
  const meta = acharMeta(metaId);
  if (!meta) return <Modal id={id} titulo="Como foi calculado"><p className="pb-4 text-sm text-texto-2">Esta meta não existe mais.</p></Modal>;
  const nomes = nomesDasFontes();
  const pct = progressoDaMeta(meta);
  const ritmo = ritmoDaMeta(meta);
  const hoje = hojeIso();
  const opcoes = { dinheiro: meta.dinheiro, unidade: meta.unidade ?? unidadeDaFonte(meta.fonte) };
  return (
    <Modal id={id} titulo="Como foi calculado" subtitulo={meta.titulo}
           rodape={<button type="button" className={btn('primario')} onClick={() => fecharModal(id)}>Entendi</button>}>
      {meta.formato === 'okr' ? (
        <div className="flex flex-col gap-2 text-sm text-texto-2">
          <p>Num OKR, o progresso é a <b className="text-texto">média dos resultados-chave</b>, cada um contando no máximo 100%:</p>
          <ul className="flex flex-col gap-1 rounded-xl bg-superficie-2 px-3.5 py-3">
            {(meta.resultados ?? []).map(r => (
              <li key={r.id} className="flex justify-between gap-3">
                <span className="truncate">{r.titulo ?? fmtValor(r.alvo, r)}</span>
                <b className="shrink-0 text-texto tabular-nums">{Math.min(100, Math.round((r.atual / r.alvo) * 100))}%</b>
              </li>
            ))}
            <li className="mt-1 flex justify-between border-t border-borda pt-1.5"><span>Média</span><b className="text-texto tabular-nums">{pct}%</b></li>
          </ul>
          {(meta.resultados ?? []).filter(r => r.fonte).map(r => (
            <p key={r.id}>“{r.titulo ?? 'Resultado-chave'}” {fraseDaFonte(r.fonte, nomes)}, desde {fmtData(meta.inicio)}.</p>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2 text-sm text-texto-2">
          <p>
            {meta.fonte
              ? <>O número {fraseDaFonte(meta.fonte, nomes)}, de <b className="text-texto">{fmtData(meta.inicio)}</b> até {['concluida', 'arquivada'].includes(meta.estado) ? 'o dia em que a meta fechou' : 'hoje'}. Ele anda sozinho quando você registra.</>
              : <>Você atualiza o número à mão, no botão “Atualizar o número”.</>}
          </p>
          <p className="rounded-xl bg-superficie-2 px-3.5 py-3 tabular-nums">
            {fmtValor(meta.atual, { dinheiro: meta.dinheiro })} ÷ {fmtValor(meta.alvo, opcoes)} = <b className="text-texto">{pct}%</b>{meta.atual > meta.alvo && ' (passou do alvo: conta 100%)'}
          </p>
        </div>
      )}
      <div className="flex flex-col gap-1 border-t border-borda/70 pt-3 text-sm text-texto-2">
        <p className="font-semibold text-texto">Ritmo: {ritmo.texto.toLowerCase()}</p>
        {ritmo.esperado != null && meta.prazo && hoje <= meta.prazo && ritmo.tom !== 'feita' ? (
          <p>Do início ({fmtData(meta.inicio)}) ao prazo ({fmtData(meta.prazo)}) são {diasEntre(meta.inicio, meta.prazo) + 1} dias. Num ritmo constante, hoje você estaria em {ritmo.esperado}%. Até 10 pontos de diferença, para mais ou para menos, conta como no ritmo.</p>
        ) : !meta.prazo ? <p>Sem prazo, não há ritmo para comparar. Tudo bem: o prazo é opcional.</p>
          : ritmo.tom === 'passou' ? <p>O prazo foi {fmtData(meta.prazo)}. Dá para escolher outro em “Ajustar a meta”, sem perder nada.</p>
            : <p>O alvo já foi alcançado.</p>}
      </div>
    </Modal>
  );
}

/* ---------- Áreas da roda ---------- */

export function ModalAreasRoda({ id }) {
  const [areas, setAreas] = useState(() => areasDaRoda(estado.prefsMetas, { escondidas: true }).map(a => ({
    ...a, nome: estado.prefsMetas?.areas?.[a.chave]?.nome ?? '',
  })));
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const mudar = (chave, campos) => setAreas(lista => lista.map(a => (a.chave === chave ? { ...a, ...campos } : a)));

  async function enviar() {
    if (areas.every(a => a.oculta)) { setFalha('Deixe pelo menos uma área aparecendo.'); return; }
    setEnviando(true);
    try {
      await salvarPrefsMetas({ areas: Object.fromEntries(areas.map(a => [a.chave, { nome: a.nome.trim() || null, oculta: a.oculta }])) });
      fecharModal(id);
    } catch (erro) { setFalha(traduzirErro(erro)); setEnviando(false); }
  }

  return (
    <Modal id={id} titulo="Áreas da roda" subtitulo="Dê o nome que fizer sentido e esconda o que não usa." aoEnviar={enviar}
           rodape={<>
             <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
             <button type="submit" className={btn('primario')} disabled={enviando}>Salvar</button>
           </>}>
      <ul className="flex flex-col gap-2">
        {areas.map(a => (
          <li key={a.chave} className="flex items-center gap-2">
            <input className={cx(campoInput(), 'h-10', a.oculta && 'opacity-50')} value={a.nome} maxLength={40} placeholder={AREAS_RODA[a.chave]}
                   onChange={e => mudar(a.chave, { nome: e.target.value })} aria-label={`Nome de ${AREAS_RODA[a.chave]}`} />
            <button type="button" onClick={() => mudar(a.chave, { oculta: !a.oculta })} aria-pressed={!a.oculta}
                    aria-label={a.oculta ? `Mostrar ${AREAS_RODA[a.chave]}` : `Esconder ${AREAS_RODA[a.chave]}`} title={a.oculta ? 'Escondida' : 'Aparecendo'}
                    className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg border border-borda text-texto-2 hover:text-texto">
              <Icone nome={a.oculta ? 'olho-fechado' : 'olho'} className="size-4.5" />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-2xs text-texto-3">Esconder não apaga notas nem metas: a área só some da roda e dos filtros.</p>
      <p className={classeErro} role="alert">{falha}</p>
    </Modal>
  );
}

/* ---------- Atalhos ---------- */

export function ModalAtalhosMetas({ id, lista = [] }) {
  return (
    <Modal id={id} titulo="Atalhos de Metas" tamanho="estreita"
           rodape={<button type="button" className={btn('primario')} onClick={() => fecharModal(id)}>Fechar</button>}>
      <ul className="flex flex-col gap-1.5">
        {lista.map(([k, r]) => (
          <li key={k} className="flex items-center justify-between gap-3 text-sm text-texto-2">{r}<Tecla>{k}</Tecla></li>
        ))}
      </ul>
      {estado.prefsMetas?.atalhos === false && <p className={modalInfo}>Os atalhos estão desligados em Ajustes → Finanças.</p>}
    </Modal>
  );
}

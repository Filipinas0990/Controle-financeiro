import { useMemo, useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { treinos, criarPrograma, salvarPreferencias, NOMES_DIAS, TIPOS_TREINO } from '../lib/treinos.js';
import { montarPrograma, semanasAteAProva, MODALIDADES_PROGRAMA } from '../lib/plano-treino.js';
import { GRUPOS, MUSCULOS_DO_MAPA, NIVEIS, OBJETIVOS } from '../../../backend/src/compartilhado/treinos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { dataLonga, hojeIso } from '../lib/datas.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Escolhas, fmtDuracao, lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: novo programa, em três passos
 *
 *  1. Perfil (objetivo, nível, dias por semana, regiões a poupar):
 *     opcional, já vem preenchido com o que a conta tem.
 *  2. O programa: musculação, corrida ou os dois; dias, início, duração
 *     ou prova, e as fichas que vão se alternar.
 *  3. Prévia das primeiras semanas e criar.
 * ------------------------------------------------------------------ */

const DIAS_PADRAO = { 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 7] };
const DISTANCIAS = [[5, '5 km'], [10, '10 km'], [21.1, '21 km'], [42.2, '42 km']];
const SEMANAS = [[2, '2'], [4, '4'], [6, '6'], [8, '8'], [12, '12']];
const PASSOS = ['Perfil', 'Programa', 'Prévia'];

export function ModalPrograma({ id }) {
  const { preferencias: p, fichas } = useLoja(treinos);
  const [passo, setPasso] = useState(0);
  const [perfil, setPerfil] = useState({ objetivo: p.objetivo, nivel: p.nivel, dias_semana: p.dias_semana, poupar: p.poupar ?? [] });
  const [modalidade, setModalidade] = useState(p.objetivo === 'corrida' ? 'corrida' : 'forca');
  const [dias, setDias] = useState(DIAS_PADRAO[p.dias_semana ?? 3]);
  const [inicio, setInicio] = useState(hojeIso());
  const [semanas, setSemanas] = useState(4);
  const [temProva, setTemProva] = useState(false);
  const [prova, setProva] = useState({ data: '', km: 10, nome: '' });
  const [escolhidas, setEscolhidas] = useState([]);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const mudarPerfil = campo => valor => setPerfil(x => ({ ...x, [campo]: valor }));
  const comCorrida = modalidade !== 'forca';
  const comForca = modalidade !== 'corrida';
  const provaValida = comCorrida && temProva && prova.data && prova.data > inicio;
  const totalSemanas = provaValida ? semanasAteAProva(inicio, prova.data) : semanas;
  const nomePadrao = provaValida ? `Rumo aos ${String(prova.km).replace('.', ',')} km`
    : `${MODALIDADES_PROGRAMA[modalidade]} ${dias.length}x por semana`;

  const sessoes = useMemo(() => montarPrograma({
    modalidade, inicio, semanas: totalSemanas, dias,
    fichas: comForca ? fichas.filter(f => escolhidas.includes(f.id)) : [],
    nivel: perfil.nivel, prova: provaValida ? prova : null,
  }), [modalidade, inicio, totalSemanas, dias, comForca, fichas, escolhidas, perfil.nivel, provaValida, prova]);

  function avancar() {
    setErro('');
    if (passo === 1) {
      if (!dias.length) return setErro('Escolha pelo menos um dia da semana.');
      if (!inicio) return setErro('Escolha o dia de começar.');
      if (comCorrida && temProva && !(prova.data > inicio)) return setErro('A prova tem que ser depois do início.');
      if (!sessoes.length) return setErro('Com esses dias e datas não sobrou nenhum treino. Mude o início ou os dias.');
      if (sessoes.length > 400) return setErro('Programa grande demais: diminua as semanas ou os dias.');
    }
    return setPasso(n => n + 1);
  }

  async function criar() {
    setSalvando(true);
    setErro('');
    try {
      const mudou = Object.entries(perfil).some(([k, v]) => JSON.stringify(v) !== JSON.stringify(p[k] ?? (k === 'poupar' ? [] : null)));
      if (mudou) await salvarPreferencias(perfil);
      await criarPrograma({
        nome: (nome.trim() || nomePadrao).slice(0, 60), modalidade, inicio, semanas: totalSemanas, dias,
        ...(provaValida && { prova_data: prova.data, prova_nome: prova.nome.trim() || null }),
      }, sessoes);
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(`Programa criado: ${sessoes.length} treinos no calendário.`);
    location.hash = '#/treinos/plano';
    return undefined;
  }

  const rodape = <>
    {passo > 0 && <button type="button" className={cx(btn('fantasma'), 'mr-auto')} onClick={() => setPasso(n => n - 1)} disabled={salvando}>Voltar</button>}
    {passo === 0 && <button type="button" className={cx(btn('fantasma'), 'mr-auto')} onClick={() => { setPerfil({ objetivo: p.objetivo, nivel: p.nivel, dias_semana: p.dias_semana, poupar: p.poupar ?? [] }); setPasso(1); }}>Agora não</button>}
    {passo < 2
      ? <button type="button" className={btn('primario')} onClick={avancar}>Continuar</button>
      : <button type="button" className={btn('primario')} onClick={criar} disabled={salvando}>{salvando ? 'Criando…' : 'Criar programa'}</button>}
  </>;

  return (
    <Modal id={id} titulo="Novo programa" subtitulo={`Passo ${passo + 1} de 3 · ${PASSOS[passo]}`} tamanho="larga" rodape={rodape}>
      <ol className="flex gap-1.5" aria-label="Passos">
        {PASSOS.map((t, i) => (
          <li key={t} className={cx('flex-1 rounded-full px-3 py-1 text-center text-2xs font-bold', i === passo ? 'bg-marca-600 text-sobre-marca' : i < passo ? 'bg-marca-100 text-marca-700' : 'bg-superficie-2 text-texto-3')}>
            {i + 1} {t}
          </li>
        ))}
      </ol>

      {passo === 0 && <>
        <p className="text-sm text-texto-2">Conte um pouco do seu treino: serve para sugerir carga e montar as semanas. Dá para mudar depois em Ajustes.</p>
        <Campo titulo="Seu objetivo"><Escolhas opcoes={Object.entries(OBJETIVOS)} valor={perfil.objetivo} aoMudar={v => { mudarPerfil('objetivo')(v); setModalidade(v === 'corrida' ? 'corrida' : 'forca'); }} rotulo="Objetivo" /></Campo>
        <Campo titulo="Seu nível"><Escolhas opcoes={Object.entries(NIVEIS)} valor={perfil.nivel} aoMudar={mudarPerfil('nivel')} rotulo="Nível" /></Campo>
        <Campo titulo="Dias por semana">
          <Escolhas opcoes={[2, 3, 4, 5, 6].map(n => [n, String(n)])} valor={perfil.dias_semana}
                    aoMudar={n => { mudarPerfil('dias_semana')(n); setDias(DIAS_PADRAO[n]); }} rotulo="Dias por semana" />
        </Campo>
        <Campo titulo="Regiões a poupar" dica="Opcional. O gerador deixa de fora os exercícios que mexem com elas.">
          <Escolhas multiplo tamanho="sm" tom="vermelho" opcoes={MUSCULOS_DO_MAPA.map(m => [m, GRUPOS[m]])} valor={perfil.poupar} aoMudar={mudarPerfil('poupar')} rotulo="Regiões a poupar" />
        </Campo>
      </>}

      {passo === 1 && <>
        <Campo titulo="O que entra"><Escolhas opcoes={Object.entries(MODALIDADES_PROGRAMA)} valor={modalidade} aoMudar={setModalidade} rotulo="Modalidade" /></Campo>
        <Campo titulo="Em quais dias" dica={modalidade === 'misto' ? 'Alterna musculação e corrida, começando pela musculação.' : null}>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map(d => (
              <button key={d} type="button" aria-pressed={dias.includes(d)} onClick={() => setDias(ds => (ds.includes(d) ? ds.filter(x => x !== d) : [...ds, d].sort()))}
                      className={cx('h-10 min-w-12 cursor-pointer rounded-lg border px-2 text-sm font-semibold transition-colors duration-150',
                        dias.includes(d) ? 'border-marca-600 bg-marca-600 text-sobre-marca' : 'border-borda text-texto-2 hover:border-marca-600/50')}>
                {NOMES_DIAS[d]}
              </button>
            ))}
          </div>
        </Campo>
        <label className={cx(campo, 'max-w-60')}>
          <span className={campoRotulo}>Começa em</span>
          <input type="date" className={campoInput()} value={inicio} onChange={e => setInicio(e.target.value)} />
        </label>

        {comCorrida && (
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-marca-600" checked={temProva} onChange={e => setTemProva(e.target.checked)} />Tenho uma prova marcada
          </label>
        )}
        {comCorrida && temProva ? (
          <div className="grid gap-3 rounded-xl bg-superficie-2 p-3.5 sm:grid-cols-2">
            <label className={campo}>
              <span className={campoRotulo}>Dia da prova</span>
              <input type="date" className={campoInput()} value={prova.data} min={inicio} onChange={e => setProva(x => ({ ...x, data: e.target.value }))} />
            </label>
            <label className={campo}>
              <span className={campoRotulo}>Nome <small>(opcional)</small></span>
              <input className={campoInput()} value={prova.nome} maxLength={60} placeholder="Corrida de São Silvestre" onChange={e => setProva(x => ({ ...x, nome: e.target.value }))} />
            </label>
            <div className="sm:col-span-2"><Escolhas opcoes={DISTANCIAS} valor={prova.km} aoMudar={km => setProva(x => ({ ...x, km }))} rotulo="Distância" /></div>
            {provaValida && <p className="text-xs text-texto-2 sm:col-span-2">{totalSemanas} {totalSemanas === 1 ? 'semana' : 'semanas'} até a prova{semanasAteAProva(inicio, prova.data) >= 26 ? ' (o máximo; comece mais perto da data para pegar o fim certinho)' : ''}. A última antes dela é mais leve.</p>}
          </div>
        ) : (
          <Campo titulo="Quantas semanas">
            <div className="flex flex-wrap items-center gap-2">
              <Escolhas opcoes={SEMANAS} valor={semanas} aoMudar={setSemanas} rotulo="Semanas" />
              <input className={cx(campoInput('mini'))} inputMode="numeric" aria-label="Outro número de semanas" value={semanas}
                     onChange={e => { const n = Math.round(lerNumero(e.target.value) ?? 0); if (n >= 1 && n <= 26) setSemanas(n); }} />
            </div>
          </Campo>
        )}

        {comForca && (
          <Campo titulo="Fichas que se alternam" dica={fichas.length ? 'Opcional. Sem ficha, cada dia vem com um foco (Empurrar, Puxar, Pernas…) e o Kelmor monta na hora.' : 'Você ainda não tem fichas: cada dia vem com um foco e o Kelmor monta os exercícios na hora.'}>
            {fichas.length > 0 && <Escolhas multiplo tamanho="sm" opcoes={fichas.map(f => [f.id, f.nome])} valor={escolhidas} aoMudar={setEscolhidas} rotulo="Fichas" />}
          </Campo>
        )}

        <label className={campo}>
          <span className={campoRotulo}>Nome do programa <small>(opcional)</small></span>
          <input className={campoInput()} value={nome} maxLength={60} placeholder={nomePadrao} onChange={e => setNome(e.target.value)} />
        </label>
      </>}

      {passo === 2 && <Previa sessoes={sessoes} nome={nome.trim() || nomePadrao} semanas={totalSemanas} />}
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

function Campo({ titulo, dica, children }) {
  return (
    <div className="flex flex-col gap-2">
      <div>
        <span className="text-sm font-semibold">{titulo}</span>
        {dica && <p className="text-xs text-texto-2">{dica}</p>}
      </div>
      {children}
    </div>
  );
}

function Previa({ sessoes, nome, semanas }) {
  const primeiras = sessoes.slice(0, 12);
  const porTipo = sessoes.reduce((m, s) => ({ ...m, [s.tipo]: (m[s.tipo] ?? 0) + 1 }), {});
  return <>
    <div className={modalInfo}>
      <b>{nome}</b>
      <span>{sessoes.length} treinos em {semanas} {semanas === 1 ? 'semana' : 'semanas'} · {Object.entries(porTipo).map(([t, n]) => `${n} de ${TIPOS_TREINO[t].toLowerCase()}`).join(', ')}</span>
    </div>
    <ol className="flex flex-col divide-y divide-borda rounded-xl border border-borda">
      {primeiras.map(s => (
        <li key={`${s.data}-${s.nome}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
          <span className="min-w-0 truncate"><b className="font-semibold">{s.nome}</b><span className="text-texto-3"> · {s.prova ? 'prova' : TIPOS_TREINO[s.tipo]}</span></span>
          <span className="shrink-0 text-xs text-texto-2">
            {s.distancia_km ? `${String(s.distancia_km).replace('.', ',')} km · ` : s.duracao_min ? `${fmtDuracao(s.duracao_min)} · ` : ''}{dataLonga(s.data)}
          </span>
        </li>
      ))}
    </ol>
    {sessoes.length > primeiras.length && <p className="text-xs text-texto-3">E mais {sessoes.length - primeiras.length} depois. Tudo aparece no calendário e dá para mover, pular ou apagar um por um.</p>}
  </>;
}

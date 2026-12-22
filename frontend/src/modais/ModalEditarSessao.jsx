import { useState } from 'react';
import { treinos, salvarTreino, TIPOS_SERIE } from '../lib/treinos.js';
import { medicaoDe } from '../lib/exercicios.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { hojeIso } from '../lib/datas.js';
import { btn, campo, campoInput, campoRotulo, campos2, cx, erro as classeErro, iconeBtn } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { lerNumero } from '../paginas/treinos/pecas.jsx';
import { ModalAtividade } from './ModalAtividade.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: editar uma sessão do histórico
 *
 *  Musculação: nome, data, duração, esforço, notas e as séries (corrigir
 *  carga, repetições, tipo, ou tirar uma). As outras atividades usam a
 *  janela de atividade no modo de edição.
 * ------------------------------------------------------------------ */

const pequeno = 'h-9 w-full rounded-lg border border-borda bg-superficie px-2 text-center font-mono text-sm tabular-nums focus:border-marca-600 focus:outline-none';
const PROXIMO = { normal: 'aquecimento', aquecimento: 'drop', drop: 'falha', falha: 'normal' };
const texto = v => (v == null ? '' : String(v).replace('.', ','));

export function ModalEditarSessao({ id, sessaoId }) {
  const sessao = treinos.ler().sessoes.find(s => s.id === sessaoId);
  if (!sessao) return <Modal id={id} titulo="Editar treino"><p className={modalInfo}>Esse treino não está mais no histórico.</p></Modal>;
  if (sessao.tipo !== 'forca') return <ModalAtividade id={id} sessaoId={sessaoId} />;
  return <EditarForca id={id} sessao={sessao} />;
}

function EditarForca({ id, sessao }) {
  const { exercicios: proprios } = treinos.ler();
  const [nome, setNome] = useState(sessao.nome);
  const [data, setData] = useState(sessao.data);
  const [minutos, setMinutos] = useState(String(sessao.duracao_min));
  const [esforco, setEsforco] = useState(sessao.esforco ?? '');
  const [notas, setNotas] = useState(sessao.notas ?? '');
  const [series, setSeries] = useState(() => (sessao.series ?? []).filter(s => s.feita !== false).map(s => ({
    ...s, carga: texto(s.carga), reps: texto(s.reps), tempo_s: texto(s.tempo_s), distancia_m: texto(s.distancia_m),
  })));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (i, campos) => setSeries(l => l.map((s, j) => (j === i ? { ...s, ...campos } : s)));

  async function salvar() {
    setErro('');
    const duracao = Math.round(lerNumero(minutos) ?? 0);
    if (!nome.trim()) return setErro('Dê um nome para o treino.');
    if (duracao < 1 || duracao > 1440) return setErro('Duração em minutos, de 1 a 1440.');
    if (data > hojeIso()) return setErro('A data não pode ser no futuro.');
    const esf = String(esforco).trim() ? Math.round(lerNumero(esforco) ?? 0) : null;
    if (esf != null && (esf < 1 || esf > 10)) return setErro('Esforço de 1 a 10.');
    if (!series.length) return setErro('O treino precisa de pelo menos uma série. Para tirar tudo, apague o treino.');
    const prontas = [];
    for (const [i, s] of series.entries()) {
      const num = (v, max) => {
        if (!String(v).trim()) return null;
        const n = lerNumero(v);
        return n != null && n >= 0 && n <= max ? n : NaN;
      };
      const carga = num(s.carga, 1000); const reps = num(s.reps, 1000); const tempo = num(s.tempo_s, 86400); const dist = num(s.distancia_m, 100000);
      if ([carga, reps, tempo, dist].some(Number.isNaN)) return setErro(`Série ${i + 1} de ${s.nome}: confira os números.`);
      if (!reps && !tempo && !dist) return setErro(`Série ${i + 1} de ${s.nome}: precisa de repetições, tempo ou distância.`);
      prontas.push({
        exercicio: s.exercicio, nome: s.nome, ...(s.grupo && { grupo: s.grupo }), tipo: s.tipo ?? 'normal', carga,
        ...(reps != null && { reps: Math.round(reps) }), ...(tempo != null && { tempo_s: Math.round(tempo) }), ...(dist != null && { distancia_m: dist }), feita: true,
      });
    }
    setSalvando(true);
    try {
      await salvarTreino(sessao.id, { nome: nome.trim(), data, duracao_min: duracao, esforco: esf, notas: notas.trim() || null, series: prontas });
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Treino salvo.');
    return undefined;
  }

  return (
    <Modal id={id} titulo="Editar treino" subtitulo={sessao.nome} tamanho="larga" aoEnviar={salvar}
           rodape={<button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>}>
      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Nome</span>
          <input className={campoInput()} value={nome} maxLength={60} onChange={e => setNome(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Data</span>
          <input className={campoInput()} type="date" value={data} max={hojeIso()} onChange={e => setData(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Duração (min)</span>
          <input className={campoInput()} inputMode="numeric" value={minutos} onChange={e => setMinutos(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Esforço de 1 a 10 <small>(opcional)</small></span>
          <input className={campoInput()} inputMode="numeric" value={esforco} placeholder="—" onChange={e => setEsforco(e.target.value)} />
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={campoRotulo}>Séries <small>(toque no tipo para mudar)</small></span>
        {series.map((s, i) => {
          const medicao = medicaoDe(s.exercicio, proprios);
          const campos = medicao === 'tempo' ? [['tempo_s', 's']] : medicao === 'distancia' ? [['distancia_m', 'm']] : medicao === 'reps' ? [['reps', 'reps']] : [['carga', 'kg'], ['reps', 'reps']];
          return (
            // eslint-disable-next-line react/no-array-index-key -- a posição é a série
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_5.5rem_4.5rem_4.5rem_2rem] items-center gap-1.5">
              <span className="min-w-0 truncate text-sm">{s.nome}</span>
              <button type="button" className="h-9 cursor-pointer rounded-lg border border-borda px-1 text-xs font-semibold text-texto-2 hover:border-marca-600/50"
                      onClick={() => mudar(i, { tipo: PROXIMO[s.tipo ?? 'normal'] })}>{TIPOS_SERIE[s.tipo ?? 'normal']}</button>
              {campos.length === 1 && <span />}
              {campos.map(([c, u]) => (
                <input key={c} className={pequeno} inputMode="decimal" value={s[c]} placeholder={u} aria-label={`${u}, série ${i + 1} de ${s.nome}`} onChange={e => mudar(i, { [c]: e.target.value })} />
              ))}
              <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={() => setSeries(l => l.filter((_, j) => j !== i))} aria-label={`Tirar série ${i + 1} de ${s.nome}`}><Icone nome="fechar" /></button>
            </div>
          );
        })}
      </div>

      <label className={campo}>
        <span className={campoRotulo}>Notas <small>(opcional)</small></span>
        <textarea className={cx(campoInput(), 'h-20 py-2')} value={notas} maxLength={1000} onChange={e => setNotas(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

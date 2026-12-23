import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { aoVivo, criarFicha, seriesParaSalvar, serieValida, terminarTreino } from '../lib/treinos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Escolhas, fmtDuracao, fmtNumero, lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: terminar o treino ao vivo (ou registro de outra data)
 *
 *  Resumo (tempo editável, séries, volume), esforço de 1 a 10, notas e
 *  opção de salvar também como ficha para repetir depois com 1 toque.
 *  Se estiver sem internet, salva na fila local e envia quando voltar.
 * ------------------------------------------------------------------ */

const ESFORCOS = Array.from({ length: 10 }, (_, i) => [i + 1, String(i + 1)]);
const TEXTO_ESFORCO = ['', 'muito leve', 'leve', 'leve', 'moderado', 'moderado', 'puxado', 'puxado', 'muito puxado', 'quase no limite', 'no limite'];
const DURACOES_RAPIDAS = [30, 45, 60, 75, 90];

export function ModalTerminarTreino({ id }) {
  const treino = useLoja(aoVivo);
  const minutosCronometro = treino ? Math.max(1, Math.round((Date.now() - treino.inicio) / 60000)) : 45;
  // Em registro retroativo ("outra data"), o cronômetro mede só o tempo digitando: sugere 45 min editáveis.
  const [duracao, setDuracao] = useState(() => String(treino?.data ? 45 : minutosCronometro));
  const [esforco, setEsforco] = useState(null);
  const [notas, setNotas] = useState(treino?.notas ?? '');
  const [salvarFicha, setSalvarFicha] = useState(false);
  const [nomeFicha, setNomeFicha] = useState(() => (treino?.nome && treino.nome !== 'Treino livre' ? treino.nome : ''));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  if (!treino) return <Modal id={id} titulo="Terminar o treino"><p className={modalInfo}>Nenhum treino em andamento.</p></Modal>;

  const series = seriesParaSalvar(treino);
  const total = treino.exercicios.reduce((t, e) => t + e.series.length, 0);
  const minutos = Math.min(1440, Math.max(1, Math.round(lerNumero(duracao) ?? (treino.data ? 45 : minutosCronometro))));
  const volume = Math.round(series.filter(s => s.tipo !== 'aquecimento').reduce((t, s) => t + (s.carga ?? 0) * (s.reps ?? 0), 0));

  async function salvar() {
    setErro('');
    const duracaoNum = Math.round(lerNumero(duracao) ?? 0);
    if (duracaoNum < 1 || duracaoNum > 1440) return setErro('Duração em minutos, de 1 a 1440.');
    if (salvarFicha && !nomeFicha.trim()) return setErro('Dê um nome para a ficha (ex.: Treino A - Peito).');
    setSalvando(true);
    let sessao;
    try {
      sessao = await terminarTreino({ esforco, notas, duracaoMin: duracaoNum });
    } catch (falha) {
      setSalvando(false);
      return setErro(falha.codigo ? traduzirErro(falha) : falha.message || 'Não deu para salvar. O treino continua guardado neste aparelho.');
    }

    let fichaCriada = null;
    if (salvarFicha) {
      const porExercicio = [];
      for (const s of series) {
        if (porExercicio.at(-1)?.exercicio !== s.exercicio) porExercicio.push({ exercicio: s.exercicio, nome: s.nome, grupo: s.grupo, series: [] });
        porExercicio.at(-1).series.push(s);
      }
      const itens = porExercicio.map(e => {
        const boas = e.series.filter(serieValida);
        const ultima = boas.at(-1) ?? e.series.at(-1);
        return {
          exercicio: e.exercicio, nome: e.nome, grupo: ultima.grupo,
          series: Math.max(1, boas.length),
          reps: String(ultima.reps ?? ultima.tempo_s ?? 10),
          carga: ultima.carga ?? null,
        };
      });
      try {
        fichaCriada = await criarFicha({ nome: nomeFicha.trim().slice(0, 60), dias: [], itens });
      } catch {
        // Não bloqueia o treino já salvo; avisa no toast abaixo.
      }
    }

    fecharModal(id);
    if (sessao._pendente) {
      toast('Sem internet: treino guardado no aparelho. Envio assim que o sinal voltar.');
    } else if (fichaCriada) {
      toast(`Treino salvo e ficha "${fichaCriada.nome}" criada para repetir depois.`);
    } else {
      toast(`Treino salvo: ${series.length} ${series.length === 1 ? 'série' : 'séries'} em ${fmtDuracao(sessao.duracao_min)}. Bom trabalho.`);
    }
    location.hash = `#/treinos/historico/sessao/${sessao.id}`;
    return undefined;
  }

  return (
    <Modal id={id} titulo="Terminar o treino" subtitulo={treino.nome} aoEnviar={salvar}
           rodape={<>
             <button type="button" className={cx(btn('fantasma'), 'mr-auto')} onClick={() => fecharModal(id)}>Voltar ao treino</button>
             <button type="submit" className={btn('primario')} disabled={salvando || !series.length}>{salvando ? 'Salvando…' : 'Salvar treino'}</button>
           </>}>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[[fmtDuracao(minutos), 'de treino'], [`${series.length} de ${total}`, 'séries feitas'], [volume ? `${fmtNumero(volume)} kg` : '—', 'de volume']].map(([v, r]) => (
          <div key={r} className="rounded-xl bg-superficie-2 px-2 py-3">
            <b className="block font-titulo text-2xl font-normal tabular-nums">{v}</b>
            <span className="text-xs text-texto-2">{r}</span>
          </div>
        ))}
      </div>
      {!series.length && <p className={modalInfo}>Nenhuma série marcada como feita. Marque as que você fez (ou use "Marcar todas" no exercício) para poder salvar.</p>}
      {series.length > 0 && series.length < total && <p className="text-sm text-texto-2">Só as séries marcadas são salvas.</p>}

      <div className={campo}>
        <span className={campoRotulo}>Duração (min) {treino.data && <small>— ajuste para o tempo real do treino</small>}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <input className={cx(campoInput(), 'w-24 text-center font-mono tabular-nums')} inputMode="numeric"
                 aria-label="Duração em minutos" value={duracao} onChange={e => setDuracao(e.target.value.replace(/[^\d]/g, ''))} />
          {DURACOES_RAPIDAS.map(m => (
            <button key={m} type="button" onClick={() => setDuracao(String(m))}
                    className={cx('cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors',
                      Number(duracao) === m ? 'border-marca-600 bg-marca-50 text-marca-700' : 'border-borda text-texto-2 hover:border-marca-600/40')}>
              {m}m
            </button>
          ))}
        </div>
      </div>

      {!treino.fichaId && series.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-borda bg-superficie-2/50 px-3.5 py-2.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-marca-600" checked={salvarFicha} onChange={e => setSalvarFicha(e.target.checked)} />
            Salvar também como ficha (para repetir com 1 toque)
          </label>
          {salvarFicha && (
            <input className={campoInput()} maxLength={60} placeholder="Nome da ficha (ex.: Treino A - Peito e Tríceps)"
                   value={nomeFicha} onChange={e => setNomeFicha(e.target.value)} />
          )}
        </div>
      )}

      <div className={campo}>
        <span className={campoRotulo}>Esforço <small>(opcional){esforco ? `: ${TEXTO_ESFORCO[esforco]}` : ''}</small></span>
        <Escolhas tamanho="sm" opcoes={ESFORCOS} valor={esforco} aoMudar={v => setEsforco(atual => (atual === v ? null : v))} rotulo="Esforço de 1 a 10" />
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Notas <small>(opcional)</small></span>
        <textarea className={cx(campoInput(), 'h-20 py-2')} value={notas} maxLength={1000} placeholder="Como foi?" onChange={e => setNotas(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

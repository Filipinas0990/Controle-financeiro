import { useState } from 'react';
import { criarFicha, salvarFicha, apagarFicha, NOMES_DIAS } from '../lib/treinos.js';
import { GRUPOS } from '../lib/exercicios.js';
import { abrirModal, confirmar, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro, iconeBtn } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: ficha de treino (cria ou edita)
 *
 *  Nome, dias da semana e os exercícios, cada um com séries, repetições
 *  ("10" ou "8-12") e carga sugerida. Os exercícios vêm da biblioteca.
 * ------------------------------------------------------------------ */

const pequeno = 'h-9 w-full rounded-lg border border-borda bg-superficie px-2 text-center font-mono text-sm tabular-nums focus:border-marca-600 focus:outline-none';

export function ModalFicha({ id, ficha = null }) {
  const [nome, setNome] = useState(ficha?.nome ?? '');
  const [dias, setDias] = useState(ficha?.dias ?? []);
  const [itens, setItens] = useState(() => (ficha?.itens ?? []).map(i => ({ ...i, carga: i.carga == null ? '' : String(i.carga).replace('.', ',') })));
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);

  const alternarDia = d => setDias(ds => (ds.includes(d) ? ds.filter(x => x !== d) : [...ds, d].sort()));
  const mudarItem = (i, campos) => setItens(lista => lista.map((x, j) => (j === i ? { ...x, ...campos } : x)));
  const mover = (i, passo) => setItens(lista => {
    const nova = [...lista];
    const [item] = nova.splice(i, 1);
    nova.splice(Math.max(0, Math.min(nova.length, i + passo)), 0, item);
    return nova;
  });

  function escolher() {
    abrirModal('escolher-exercicio', {
      aoEscolher: e => setItens(lista => [...lista, { exercicio: e.id, nome: e.nome, grupo: e.grupo, series: 3, reps: '10', carga: '' }]),
    });
  }

  async function salvar() {
    setErro('');
    if (!nome.trim()) return setErro('Dê um nome para a ficha, como "Treino A".');
    if (!itens.length) return setErro('Adicione pelo menos um exercício.');
    const prontos = [];
    for (const item of itens) {
      const series = Math.round(lerNumero(item.series) ?? 0);
      if (series < 1 || series > 20) return setErro(`"${item.nome}": séries de 1 a 20.`);
      const reps = String(item.reps ?? '').trim() || '10';
      if (!/^\d{1,3}(-\d{1,3})?$/.test(reps)) return setErro(`"${item.nome}": repetições como 10 ou 8-12.`);
      const carga = String(item.carga).trim() ? lerNumero(item.carga) : null;
      if (carga != null && (carga < 0 || carga > 1000)) return setErro(`"${item.nome}": carga de 0 a 1000 kg.`);
      prontos.push({ exercicio: item.exercicio, nome: item.nome, ...(GRUPOS[item.grupo] && { grupo: item.grupo }), series, reps, carga });
    }
    const dados = { nome: nome.trim(), dias, itens: prontos };
    setOcupado('salvar');
    try {
      if (ficha) await salvarFicha(ficha.id, dados);
      else await criarFicha(dados);
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(ficha ? 'Ficha salva.' : `Ficha "${dados.nome}" criada.`);
  }

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar a ficha "${ficha.nome}"?`, mensagem: 'Os treinos já feitos com ela continuam no histórico.', botao: 'Apagar' });
    if (!ok) return;
    setOcupado('apagar');
    try {
      await apagarFicha(ficha.id);
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Ficha apagada.');
  }

  return (
    <Modal
      id={id} titulo={ficha ? 'Editar ficha' : 'Nova ficha'} tamanho="larga" aoEnviar={salvar}
      rodape={<>
        {ficha && (
          <button type="button" className={cx(btn('fantasma'), 'mr-auto text-vermelho-600')} disabled={!!ocupado} onClick={apagar}>
            {ocupado === 'apagar' ? 'Apagando…' : 'Apagar'}
          </button>
        )}
        <button type="submit" className={btn('primario')} disabled={!!ocupado}>{ocupado === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
      </>}
    >
      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={nome} maxLength={60} autoFocus={!ficha} placeholder="Ex.: Treino A, Pernas, Superior" onChange={e => setNome(e.target.value)} />
      </label>

      <fieldset className={campo}>
        <legend className={cx(campoRotulo, 'mb-1.5')}>Dias da semana <small>(opcional: aparece como treino do dia)</small></legend>
        <div className="flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7].map(d => (
            <button key={d} type="button" aria-pressed={dias.includes(d)} onClick={() => alternarDia(d)}
                    className={cx('h-9 min-w-12 cursor-pointer rounded-lg border px-2 text-sm font-semibold transition-colors duration-150',
                      dias.includes(d) ? 'border-marca-600 bg-marca-600 text-white' : 'border-borda text-texto-2 hover:border-marca-600/50')}>
              {NOMES_DIAS[d]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <span className={campoRotulo}>Exercícios</span>
        {itens.length > 0 && (
          <div className="grid grid-cols-[minmax(0,1fr)_3.25rem_4.25rem_4.5rem_4.5rem] gap-x-1.5 text-2xs font-bold uppercase tracking-wider text-texto-3">
            <span>Exercício</span><span className="text-center">Séries</span><span className="text-center">Reps</span><span className="text-center">Kg</span><span />
          </div>
        )}
        <ol className="flex flex-col gap-1.5">
          {itens.map((item, i) => (
            // eslint-disable-next-line react/no-array-index-key -- a posição é a ordem da ficha
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_3.25rem_4.25rem_4.5rem_4.5rem] items-center gap-x-1.5">
              <span className="min-w-0 truncate text-sm">{item.nome}</span>
              <input className={pequeno} inputMode="numeric" value={item.series} aria-label={`Séries de ${item.nome}`} onChange={e => mudarItem(i, { series: e.target.value })} />
              <input className={pequeno} value={item.reps ?? ''} placeholder="10" aria-label={`Repetições de ${item.nome}`} onChange={e => mudarItem(i, { reps: e.target.value })} />
              <input className={pequeno} inputMode="decimal" value={item.carga} placeholder="—" aria-label={`Carga de ${item.nome}`} onChange={e => mudarItem(i, { carga: e.target.value })} />
              <span className="flex justify-end">
                <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir"><Icone nome="chev-baixo" className="rotate-180" /></button>
                <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={() => setItens(l => l.filter((_, j) => j !== i))} aria-label={`Tirar ${item.nome}`}><Icone nome="fechar" /></button>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'self-start')} onClick={escolher}><Icone nome="mais" />Adicionar exercício</button>
      </div>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

import { useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { criarMeta, salvarMeta, apagarMeta } from '../lib/metas.js';
import { fmt, lerValor } from '../lib/formato.js';
import { hojeIso } from '../lib/datas.js';
import { traduzirErro } from '../lib/erros.js';
import { confirmar, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoInput, campoMoeda, campoMoedaPrefixo, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Alternador, OpcaoAlternador } from '../componentes/Alternador.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: meta financeira
 *
 *  Sem meta: cria. Com meta: edita (nome, valor, já guardado, prazo).
 *  Com guardar: só soma (ou tira) um valor do que já foi guardado.
 * ------------------------------------------------------------------ */

const emReais = v => (v ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');

export function ModalMetaFinanceira({ id, meta = null, guardar = false }) {
  return guardar && meta
    ? <JanelaGuardar id={id} meta={meta} />
    : <JanelaEditar id={id} meta={meta} />;
}

function CampoReais({ rotulo, valor, aoMudar, autoFocus }) {
  return (
    <label className={campo}>
      <span className={campoRotulo}>{rotulo}</span>
      <span className={campoMoeda}>
        <span className={campoMoedaPrefixo} aria-hidden="true">R$</span>
        <input className={campoInput('moeda')} inputMode="decimal" autoComplete="off" placeholder="0,00"
               value={valor} autoFocus={autoFocus} onChange={e => aoMudar(e.target.value)} />
      </span>
    </label>
  );
}

function JanelaEditar({ id, meta }) {
  const { contexto } = useEstado();
  const [nome, setNome] = useState(meta?.nome ?? '');
  const [alvo, setAlvo] = useState(emReais(meta?.valor_alvo));
  const [guardado, setGuardado] = useState(emReais(meta?.valor_guardado));
  const [prazo, setPrazo] = useState(meta?.prazo ?? '');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);   // 'salvar' | 'apagar'

  async function salvar() {
    setErro('');
    const valorAlvo = lerValor(alvo);
    const valorGuardado = guardado.trim() ? lerValor(guardado) : 0;
    if (!nome.trim()) return setErro('Dê um nome para a meta, como "Reserva de emergência".');
    if (!(valorAlvo > 0)) return setErro('Informe quanto você quer juntar.');
    if (!(valorGuardado >= 0)) return setErro('O valor já guardado não pode ser negativo.');
    const dados = { nome: nome.trim(), valor_alvo: valorAlvo, valor_guardado: valorGuardado, prazo: prazo || null };
    setOcupado('salvar');
    try {
      if (meta) await salvarMeta(meta.id, dados);
      else await criarMeta({ ...dados, contexto });
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(meta ? 'Meta salva.' : `Meta "${dados.nome}" criada.`);
  }

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar a meta "${meta.nome}"?`, mensagem: 'Os lançamentos não mudam: só a meta some.', botao: 'Apagar' });
    if (!ok) return;
    setOcupado('apagar');
    try {
      await apagarMeta(meta.id);
    } catch (falha) {
      setOcupado(null);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast('Meta apagada.');
  }

  return (
    <Modal
      id={id} titulo={meta ? 'Editar meta' : 'Nova meta'} subtitulo={contexto === 'empresa' ? 'Minha empresa' : 'Minha vida financeira'}
      aoEnviar={salvar}
      rodape={<>
        {meta && (
          <button type="button" className={cx(btn('fantasma'), 'mr-auto text-vermelho-600')} disabled={!!ocupado} onClick={apagar}>
            {ocupado === 'apagar' ? 'Apagando…' : 'Apagar'}
          </button>
        )}
        <button type="submit" className={btn('primario')} disabled={!!ocupado}>{ocupado === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
      </>}
    >
      <label className={campo}>
        <span className={campoRotulo}>Nome da meta</span>
        <input className={campoInput()} value={nome} maxLength={60} autoFocus={!meta} placeholder="Ex.: Reserva de emergência, viagem, carro"
               onChange={e => setNome(e.target.value)} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoReais rotulo="Quanto quero juntar" valor={alvo} aoMudar={setAlvo} />
        <CampoReais rotulo="Já guardei" valor={guardado} aoMudar={setGuardado} />
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Prazo <small>(opcional)</small></span>
        <input className={campoInput()} type="date" value={prazo} min={meta ? undefined : hojeIso()} onChange={e => setPrazo(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

function JanelaGuardar({ id, meta }) {
  const [tirar, setTirar] = useState(false);
  const [valor, setValor] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    const v = lerValor(valor);
    if (!(v > 0)) return setErro('Informe um valor maior que zero.');
    if (tirar && v > meta.valor_guardado) return setErro(`Só tem ${fmt(meta.valor_guardado)} guardado nessa meta.`);
    const novo = +(meta.valor_guardado + (tirar ? -v : v)).toFixed(2);
    setSalvando(true);
    try {
      await salvarMeta(meta.id, { valor_guardado: novo });
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(novo >= meta.valor_alvo && !tirar ? `Meta "${meta.nome}" cumprida!` : `Agora são ${fmt(novo)} guardados.`);
  }

  return (
    <Modal
      id={id} titulo={meta.nome} subtitulo={`${fmt(meta.valor_guardado)} de ${fmt(meta.valor_alvo)}`}
      aoEnviar={salvar}
      rodape={<button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : tirar ? 'Tirar' : 'Guardar'}</button>}
    >
      <Alternador limpo aria-label="Guardar ou tirar">
        <OpcaoAlternador limpo suave cor="entrada" icone="seta-entrada" rotulo="Guardei" name="guardar-meta"
                         checked={!tirar} onChange={() => setTirar(false)} />
        <OpcaoAlternador limpo suave cor="saida" icone="seta-saida" rotulo="Tirei" name="guardar-meta"
                         checked={tirar} onChange={() => setTirar(true)} />
      </Alternador>
      <CampoReais rotulo={tirar ? 'Quanto tirei' : 'Quanto guardei'} valor={valor} aoMudar={setValor} autoFocus />
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

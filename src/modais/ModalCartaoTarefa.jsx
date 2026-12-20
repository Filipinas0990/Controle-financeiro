import { useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { salvarCartao, apagarCartao } from '../lib/tarefas.js';
import { CORES_CATEGORIA } from '../lib/categorias.js';
import { confirmar, fecharModal } from '../lib/modais.js';
import { traduzirErro } from '../lib/erros.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela de um cartão de tarefa: título, descrição, prazo e etiqueta.
 * ------------------------------------------------------------------ */

const CORES = CORES_CATEGORIA.slice(0, 8);   // as 8 da paleta (sem o cinza)

export function ModalCartaoTarefa({ id, cartaoId }) {
  const estado = useEstado();
  const cartao = estado.cartoes.find(c => c.id === cartaoId);
  const [titulo, setTitulo] = useState(cartao?.titulo ?? '');
  const [descricao, setDescricao] = useState(cartao?.descricao ?? '');
  const [prazo, setPrazo] = useState(cartao?.prazo ?? '');
  const [etiqueta, setEtiqueta] = useState(cartao?.etiqueta ?? null);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  if (!cartao) {
    return (
      <Modal id={id} titulo="Cartão não encontrado" tamanho="estreita">
        <p className="pb-4 text-md text-texto-2">Ele pode ter sido apagado em outra aba ou aparelho.</p>
      </Modal>
    );
  }

  async function salvar() {
    const limpo = titulo.replace(/\s+/g, ' ').trim();
    if (!limpo) return setErro('Dê um título ao cartão.');
    setSalvando(true);
    try {
      await salvarCartao(cartao.id, {
        titulo: limpo.slice(0, 200), descricao: descricao.trim() ? descricao.slice(0, 2000) : null,
        prazo: prazo || null, etiqueta,
      });
      fecharModal(id);
    } catch (falha) {
      setSalvando(false);
      setErro(traduzirErro(falha));
    }
  }

  async function apagar() {
    if (!(await confirmar({ titulo: 'Apagar este cartão?', mensagem: `"${cartao.titulo}" será apagado.` }))) return;
    // Fecha antes: o cartão some da tela na hora (otimista) e a janela não pisca "não encontrado".
    fecharModal(id);
    apagarCartao(cartao.id).catch(falha => toast(traduzirErro(falha), 'erro'));
  }

  return (
    <Modal
      id={id} titulo="Cartão" aoEnviar={salvar}
      rodape={<>
        <button type="button" className={cx(btn('fantasma'), 'text-vermelho-600 sm:mr-auto')} onClick={apagar} disabled={salvando}><Icone nome="lixeira" />Apagar</button>
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)} disabled={salvando}>Cancelar</button>
        <button type="submit" className={btn('marca')} disabled={salvando}><Icone nome="check" />{salvando ? 'Salvando…' : 'Salvar'}</button>
      </>}
    >
      <label className={campo}>
        <span className={campoRotulo}>Título</span>
        <input className={campoInput()} value={titulo} maxLength={200} onChange={e => { setTitulo(e.target.value); setErro(''); }} data-foco />
      </label>
      <label className={campo}>
        <span className={campoRotulo}>Descrição <small>(opcional)</small></span>
        <textarea className={cx(campoInput(), 'h-28 resize-y py-2.5')} value={descricao} maxLength={2000} onChange={e => setDescricao(e.target.value)}
                  placeholder="Detalhes, links, o que precisa ser feito…" />
      </label>
      <label className={campo}>
        <span className={campoRotulo}>Prazo <small>(opcional)</small></span>
        <span className="flex items-center gap-2">
          <input className={campoInput()} type="date" value={prazo ?? ''} onChange={e => setPrazo(e.target.value)} />
          {prazo && <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => setPrazo('')}>Tirar</button>}
        </span>
      </label>
      <fieldset className={campo}>
        <legend className={cx(campoRotulo, 'mb-1.5')}>Etiqueta</legend>
        <div className="flex flex-wrap items-center gap-2">
          {CORES.map(c => (
            <button key={c} type="button" onClick={() => setEtiqueta(c)} aria-label={`Etiqueta ${c}`} aria-pressed={etiqueta === c}
                    className={cx('size-8 rounded-full cursor-pointer', etiqueta === c ? 'ring-3 ring-offset-2 ring-marca-600/60' : 'hover:ring-2 hover:ring-borda-forte')}
                    style={{ background: c }} />
          ))}
          <button type="button" onClick={() => setEtiqueta(null)} aria-pressed={etiqueta == null}
                  className={cx('h-8 rounded-full border px-3 text-xs font-semibold cursor-pointer', etiqueta == null ? 'border-marca-600 text-marca-700' : 'border-borda text-texto-2')}>
            Nenhuma
          </button>
        </div>
      </fieldset>
      {erro && <p className={classeErro} role="alert">{erro}</p>}
    </Modal>
  );
}

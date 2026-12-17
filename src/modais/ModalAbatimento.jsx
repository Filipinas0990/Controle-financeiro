import { useEffect, useState } from 'react';
import { db } from '../lib/db.js';
import { recarregar } from '../lib/carga.js';
import { valorEfetivo } from '../lib/calculos.js';
import { fmt, lerValor } from '../lib/formato.js';
import { traduzirErro } from '../lib/erros.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoInput, campoMoeda, campoMoedaPrefixo, campoRotulo, erro as classeErro, rotuloSecao } from '../estilos/classes.js';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: abatimento (pagamento parcial de uma despesa)
 * ------------------------------------------------------------------ */

export function ModalAbatimento({ id, t }) {
  const [valor, setValor]         = useState('');
  const [obs, setObs]             = useState('');
  const [erro, setErro]           = useState('');
  const [salvando, setSalvando]   = useState(false);
  const [historico, setHistorico] = useState([]);
  const restante = valorEfetivo(t);

  useEffect(() => {
    let ativo = true;
    db.listarAbatimentos(t.id)
      .then(lista => { if (ativo) setHistorico(lista); })
      .catch(falha => console.warn('Falha ao listar abatimentos:', falha));
    return () => { ativo = false; };
  }, [t.id]);

  async function confirmar() {
    setErro('');
    const v = lerValor(valor);
    if (!(v > 0))     { setErro('Informe um valor válido.'); return; }
    if (v > restante) { setErro(`O máximo é ${fmt(restante)}.`); return; }

    setSalvando(true);
    try {
      await db.abater(t, v, obs.trim() || 'Abatimento');
      await recarregar();
    } catch (falha) {
      setSalvando(false);
      setErro(traduzirErro(falha));
      return;
    }
    fecharModal(id);
    toast(`Abatimento de ${fmt(v)} registrado.`);
  }

  return (
    <Modal
      id={id}
      titulo="Registrar abatimento"
      aoEnviar={confirmar}
      rodape={<>
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
        <button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : 'Confirmar'}</button>
      </>}
    >
      <p className={modalInfo}>
        <strong>{t.descricao}</strong>
        <span>Original {fmt(t.valor)} · Restante <b>{fmt(restante)}</b></span>
      </p>
      <label className={campo}>
        <span className={campoRotulo}>Valor a abater</span>
        <span className={campoMoeda}>
          <span className={campoMoedaPrefixo} aria-hidden="true">R$</span>
          <input className={campoInput('moeda')} inputMode="decimal" autoComplete="off" placeholder="0,00" value={valor} onChange={e => setValor(e.target.value)} />
        </span>
      </label>
      <label className={campo}>
        <span className={campoRotulo}>Observação <small>· opcional</small></span>
        <input className={campoInput()} placeholder="Ex.: Pagamento parcial" maxLength={120} value={obs} onChange={e => setObs(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
      {historico.length > 0 && (
        <div>
          <p className={rotuloSecao}>Abatimentos anteriores</p>
          {historico.map(a => (
            <div className="mb-1 flex justify-between gap-3 rounded-md bg-superficie-2 px-3 py-2 text-sm" key={a.id}>
              <span>{a.descricao || 'Abatimento'} · {new Date(a.criado_em).toLocaleDateString('pt-BR')}</span>
              <strong className="text-laranja-700 tabular-nums">− {fmt(a.valor)}</strong>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

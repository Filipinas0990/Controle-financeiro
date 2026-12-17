import { useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { db } from '../lib/db.js';
import { recarregar } from '../lib/carga.js';
import { metaDoMes } from '../lib/calculos.js';
import { fmt, lerValor } from '../lib/formato.js';
import { rotuloMes } from '../lib/datas.js';
import { traduzirErro } from '../lib/erros.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoInput, campoMoeda, campoMoedaPrefixo, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: renda de referência (base da regra 50-30-20)
 * ------------------------------------------------------------------ */

export function ModalMeta({ id }) {
  const { mesSel, contexto } = useEstado();
  const [meta] = useState(() => metaDoMes(mesSel));
  const [valor, setValor] = useState(meta ? meta.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(null);   // 'salvar' | 'limpar'

  /** valor null volta a usar as receitas do mês. */
  async function gravar(novo, botao) {
    setErro('');
    setSalvando(botao);
    try {
      await db.definirMeta(mesSel, contexto, novo);
      await recarregar();
    } catch (falha) {
      setSalvando(null);
      setErro(traduzirErro(falha));
      return;
    }
    fecharModal(id);
    toast(novo ? `Renda de referência: ${fmt(novo)}.` : 'Voltamos a usar as receitas do mês.');
  }

  function salvar() {
    const v = lerValor(valor);
    if (!(v > 0)) { setErro('Informe um valor maior que zero.'); return; }
    gravar(v, 'salvar');
  }

  return (
    <Modal
      id={id}
      titulo="Renda de referência"
      aoEnviar={salvar}
      rodape={<>
        {meta && (
          <button type="button" className={cx(btn('fantasma'), 'mr-auto')} disabled={!!salvando} onClick={() => gravar(null, 'limpar')}>
            {salvando === 'limpar' ? 'Salvando…' : 'Usar as receitas do mês'}
          </button>
        )}
        <button type="submit" className={btn('primario')} disabled={!!salvando}>{salvando === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
      </>}
    >
      <p className={modalInfo}>
        Base usada em {rotuloMes(mesSel).toLowerCase()} para medir quanto da renda foi gasto e quanto sobrou. Sem uma renda definida, usamos as receitas do mês.
      </p>
      <label className={campo}>
        <span className={campoRotulo}>Renda mensal</span>
        <span className={campoMoeda}>
          <span className={campoMoedaPrefixo} aria-hidden="true">R$</span>
          <input className={campoInput('moeda')} inputMode="decimal" autoComplete="off" placeholder="0,00" value={valor} onChange={e => setValor(e.target.value)} />
        </span>
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

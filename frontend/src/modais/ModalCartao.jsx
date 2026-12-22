import { useRef, useState } from 'react';
import { criarCartoes, salvarCartao } from '../lib/estudos.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: cartão (frente e verso)
 *
 *  Novo: "Salvar e próximo" limpa e continua aberta, para criar vários
 *  em sequência. aoSalvar recebe cada cartão salvo.
 * ------------------------------------------------------------------ */

export function ModalCartao({ id, baralhoId, cartao = null, aoSalvar }) {
  const [frente, setFrente] = useState(cartao?.frente ?? '');
  const [verso, setVerso] = useState(cartao?.verso ?? '');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [feitos, setFeitos] = useState(0);
  const campoFrente = useRef(null);

  async function salvar(continuar = false) {
    setErro('');
    if (!frente.trim()) return setErro('Escreva a pergunta (frente).');
    if (!verso.trim()) return setErro('Escreva a resposta (verso).');
    setSalvando(true);
    try {
      const dados = { frente: frente.trim(), verso: verso.trim() };
      const salvo = cartao ? await salvarCartao(cartao.id, dados) : (await criarCartoes(baralhoId, [dados]))[0];
      aoSalvar?.(salvo);
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    setSalvando(false);
    if (continuar) {
      setFrente(''); setVerso(''); setFeitos(n => n + 1);
      campoFrente.current?.focus();
      return undefined;
    }
    fecharModal(id);
    toast(cartao ? 'Cartão salvo.' : feitos ? `${feitos + 1} cartões criados.` : 'Cartão criado.');
    return undefined;
  }

  return (
    <Modal id={id} titulo={cartao ? 'Editar cartão' : 'Novo cartão'} subtitulo={feitos ? `${feitos} ${feitos === 1 ? 'criado' : 'criados'} até agora` : null}
           aoEnviar={() => salvar(false)}
           rodape={<>
             {!cartao && <button type="button" className={btn('secundario')} disabled={salvando} onClick={() => salvar(true)}>Salvar e próximo</button>}
             <button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : cartao ? 'Salvar' : 'Salvar e fechar'}</button>
           </>}>
      <label className={campo}>
        <span className={campoRotulo}>Frente (pergunta)</span>
        <textarea ref={campoFrente} className={cx(campoInput(), 'h-24 py-2')} value={frente} maxLength={500} autoFocus
                  placeholder="Ex.: Qual o prazo da apelação?" onChange={e => setFrente(e.target.value)} />
      </label>
      <label className={campo}>
        <span className={campoRotulo}>Verso (resposta)</span>
        <textarea className={cx(campoInput(), 'h-28 py-2')} value={verso} maxLength={1000}
                  placeholder="Ex.: 15 dias úteis" onChange={e => setVerso(e.target.value)} />
      </label>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

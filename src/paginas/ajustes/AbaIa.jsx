import { useState } from 'react';
import { salvarChaveIa, removerChaveIa } from '../../lib/conta.js';
import { traduzirErro } from '../../lib/erros.js';
import { confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx, erro as classeErro } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { modalInfo } from '../../modais/Modal.jsx';
import { Bloco, CampoSenha } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Chave da IA
 *
 *  Cada conta usa a própria chave da xAI e paga o próprio uso. A chave
 *  vai para o servidor uma vez e nunca volta (só os 4 últimos caracteres).
 * ------------------------------------------------------------------ */

const dolares = v => `US$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function AbaIa({ ia, aoSalvar }) {
  const [trocando, setTrocando] = useState(!ia.temChave);
  const [chave, setChave] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function salvar() {
    setErro('');
    if (!chave.trim()) return setErro('Cole a chave da xAI.');
    setOcupado(true);
    try {
      const r = await salvarChaveIa(chave.trim());
      aoSalvar(r);
      setChave('');
      setTrocando(false);
      toast('Chave da xAI conferida e guardada.');
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setOcupado(false);
    }
  }

  async function remover() {
    const ok = await confirmar({
      titulo: 'Remover a chave da xAI?',
      mensagem: 'A leitura de PDF e fotos, o assistente e o Telegram param de usar IA nesta conta até você cadastrar outra chave.',
    });
    if (!ok) return;
    setOcupado(true);
    try {
      const r = await removerChaveIa();
      aoSalvar(r);
      setTrocando(true);
      toast('Chave removida.');
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  const uso = ia.limiteUsd > 0 ? `${dolares(ia.gastoUsd)} de ${dolares(ia.limiteUsd)}` : dolares(ia.gastoUsd);

  return (
    <Bloco
      titulo="Chave da IA (Grok)"
      descricao="Lê PDF, fotos e CSV, e faz o assistente e o Telegram funcionarem. Cada conta usa a própria chave da xAI e paga só o próprio uso: uns centavos de dólar por extrato."
    >
      {ia.temChave && (
        <div className="flex flex-col gap-1 rounded-xl bg-verde-100 px-4 py-3 text-sm text-verde-700">
          <span className="inline-flex items-center gap-2 font-semibold [&_svg]:size-4.5"><Icone nome="check" />Chave cadastrada: xai-…{ia.final}</span>
          <span>Uso neste mês: {uso} · modelo {ia.modelo}</span>
        </div>
      )}

      {trocando ? (
        <form noValidate className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); salvar(); }}>
          <CampoSenha rotulo={ia.temChave ? 'Nova chave da xAI' : 'Chave da xAI'} valor={chave} aoMudar={setChave} autoComplete="off" />
          {erro && <p className={classeErro} role="alert">{erro}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={btn('marca')} disabled={ocupado}>
              <Icone nome={ocupado ? 'relogio' : 'check'} />{ocupado ? 'Conferindo…' : 'Salvar chave'}
            </button>
            {ia.temChave && <button type="button" className={btn('fantasma')} onClick={() => { setTrocando(false); setChave(''); setErro(''); }}>Cancelar</button>}
          </div>
          <div className={modalInfo}>
            <span><b>Como pegar a chave:</b> entre em console.x.ai, coloque crédito (US$ 5 duram bastante), vá em <b>API Keys</b> e crie uma chave. Ela começa com "xai-".</span>
            <span>A chave é conferida na xAI, guardada criptografada e nunca aparece de novo, nem para você.</span>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn('secundario')} onClick={() => setTrocando(true)} disabled={ocupado}>
            <Icone nome="repetir" />Trocar chave
          </button>
          <button type="button" className={cx(btn('fantasma'), 'text-vermelho-600')} onClick={remover} disabled={ocupado}>
            <Icone nome="lixeira" />Remover
          </button>
        </div>
      )}
    </Bloco>
  );
}

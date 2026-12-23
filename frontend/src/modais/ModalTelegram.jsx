import { useEffect, useRef, useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { statusTelegram, conectarTelegram, desconectarTelegram } from '../lib/assistente.js';
import { traduzirErro } from '../lib/erros.js';
import { toast } from '../lib/toasts.js';
import { btn, cx, erro as classeErro } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal, modalInfo } from './Modal.jsx';
import { CampoSenha } from '../paginas/ajustes/pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: conectar o Telegram
 *
 *  Pede a senha, gera o link de uso único e mostra "Abrir o Telegram". Depois do toque, consulta a cada 3 s até a
 *  pessoa tocar em "Começar" no robô (ou o link vencer). Textos simples:
 *  qualquer pessoa da conta usa, não só quem entende de tecnologia.
 * ------------------------------------------------------------------ */

const ESPERA_MS = 3000;
const VALIDADE_MS = 10 * 60 * 1000;

const passo = 'flex items-start gap-3 text-md text-texto [&>b]:grid [&>b]:size-6 [&>b]:shrink-0 [&>b]:place-items-center [&>b]:rounded-full [&>b]:bg-marca-100 [&>b]:text-xs [&>b]:text-marca-700';

export function ModalTelegram({ id }) {
  const estado = useEstado();
  const [status, setStatus] = useState(null);       // { ligado, conectado, robo }
  const [link, setLink] = useState(null);
  const [senha, setSenha] = useState('');
  const [esperando, setEsperando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const geradoEm = useRef(0);

  async function gerarLink() {
    setErro('');
    setOcupado(true);
    try {
      const r = await conectarTelegram(senha);
      setLink(r.link);
      setSenha('');
      geradoEm.current = Date.now();
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setOcupado(false);
    }
  }

  useEffect(() => {
    if (estado.demo) return;
    statusTelegram()
      .then(setStatus)
      .catch(falha => setErro(traduzirErro(falha)));
  }, [estado.demo]);

  // Depois de abrir o Telegram: espera a pessoa tocar em "Começar".
  useEffect(() => {
    if (!esperando) return undefined;
    const relogio = setInterval(async () => {
      if (Date.now() - geradoEm.current > VALIDADE_MS) {
        setEsperando(false);
        setLink(null);
        setErro('O link venceu. Digite a senha para gerar outro.');
        return;
      }
      try {
        const s = await statusTelegram();
        if (s.conectado) {
          setStatus(s);
          setEsperando(false);
          toast('Telegram conectado!');
        }
      } catch { /* tenta de novo no próximo ciclo */ }
    }, ESPERA_MS);
    return () => clearInterval(relogio);
  }, [esperando]);

  async function desconectar() {
    setOcupado(true);
    try {
      await desconectarTelegram();
      setStatus(s => ({ ...s, conectado: null }));
      setLink(null);
      toast('Telegram desconectado desta conta.');
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setOcupado(false);
    }
  }

  let conteudo;
  if (estado.demo) {
    conteudo = <p className={modalInfo}>Na demonstração o Telegram fica desligado. Entre na sua conta para conectar.</p>;
  } else if (!status) {
    conteudo = !erro && <p className="py-6 text-center text-md text-texto-2">Carregando…</p>;
  } else if (!status.ligado) {
    conteudo = (
      <div className={modalInfo}>
        <b>O Telegram ainda não está ligado neste servidor.</b>
        <span>Quem cuida do servidor precisa criar o robô no @BotFather e pôr o token na configuração. O passo a passo está no README do projeto.</span>
      </div>
    );
  } else if (status.conectado) {
    conteudo = (
      <>
        <div className="flex items-center gap-3 rounded-xl bg-verde-100 px-4 py-3 text-md text-verde-700 [&_svg]:size-5">
          <Icone nome="check" /><span>Conectado ao Telegram <b>{status.conectado.nome}</b></span>
        </div>
        <p className="text-md text-texto-2">
          Mande para o robô uma <b className="text-texto">foto</b> de nota ou comprovante, o <b className="text-texto">PDF</b> da fatura,
          um <b className="text-texto">áudio</b> ou um texto como "gastei 45 no mercado". Ele prepara os lançamentos e você confirma com um toque.
          O que chegar por lá também aparece aqui no Assistente.
        </p>
        {status.robo && (
          <a className={cx(btn('marca'), 'self-start')} href={`https://t.me/${status.robo}`} target="_blank" rel="noopener noreferrer">
            <Icone nome="telegram" />Abrir o robô
          </a>
        )}
        <p className="text-xs text-texto-3">Tem conta pessoal e de empresa? Conecte as duas no mesmo Telegram, uma de cada vez, e troque com o botão do robô ou com /espaco.</p>
        <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'self-start text-vermelho-600')} onClick={desconectar} disabled={ocupado}>
          Desconectar esta conta
        </button>
      </>
    );
  } else {
    conteudo = (
      <>
        <p className="text-md text-texto-2">Lance pelo celular mandando foto, PDF, áudio ou texto para o robô, sem abrir o app.</p>
        <ol className="flex flex-col gap-3">
          <li className={passo}><b>1</b><span>{link ? 'Toque' : 'Digite sua senha, gere o link e toque'} em <strong>Abrir o Telegram</strong>.</span></li>
          <li className={passo}><b>2</b><span>No Telegram, toque em <strong>Começar</strong>.</span></li>
          <li className={passo}><b>3</b><span>Pronto! Esta janela avisa quando conectar.</span></li>
        </ol>
        {link ? (
          <a className={cx(btn('marca', { tamanho: 'grande' }), 'self-start')} href={link} target="_blank" rel="noopener noreferrer"
             onClick={() => setEsperando(true)}>
            <Icone nome="telegram" />Abrir o Telegram
          </a>
        ) : (
          <form noValidate className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); gerarLink(); }}>
            <CampoSenha rotulo="Sua senha do app" dica="(para confirmar que é você)" valor={senha} aoMudar={setSenha} autoComplete="current-password" />
            <button type="submit" className={cx(btn('marca', { tamanho: 'grande' }), 'self-start')} disabled={ocupado || !senha}>
              <Icone nome="link" />{ocupado ? 'Gerando…' : 'Gerar o link'}
            </button>
          </form>
        )}
        {esperando && (
          <p className="flex items-center gap-2 text-sm text-texto-2" role="status">
            <Icone nome="relogio" className="animate-pulsar text-marca-600" />Esperando você tocar em "Começar" no Telegram…
          </p>
        )}
        <p className="text-xs text-texto-3">Não tem Telegram? Instale grátis pela loja do celular e volte aqui. O link vale 10 minutos e só serve para a sua conta.</p>
      </>
    );
  }

  return (
    <Modal id={id} titulo="Telegram" subtitulo="O assistente no seu celular">
      {conteudo}
      {erro && <p className={classeErro} role="alert">{erro}</p>}
    </Modal>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useLoja } from '../../hooks/useLoja.js';
import { chat, carregarConversa, enviarMensagem, novaConversa, temPropostaAberta } from '../../lib/assistente.js';
import { confirmar } from '../../lib/modais.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Mensagem, Pensando } from './Mensagem.jsx';
import { CaixaEnvio } from './CaixaEnvio.jsx';
import { BoasVindas } from './BoasVindas.jsx';

/* ------------------------------------------------------------------ *
 *  Assistente IA
 *
 *  Chat com o Grok: a pessoa manda texto, foto ou PDF e recebe cartões
 *  de lançamento para conferir. A lógica (conversa no banco, preparo dos
 *  arquivos, lançar) fica em lib/assistente.js.
 *
 *  A página rola junto com o documento, como as outras; a caixa de envio
 *  fica presa embaixo (no celular, acima da barra inferior).
 * ------------------------------------------------------------------ */

const MAX_ANEXOS = 12;
const temMouse = () => window.matchMedia('(hover: hover)').matches;

export function Assistente() {
  const estado = useEstado();
  const c = useLoja(chat);
  const [texto, setTexto] = useState('');
  const [arquivos, setArquivos] = useState([]);
  const [erro, setErro] = useState(null);             // { mensagem, ofx }
  const [pedirSenha, setPedirSenha] = useState(null); // { errada } quando o PDF tem senha
  const [preparando, setPreparando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const campoTexto = useRef(null);
  const fim = useRef(null);
  const jaRolou = useRef(false);

  useEffect(() => { carregarConversa(); }, []);

  // Mensagem nova (ou balão de espera): rola até o fim. Na primeira vez, sem animação.
  const quantas = c.mensagens.length;
  const ocupado = preparando || c.enviando;
  useEffect(() => {
    if (!c.carregado) return;
    fim.current?.scrollIntoView({ block: 'end', behavior: jaRolou.current ? 'smooth' : 'auto' });
    if (!jaRolou.current && temMouse()) campoTexto.current?.focus({ preventScroll: true });
    jaRolou.current = true;
  }, [c.carregado, quantas, ocupado]);

  function adicionar(lista) {
    if (!lista.length) return;
    setErro(null);
    setPedirSenha(null);
    setArquivos(atual => {
      const todos = [...atual, ...lista];
      if (todos.length > MAX_ANEXOS) toast(`Dá para anexar até ${MAX_ANEXOS} arquivos por mensagem.`, 'aviso');
      return todos.slice(0, MAX_ANEXOS);
    });
  }

  async function enviar(senha) {
    if (ocupado || estado.demo || (!texto.trim() && !arquivos.length)) return;
    const conteudo = { texto, arquivos };
    setErro(null);
    setPedirSenha(null);
    setPreparando(true);
    setTexto('');
    setArquivos([]);
    try {
      await enviarMensagem({ ...conteudo, senha });
    } catch (falha) {
      // Nada se perde: o texto e os anexos voltam para a caixa.
      setTexto(atual => atual || conteudo.texto);
      setArquivos(conteudo.arquivos);
      if (falha?.name === 'SenhaPdf') setPedirSenha({ errada: falha.errada });
      else setErro({ mensagem: traduzirErro(falha), ofx: falha?.name === 'ArquivoOfx' });
    } finally {
      setPreparando(false);
      if (temMouse()) campoTexto.current?.focus({ preventScroll: true });
    }
  }

  async function comecarOutra() {
    if (temPropostaAberta()) {
      const ok = await confirmar({
        titulo: 'Começar outra conversa?',
        mensagem: 'Há lançamentos não confirmados nesta conversa. Eles não serão gravados.',
        botao: 'Começar outra',
        perigo: false,
      });
      if (!ok) return;
    }
    try {
      await novaConversa();
      setErro(null);
      setPedirSenha(null);
      campoTexto.current?.focus({ preventScroll: true });
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    }
  }

  let corpo;
  if (!c.carregado) {
    corpo = <p className="m-auto flex items-center gap-2 py-16 text-md text-texto-2"><Icone nome="relogio" className="animate-pulsar text-marca-600" />Abrindo a conversa…</p>;
  } else if (c.erroCarga && !c.mensagens.length) {
    corpo = (
      <div className="m-auto flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-md text-texto-2">{c.erroCarga}</p>
        <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={carregarConversa}>Tentar de novo</button>
      </div>
    );
  } else if (!quantas && !ocupado) {
    corpo = <BoasVindas demo={estado.demo} contexto={estado.contexto} aoEscolher={t => { setTexto(t); campoTexto.current?.focus(); }} />;
  } else {
    corpo = c.mensagens.map(m => <Mensagem key={m.id} mensagem={m} contexto={estado.contexto} />);
  }

  return (
    <section
      className={cx(
        'relative flex flex-col rounded-3xl border border-borda/80 bg-superficie shadow-card',
        // Ocupa a altura da tela mesmo com a conversa vazia (a caixa de envio fica embaixo).
        'min-h-[calc(100dvh-230px-env(safe-area-inset-bottom))] lg:min-h-[calc(100dvh-178px)]',
      )}
      onDragOver={e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setArrastando(true); } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setArrastando(false); }}
      onDrop={e => { e.preventDefault(); setArrastando(false); if (!estado.demo) adicionar([...e.dataTransfer.files]); }}
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-borda/70 px-4 py-4 sm:px-6 sm:py-5 lg:px-7">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-marca-50 text-marca-700 [&_svg]:size-5.5" aria-hidden="true">
          <Icone nome="brilho" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold leading-tight tracking-tighter max-sm:text-xl">Assistente IA</h1>
          <p className="text-sm text-texto-2">Mande uma frase, foto ou PDF. Eu preparo os lançamentos e você confere antes de gravar.</p>
        </div>
        {!estado.demo && (
          <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'max-sm:w-full')} onClick={comecarOutra} disabled={ocupado || !quantas}>
            <Icone nome="mais" />Nova conversa
          </button>
        )}
      </header>

      <div className="flex flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7" role="log" aria-label="Conversa com o assistente">
        {corpo}
        {ocupado && <Pensando texto={c.enviando ? 'Pensando…' : 'Lendo o arquivo…'} />}
      </div>

      <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-10 rounded-b-3xl bg-superficie/95 px-3 pt-2 pb-3 backdrop-blur-[6px] sm:px-5 sm:pb-4 lg:bottom-0 lg:px-7 lg:pb-5">
        <CaixaEnvio
          refTexto={campoTexto}
          texto={texto} aoTexto={t => { setTexto(t); if (erro) setErro(null); }}
          arquivos={arquivos} aoAdicionar={adicionar} aoRemover={i => setArquivos(l => l.filter((_, j) => j !== i))}
          aoEnviar={() => enviar()}
          ocupado={ocupado} desligado={estado.demo}
          erro={erro}
          pedirSenha={pedirSenha} aoSenha={senha => enviar(senha)} aoCancelarSenha={() => { setPedirSenha(null); setArquivos([]); }}
        />
      </div>
      <div ref={fim} aria-hidden="true" />

      {arrastando && (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-marca-600 bg-marca-50/90">
          <p className="flex items-center gap-2 text-md font-semibold text-marca-700 [&_svg]:size-5">
            <Icone nome="clipe" />Solte para anexar à mensagem
          </p>
        </div>
      )}
    </section>
  );
}

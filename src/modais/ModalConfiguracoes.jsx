import { useEffect, useRef, useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { carregarConta, salvarPerfil, salvarChaveIa, removerChaveIa } from '../lib/conta.js';
import { traduzirErro } from '../lib/erros.js';
import { abrirModal, confirmar } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: configurações da conta (gaveta lateral)
 *
 *  Perfil (nome e e-mail), categorias (abre a janela de categorias) e a
 *  chave da xAI: cada conta usa a própria e paga o próprio uso. A chave
 *  vai para o servidor uma vez e nunca volta (só os 4 últimos caracteres).
 *  secao="ia" (vindo de um aviso de "cadastre sua chave") rola até a IA.
 * ------------------------------------------------------------------ */

const secaoClasse = 'flex flex-col gap-3.5 border-b border-borda/70 pb-6 last:border-b-0 last:pb-2';
const tituloSecao = 'flex items-center gap-2 text-md font-bold [&_svg]:size-4.5 [&_svg]:text-marca-700';

const dolares = v => `US$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function ModalConfiguracoes({ id, secao = null }) {
  const estado = useEstado();
  const [conta, setConta] = useState(null);     // resposta de /api/conta
  const [erroCarga, setErroCarga] = useState('');

  useEffect(() => {
    if (estado.demo) return undefined;
    let ativo = true;
    carregarConta()
      .then(r => { if (ativo) setConta(r); })
      .catch(falha => { if (ativo) setErroCarga(traduzirErro(falha)); });
    return () => { ativo = false; };
  }, [estado.demo]);

  const categorias = (
    <section className={secaoClasse}>
      <h4 className={tituloSecao}><Icone nome="etiqueta" />Categorias</h4>
      <p className="text-sm text-texto-2">Crie, renomeie, esconda ou apague as categorias de entradas e saídas da sua conta.</p>
      <button type="button" className={cx(btn('secundario'), 'self-start')} onClick={() => abrirModal('categorias')}>
        <Icone nome="ajustes" />Gerenciar categorias
      </button>
    </section>
  );

  let conteudo;
  if (estado.demo) {
    conteudo = <>
      <p className={modalInfo}>Na demonstração, perfil e IA ficam desligados. Entre na sua conta para configurar.</p>
      {categorias}
    </>;
  } else if (erroCarga) {
    conteudo = <p className={classeErro} role="alert">{erroCarga}</p>;
  } else if (!conta) {
    conteudo = <p className="py-6 text-center text-md text-texto-2">Carregando…</p>;
  } else {
    conteudo = <>
      <SecaoPerfil usuario={conta.usuario} aoSalvar={setConta} />
      {categorias}
      <SecaoIa ia={conta.ia} focar={secao === 'ia'} aoSalvar={setConta} />
    </>;
  }

  return (
    <Modal id={id} titulo="Configurações" subtitulo="Sua conta" tamanho="larga" lateral>
      <div className="flex flex-col gap-6 pt-1">{conteudo}</div>
    </Modal>
  );
}

function SecaoPerfil({ usuario, aoSalvar }) {
  const [nome, setNome] = useState(usuario.nome);
  const [email, setEmail] = useState(usuario.email);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const emailNovo = email.trim().toLowerCase() !== usuario.email;
  const mudou = nome.trim() !== usuario.nome || emailNovo;

  async function salvar() {
    setErro('');
    if (!nome.trim()) return setErro('Informe o nome.');
    if (emailNovo && !senha) return setErro('Para trocar o e-mail, digite a sua senha atual.');
    const campos = { nome: nome.trim() };
    if (emailNovo) Object.assign(campos, { email: email.trim(), senha_atual: senha });
    setSalvando(true);
    try {
      const r = await salvarPerfil(campos);
      aoSalvar(r);
      setNome(r.usuario.nome);
      setEmail(r.usuario.email);
      setSenha('');
      toast(emailNovo ? 'Perfil salvo. Use o e-mail novo para entrar.' : 'Perfil salvo.');
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className={secaoClasse}>
      <h4 className={tituloSecao}><Icone nome="usuario" />Perfil</h4>
      <form noValidate className="flex flex-col gap-3.5" onSubmit={e => { e.preventDefault(); salvar(); }}>
        <label className={campo}>
          <span className={campoRotulo}>Nome</span>
          <input className={campoInput()} value={nome} maxLength={80} autoComplete="name" onChange={e => setNome(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>E-mail <small>(é o seu login)</small></span>
          <input className={campoInput()} type="email" value={email} maxLength={200} autoComplete="email" onChange={e => setEmail(e.target.value)} />
        </label>
        {emailNovo && (
          <label className={campo}>
            <span className={campoRotulo}>Senha atual <small>(pedida para trocar o e-mail)</small></span>
            <input className={campoInput()} type="password" value={senha} autoComplete="current-password" onChange={e => setSenha(e.target.value)} />
          </label>
        )}
        {erro && <p className={classeErro} role="alert">{erro}</p>}
        <button type="submit" className={cx(btn('marca'), 'self-start')} disabled={!mudou || salvando}>
          <Icone nome={salvando ? 'relogio' : 'check'} />{salvando ? 'Salvando…' : 'Salvar perfil'}
        </button>
      </form>
    </section>
  );
}

function SecaoIa({ ia, focar, aoSalvar }) {
  const [trocando, setTrocando] = useState(!ia.temChave);
  const [chave, setChave] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const secaoRef = useRef(null);
  const campoRef = useRef(null);

  // Vindo de um aviso de "cadastre sua chave": vai direto para cá.
  useEffect(() => {
    if (!focar) return;
    secaoRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    campoRef.current?.focus({ preventScroll: true });
  }, [focar]);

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
    <section ref={secaoRef} className={cx(secaoClasse, 'scroll-mt-4')}>
      <h4 className={tituloSecao}><Icone nome="brilho" />Inteligência artificial (Grok)</h4>
      <p className="text-sm text-texto-2">
        Lê PDF, fotos e CSV, e faz o assistente e o Telegram funcionarem. Cada conta usa a <b className="text-texto">própria chave da xAI</b> e paga só o próprio uso, uns centavos de dólar por extrato.
      </p>

      {ia.temChave && (
        <div className="flex flex-col gap-1 rounded-xl bg-verde-100 px-4 py-3 text-sm text-verde-700">
          <span className="inline-flex items-center gap-2 font-semibold [&_svg]:size-4.5"><Icone nome="check" />Chave cadastrada: xai-…{ia.final}</span>
          <span>Uso neste mês: {uso} · modelo {ia.modelo}</span>
        </div>
      )}

      {trocando ? (
        <form noValidate className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); salvar(); }}>
          <label className={campo}>
            <span className={campoRotulo}>{ia.temChave ? 'Nova chave da xAI' : 'Chave da xAI'}</span>
            <input
              ref={campoRef} className={campoInput()} type="password" value={chave} placeholder="xai-…"
              autoComplete="off" spellCheck={false} onChange={e => setChave(e.target.value)}
            />
          </label>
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
    </section>
  );
}

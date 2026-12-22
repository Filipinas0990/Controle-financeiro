import { useState } from 'react';
import { salvarPerfil } from '../../lib/conta.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { btn, campo, campoInput, campoMoeda, campoMoedaPrefixo, campoRotulo, cx, erro as classeErro } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Bloco, CampoSenha } from './pecas.jsx';

/* Aba Conta: nome, @username e e-mail (trocar o e-mail pede a senha). */

const limparUsername = t => t.trim().replace(/^@/, '').toLowerCase();
const USERNAME = /^[a-z0-9_.]{3,30}$/;

export function AbaConta({ usuario, aoSalvar }) {
  const [nome, setNome] = useState(usuario.nome);
  const [username, setUsername] = useState(usuario.username ?? '');
  const [email, setEmail] = useState(usuario.email);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const novoUsername = limparUsername(username);
  const emailNovo = email.trim().toLowerCase() !== usuario.email;
  const mudou = nome.trim() !== usuario.nome || novoUsername !== (usuario.username ?? '') || emailNovo;

  async function salvar() {
    setErro('');
    if (!nome.trim()) return setErro('Informe o nome.');
    if (novoUsername && !USERNAME.test(novoUsername)) {
      return setErro('O username vai de 3 a 30 caracteres: letras sem acento, números, ponto ou _.');
    }
    if (emailNovo && !senha) return setErro('Para trocar o e-mail, digite a sua senha atual.');
    const campos = { nome: nome.trim(), username: novoUsername || null };
    if (emailNovo) Object.assign(campos, { email: email.trim(), senha_atual: senha });
    setSalvando(true);
    try {
      const r = await salvarPerfil(campos);
      aoSalvar(r);
      setNome(r.usuario.nome);
      setUsername(r.usuario.username ?? '');
      setEmail(r.usuario.email);
      setSenha('');
      toast(emailNovo ? 'Conta salva. Use o e-mail novo para entrar.' : 'Conta salva.');
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Bloco titulo="Perfil" descricao="Seu nome aparece no menu e nas saudações do app.">
      <form noValidate className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); salvar(); }}>
        <label className={campo}>
          <span className={campoRotulo}>Nome</span>
          <input className={campoInput()} value={nome} maxLength={80} autoComplete="name" onChange={e => setNome(e.target.value)} />
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Username <small>(opcional)</small></span>
          <span className={campoMoeda}>
            <span className={campoMoedaPrefixo} aria-hidden="true">@</span>
            <input className={campoInput('moeda')} value={username} maxLength={31} autoComplete="username" autoCapitalize="none" spellCheck={false}
                   placeholder="seu.nome" onChange={e => setUsername(e.target.value)} />
          </span>
          <span className="text-xs text-texto-3">De 3 a 30 caracteres: letras sem acento, números, ponto ou _.</span>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>E-mail <small>(é o seu login)</small></span>
          <input className={campoInput()} type="email" value={email} maxLength={200} autoComplete="email" onChange={e => setEmail(e.target.value)} />
        </label>
        {emailNovo && (
          <CampoSenha rotulo="Senha atual" dica="(pedida para trocar o e-mail)" valor={senha} aoMudar={setSenha} autoComplete="current-password" />
        )}
        {erro && <p className={classeErro} role="alert">{erro}</p>}
        <button type="submit" className={cx(btn('marca'), 'self-start')} disabled={!mudou || salvando}>
          <Icone nome={salvando ? 'relogio' : 'check'} />{salvando ? 'Salvando…' : 'Salvar'}
        </button>
      </form>
    </Bloco>
  );
}

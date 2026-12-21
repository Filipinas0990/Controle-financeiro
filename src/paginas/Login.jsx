import { useEffect, useState } from 'react';
import { entrar } from '../lib/sessao.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro, eyebrow } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Logo, logo, NOME_APP } from '../componentes/Logo.jsx';

/* Cada conta é pessoal ou de empresa: o login lê o tipo dela e abre o
   espaço certo, sem escolha nesta tela. */

const VANTAGENS = [
  'Conta pessoal ou de empresa: cada uma abre no seu espaço',
  'Aviso das contas que vencem nos próximos dias',
  'Projeções e relatórios para decidir antes do fim do mês',
];

// Do azul do logo ao azul-marinho, com brilhos suaves por cima.
const FUNDO_MARCA = 'bg-marca-900 bg-[radial-gradient(circle_at_85%_110%,rgb(147_197_253/0.18),transparent_45%),radial-gradient(circle_at_0%_0%,rgb(0_71_186/0.85),transparent_65%)]';

export function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

  useEffect(() => { document.title = NOME_APP; }, []);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEntrando(true);
    const falha = await entrar(email, senha);
    setEntrando(false);
    if (falha) setErro(falha);
  }

  return (
    <div className="grid min-h-dvh grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <section className={cx('hidden flex-col justify-between gap-10 px-[clamp(32px,5vw,72px)] py-12 text-white md:flex', FUNDO_MARCA)}>
        <div className={logo(true)}><Logo claro /></div>
        <div className="animate-surgir">
          <p className={eyebrow('claro')}>Finanças pessoais e da empresa</p>
          <h1 className="mt-3.5 mb-7 max-w-[14ch] font-titulo text-hero font-normal leading-[1.08] tracking-[-0.02em]">Seu dinheiro, em perspectiva.</h1>
          <ul className="flex flex-col gap-3.5">
            {VANTAGENS.map(v => (
              <li key={v} className="flex items-center gap-3 text-white/86">
                <span className="inline-flex size-6.5 shrink-0 items-center justify-center rounded-full bg-celeste/16 text-celeste [&_svg]:size-3.75 [&_svg]:stroke-[2.4]">
                  <Icone nome="check" />
                </span>
                {v}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-white/55">Feito por Filipe Oliveira · João 16:33</p>
      </section>

      <section className="grid place-items-center bg-superficie px-6 py-8">
        <form className="flex w-full max-w-95 flex-col gap-4" noValidate onSubmit={enviar}>
          <div className={cx(logo(), 'mb-3 md:hidden')}><Logo /></div>
          <h2 className="text-2xl font-extrabold tracking-tighter">Bem-vindo de volta</h2>
          <p className="-mt-2.5 mb-2 text-texto-2">Entre com sua conta: ela já abre no seu espaço, pessoal ou da empresa.</p>
          <label className={campo}>
            <span className={campoRotulo}>E-mail</span>
            <input className={campoInput()} type="email" id="login-email" autoComplete="email" placeholder="seu@email.com" required
                   value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <label className={campo}>
            <span className={campoRotulo}>Senha</span>
            <input className={campoInput()} type="password" autoComplete="current-password" placeholder="••••••••" required
                   value={senha} onChange={e => setSenha(e.target.value)} />
          </label>
          <p className={classeErro} role="alert">{erro}</p>
          <button className={btn('primario', { tamanho: 'grande', bloco: true })} type="submit" disabled={entrando}>
            {entrando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { entrar, entrarDemo } from '../lib/sessao.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro, eyebrow } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Logo, logo } from '../componentes/Logo.jsx';

/* Cada conta é pessoal ou de empresa: o login lê o tipo dela e abre o
   espaço certo, sem escolha nesta tela. Só a demonstração pergunta. */

const VANTAGENS = [
  'Conta pessoal ou de empresa: cada uma abre no seu espaço',
  'Aviso das contas que vencem nos próximos dias',
  'Projeções e relatórios para decidir antes do fim do mês',
];

const DEMOS = [
  { tipo: 'pessoal', rotulo: 'Pessoal', icone: 'usuario' },
  { tipo: 'empresa', rotulo: 'Empresa', icone: 'predio' },
];

// Brilhos suaves sobre o verde-escuro do painel da marca.
const FUNDO_MARCA = 'bg-verde-800 bg-[radial-gradient(circle_at_85%_110%,rgb(143_220_178/0.16),transparent_45%),radial-gradient(circle_at_0%_0%,rgb(255_255_255/0.06),transparent_40%)]';

export function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

  useEffect(() => { document.title = 'Controle Financeiro'; }, []);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEntrando(true);
    const falha = await entrar(email, senha);
    setEntrando(false);
    if (falha) setErro(falha);
  }

  return (
    <div className="grid min-h-screen grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <section className={cx('hidden flex-col justify-between gap-10 px-[clamp(32px,5vw,72px)] py-12 text-white md:flex', FUNDO_MARCA)}>
        <div className={logo(true)}><Logo claro /></div>
        <div className="animate-surgir">
          <p className={eyebrow('claro')}>Finanças pessoais e da empresa</p>
          <h1 className="mt-3.5 mb-7 max-w-[14ch] text-hero font-extrabold leading-[1.08] tracking-tighter">Seu dinheiro, em perspectiva.</h1>
          <ul className="flex flex-col gap-3.5">
            {VANTAGENS.map(v => (
              <li key={v} className="flex items-center gap-3 text-white/86">
                <span className="inline-flex size-6.5 shrink-0 items-center justify-center rounded-full bg-menta/16 text-menta [&_svg]:size-3.75 [&_svg]:stroke-[2.4]">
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
          <div className="flex items-center gap-3 text-xs text-texto-3 before:h-px before:flex-1 before:bg-borda before:content-[''] after:h-px after:flex-1 after:bg-borda after:content-['']">
            <span>ou explore com dados de exemplo</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {DEMOS.map(d => (
              <button key={d.tipo} className={btn('secundario', { tamanho: 'grande', bloco: true })} type="button" onClick={() => entrarDemo(d.tipo)}>
                <span><Icone nome={d.icone} /></span>{d.rotulo}
              </button>
            ))}
          </div>
          <p className="text-center text-xs text-texto-3">Na demonstração nada é salvo: os dados somem ao sair.</p>
        </form>
      </section>
    </div>
  );
}

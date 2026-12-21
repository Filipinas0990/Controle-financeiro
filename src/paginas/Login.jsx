import { useEffect, useState } from 'react';
import { entrar } from '../lib/sessao.js';
import { cx } from '../estilos/classes.js';
import { EmblemaKelmor, NOME_APP } from '../componentes/Logo.jsx';

/* ------------------------------------------------------------------ *
 *  Login (tela escura)
 *
 *  À esquerda, a apresentação com um exemplo do painel; à direita,
 *  Entrar | Criar conta. Não há cadastro pelo app: "Criar conta" só
 *  explica que as contas são criadas pelo desenvolvedor. Cada conta é
 *  pessoal ou de empresa e já abre no espaço certo.
 * ------------------------------------------------------------------ */

const OURO = 'bg-[#d9a441] text-[#1b1406] not-disabled:hover:bg-[#e4b354]';
const ROTULO = 'font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8f8a80]';
const CAMPO = cx(
  'h-12 w-full rounded-lg border border-white/12 bg-white/[0.03] px-3.5 text-[15px] text-[#f4f1ea] placeholder:text-white/25',
  'outline-none transition-colors duration-150 focus:border-[#d9a441]/70 focus:bg-white/[0.05] focus:ring-3 focus:ring-[#d9a441]/15',
  'autofill:shadow-[inset_0_0_0_1000px_#22262e] autofill:[-webkit-text-fill-color:#f4f1ea]',
);

// Azul-marinho da Kelmor, com o azul do logo brilhando no alto e um fio dourado embaixo.
const FUNDO_ESQUERDA = cx(
  'bg-[#0a1528]',
  'bg-[radial-gradient(ellipse_at_10%_0%,rgb(0_71_186/0.55),transparent_55%),radial-gradient(ellipse_at_100%_100%,rgb(217_164_65/0.10),transparent_50%)]',
);
// Rótulos em mono sobre o azul (tom frio, em vez do cinza quente da direita).
const ROTULO_AZUL = 'font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8ea2c8]';

const EXEMPLO = [
  { cor: 'bg-[#7aa2f7]', texto: 'Conta de luz vence', valor: 'amanhã', forte: true },
  { cor: 'bg-[#f0965a]', texto: 'Mercado do mês', valor: 'R$ 612' },
  { cor: 'bg-[#b48ef0]', texto: 'Reserva de emergência', valor: '62%' },
  { cor: 'bg-[#8fd07a]', texto: 'Sobra do orçamento', valor: 'R$ 840' },
];

export function Login() {
  const [aba, setAba] = useState('entrar');

  useEffect(() => { document.title = NOME_APP; }, []);

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-[#121212] text-[#f4f1ea] [color-scheme:dark] lg:grid-cols-2">
      <Apresentacao />

      <section className="flex flex-col items-center justify-center px-6 py-10 sm:px-10">
        <div className="flex w-full max-w-[400px] flex-col">
          <Marca className="mb-10 lg:hidden" />

          <div className="mb-8 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.02] p-1" role="tablist" aria-label="Entrar ou criar conta">
            {[['entrar', 'Entrar'], ['criar', 'Criar conta']].map(([id, rotulo]) => (
              <button
                key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)}
                className={cx(
                  'h-11 rounded-lg border text-[14px] font-medium cursor-pointer transition-colors duration-150',
                  aba === id ? 'border-white/20 bg-[#1d1d1d] text-[#f4f1ea]' : 'border-transparent text-white/65 hover:text-white',
                )}
              >
                {rotulo}
              </button>
            ))}
          </div>

          {aba === 'entrar' ? <Entrar /> : <CriarConta aoEntrar={() => setAba('entrar')} />}
        </div>
      </section>
    </div>
  );
}

function Marca({ className = '', azul = false }) {
  return (
    <div className={cx('flex items-center gap-3', className)}>
      <EmblemaKelmor className={cx('size-7 rounded-full', azul && 'ring-2 ring-white/15')} />
      <span className="font-titulo text-[21px] leading-none text-[#f4f1ea]">{NOME_APP}</span>
      <span className={cx(azul ? ROTULO_AZUL : ROTULO, 'ml-1 text-[10px] tracking-[0.18em] max-sm:hidden')}>Pessoal e empresa</span>
    </div>
  );
}

function Apresentacao() {
  return (
    <section className={cx('relative hidden overflow-hidden px-10 py-[clamp(40px,7vh,88px)] lg:flex', FUNDO_ESQUERDA)}>
      <CurvaDeFundo />
      <div className="relative mx-auto flex w-full max-w-[440px] flex-col">
        <Marca azul />

        <div className="mt-[clamp(40px,7vh,64px)] animate-surgir">
          <p className={ROTULO_AZUL}>Seu dinheiro, em ordem</p>
          <h1 className="mt-5 font-titulo text-[clamp(40px,3.4vw,50px)] font-normal leading-[1.05] tracking-[-0.02em] text-[#f4f1ea]">
            Seu dinheiro, em perspectiva.
          </h1>
          <p className="mt-6 text-[18px] leading-[1.6] text-[#b4c0d6]">
            Entradas, saídas, contas a vencer, metas e relatórios no mesmo painel. Lance por foto, PDF ou mensagem e confira antes de gravar.
          </p>

          <p className={cx(ROTULO_AZUL, 'mt-11')}>Exemplo</p>
          <div className="mt-4 rounded-xl border border-white/12 bg-[#0d1b33]/70 px-4.5 pt-4 pb-2 shadow-[0_20px_50px_rgb(0_0_0/0.25)] backdrop-blur-[2px]">
            <p className={cx(ROTULO_AZUL, 'text-[10px] tracking-[0.2em]')}>Hoje · próximos passos</p>
            <ul className="mt-3">
              {EXEMPLO.map(item => (
                <li key={item.texto} className="flex items-center gap-3 border-t border-white/8 py-2.75 first:border-t-0">
                  <span className={cx('size-2 shrink-0 rounded-full', item.cor)} aria-hidden="true" />
                  <span className={cx('min-w-0 flex-1 truncate text-[13.5px] text-[#ece8e0]', item.forte && 'font-semibold')}>{item.texto}</span>
                  <span className="font-mono text-[11px] text-[#9fb0d0]">{item.valor}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className={cx(ROTULO_AZUL, 'mt-auto pt-12')}>Feito por Filipe Oliveira · João 16:33</p>
      </div>
    </section>
  );
}

/** Curva de saldo subindo, bem apagada, no pé do painel. */
function CurvaDeFundo() {
  return (
    <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] w-full" viewBox="0 0 800 400" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="login-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b82f6" stopOpacity="0.16" />
          <stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 330 C 90 320, 140 290, 220 296 S 360 250, 430 236 S 560 170, 640 150 S 740 92, 800 70 L 800 400 L 0 400 Z" fill="url(#login-area)" />
      <path d="M0 330 C 90 320, 140 290, 220 296 S 360 250, 430 236 S 560 170, 640 150 S 740 92, 800 70" fill="none" stroke="#7aa2f7" strokeOpacity="0.35" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <path d="M0 396 C 160 392, 260 386, 360 380 S 540 352, 620 336 S 740 300, 800 282" fill="none" stroke="#d9a441" strokeOpacity="0.28" strokeWidth="1.25" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Entrar() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);
  const [esqueci, setEsqueci] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEntrando(true);
    const falha = await entrar(email, senha);
    setEntrando(false);
    if (falha) setErro(falha);
  }

  return (
    <form className="flex flex-col" noValidate onSubmit={enviar}>
      <h2 className="font-titulo text-[30px] font-normal leading-tight tracking-[-0.015em]">Bem-vindo de volta.</h2>
      <p className="mt-1.5 text-[15px] text-[#b3aea4]">Use o e-mail da sua conta.</p>

      <label className="mt-8 flex flex-col gap-2.5">
        <span className={ROTULO}>E-mail</span>
        <input className={CAMPO} type="email" id="login-email" autoComplete="email" placeholder="seu@email.com" required
               value={email} onChange={e => setEmail(e.target.value)} />
      </label>

      <label className="mt-6 flex flex-col gap-2.5">
        <span className={ROTULO}>Senha</span>
        <span className="relative block">
          <input className={cx(CAMPO, 'pr-24')} type={verSenha ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" required
                 value={senha} onChange={e => setSenha(e.target.value)} />
          <button type="button" onClick={() => setVerSenha(v => !v)} aria-label={verSenha ? 'Esconder senha' : 'Mostrar senha'}
                  className="absolute top-1/2 right-2 h-8 -translate-y-1/2 rounded-md px-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-white/55 cursor-pointer hover:bg-white/5 hover:text-white">
            {verSenha ? 'Esconder' : 'Mostrar'}
          </button>
        </span>
      </label>

      {erro && <p className="mt-4 text-[14px] text-[#f29486]" role="alert">{erro}</p>}

      <button type="submit" disabled={entrando}
              className={cx('mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg text-[14px] font-semibold cursor-pointer transition-colors duration-150 disabled:opacity-70', OURO)}>
        {entrando ? 'Entrando…' : <>Entrar <span aria-hidden="true">→</span></>}
      </button>

      <button type="button" onClick={() => setEsqueci(v => !v)} aria-expanded={esqueci}
              className="mt-6 self-start text-[14px] text-white/70 cursor-pointer hover:text-white">
        Esqueci minha senha
      </button>
      {esqueci && (
        <p className="mt-2 text-[14px] leading-relaxed text-[#b3aea4]">
          A senha é trocada pelo desenvolvedor. Fale com o Filipe Oliveira para receber uma nova; depois, você pode mudar em Ajustes.
        </p>
      )}
    </form>
  );
}

function CriarConta({ aoEntrar }) {
  return (
    <div className="flex flex-col">
      <h2 className="font-titulo text-[30px] font-normal leading-tight tracking-[-0.015em]">Quer uma conta?</h2>
      <p className="mt-1.5 text-[15px] text-[#b3aea4]">As contas são criadas pelo desenvolvedor.</p>

      <div className="mt-8 rounded-xl border border-[#d9a441]/25 bg-[#d9a441]/[0.06] px-5 py-4.5 text-[15px] leading-relaxed text-[#ece8e0]">
        Entre em contato com o desenvolvedor, <b className="font-semibold">Filipe Oliveira</b>, para criar a sua conta. Ela pode ser
        pessoal ou de empresa.
      </div>

      <button type="button" onClick={aoEntrar}
              className={cx('mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg text-[14px] font-semibold cursor-pointer transition-colors duration-150', OURO)}>
        Já tenho conta <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}

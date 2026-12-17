import { useEffect, useState } from 'react';
import { entrar, entrarDemo } from '../lib/sessao.js';
import { estado } from '../lib/estado.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro, eyebrow } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Logo, logo } from '../componentes/Logo.jsx';

/* Os dois espaços financeiros: a escolha no login decide qual abre. */
const ESPACOS = {
  pessoal: {
    rotulo:    'Pessoal',
    icone:     'usuario',
    descricao: 'Salário, casa e gastos do dia a dia',
    entrar:    'Entrar no Pessoal',
    chamada:   'Finanças pessoais',
    titulo:    'Seu dinheiro, em perspectiva.',
    vantagens: [
      'Salário, contas da casa e gastos do dia a dia',
      'Aviso das contas que vencem nos próximos dias',
      'Projeções para decidir antes do fim do mês',
    ],
  },
  empresa: {
    rotulo:    'Empresa',
    icone:     'predio',
    descricao: 'Caixa, clientes e despesas do negócio',
    entrar:    'Entrar na Empresa',
    chamada:   'Finanças da empresa',
    titulo:    'Sua empresa, em perspectiva.',
    vantagens: [
      'Caixa da empresa separado das contas pessoais',
      'Entradas e despesas do negócio por categoria',
      'Relatórios mensais e exportação em CSV',
    ],
  },
};

// Brilhos suaves sobre o verde-escuro do painel da marca.
const FUNDO_MARCA = 'bg-verde-800 bg-[radial-gradient(circle_at_85%_110%,rgb(143_220_178/0.16),transparent_45%),radial-gradient(circle_at_0%_0%,rgb(255_255_255/0.06),transparent_40%)]';

/** Cartão de escolha do espaço: rádio escondido + caixa visível. */
function OpcaoEspaco({ id, ativo, aoEscolher }) {
  const e = ESPACOS[id];
  return (
    <label className="relative cursor-pointer">
      <input type="radio" name="espaco" value={id} checked={ativo} onChange={() => aoEscolher(id)}
             className="peer absolute inset-0 m-0 cursor-pointer opacity-0" />
      <span className={cx(
        'flex h-full flex-col gap-1 rounded-xl border p-3.5 transition-[border-color,background-color,box-shadow] duration-150',
        'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-verde-600',
        ativo ? 'border-verde-600 bg-verde-50 shadow-opcao' : 'border-borda bg-superficie hover:border-verde-600/40',
      )}>
        <span className="mb-1.5 flex items-center justify-between">
          <span className={cx(
            'inline-flex size-9 items-center justify-center rounded-icone transition-colors duration-150',
            ativo ? 'bg-verde-700 text-white' : 'bg-superficie-2 text-texto-2',
          )}>
            <Icone nome={e.icone} />
          </span>
          <span className={cx(
            'inline-flex size-4.5 items-center justify-center rounded-full border-2 [&_svg]:size-2.75 [&_svg]:stroke-[3.2]',
            ativo ? 'border-verde-700 bg-verde-700 text-white' : 'border-borda bg-superficie',
          )}>
            {ativo && <Icone nome="check" />}
          </span>
        </span>
        <strong className="text-md text-texto">{e.rotulo}</strong>
        <span className="text-xs leading-[1.4] text-texto-2">{e.descricao}</span>
      </span>
    </label>
  );
}

export function Login() {
  const [espaco, setEspaco] = useState(estado.contexto);   // começa no último espaço usado
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);
  const atual = ESPACOS[espaco];

  useEffect(() => { document.title = 'Controle Financeiro'; }, []);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEntrando(true);
    const falha = await entrar(email, senha, espaco);
    setEntrando(false);
    if (falha) setErro(falha);
  }

  return (
    <div className="grid min-h-screen grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <section className={cx('hidden flex-col justify-between gap-10 px-[clamp(32px,5vw,72px)] py-12 text-white md:flex', FUNDO_MARCA)}>
        <div className={logo(true)}><Logo claro /></div>
        <div key={espaco} className="animate-surgir">
          <p className={eyebrow('claro')}>{atual.chamada}</p>
          <h1 className="mt-3.5 mb-7 max-w-[14ch] text-hero font-extrabold leading-[1.08] tracking-tighter">{atual.titulo}</h1>
          <ul className="flex flex-col gap-3.5">
            {atual.vantagens.map(v => (
              <li key={v} className="flex items-center gap-3 text-white/86">
                <span className="inline-flex size-6.5 items-center justify-center rounded-full bg-menta/16 text-menta [&_svg]:size-3.75 [&_svg]:stroke-[2.4]">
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
          <p className="-mt-2.5 mb-2 text-texto-2">Escolha o espaço e entre com sua conta.</p>
          <fieldset className="grid grid-cols-2 gap-2.5">
            <legend className={cx(campoRotulo, 'mb-2')}>Qual espaço você quer abrir?</legend>
            {Object.keys(ESPACOS).map(id => (
              <OpcaoEspaco key={id} id={id} ativo={espaco === id} aoEscolher={setEspaco} />
            ))}
          </fieldset>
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
            {entrando ? 'Entrando…' : atual.entrar}
          </button>
          <div className="flex items-center gap-3 text-xs text-texto-3 before:h-px before:flex-1 before:bg-borda before:content-[''] after:h-px after:flex-1 after:bg-borda after:content-['']">
            <span>ou</span>
          </div>
          <button className={btn('secundario', { tamanho: 'grande', bloco: true })} type="button" onClick={() => entrarDemo(espaco)}>
            <span><Icone nome="brilho" /></span>Explorar com dados de exemplo
          </button>
          <p className="text-center text-xs text-texto-3">Na demonstração nada é salvo: os dados somem ao sair.</p>
        </form>
      </section>
    </div>
  );
}

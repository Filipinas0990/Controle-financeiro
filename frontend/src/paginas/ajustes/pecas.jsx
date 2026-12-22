import { useState } from 'react';
import { campo, campoInput, campoRotulo } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';

/* Peças comuns das abas de Ajustes. */

/** Cartão de uma seção: título, explicação e o conteúdo. */
export function Bloco({ titulo, descricao, acao, children }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-borda/80 bg-superficie p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="text-md font-bold">{titulo}</h2>
          {descricao && <p className="mt-0.5 text-sm text-texto-2">{descricao}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

export function AvisoDemo() {
  return (
    <p className="rounded-xl bg-superficie-2 px-4 py-3 text-sm text-texto-2">
      Na demonstração os ajustes da conta ficam desligados. Entre na sua conta para configurar.
    </p>
  );
}

/** Campo de senha com o botão de mostrar/esconder. */
export function CampoSenha({ rotulo, valor, aoMudar, autoComplete, dica }) {
  const [ver, setVer] = useState(false);
  return (
    <label className={campo}>
      <span className={campoRotulo}>{rotulo}{dica && <> <small>{dica}</small></>}</span>
      <span className="relative block">
        <input className={`${campoInput()} pr-11`} type={ver ? 'text' : 'password'} value={valor}
               autoComplete={autoComplete} spellCheck={false} onChange={e => aoMudar(e.target.value)} />
        <button type="button" onClick={() => setVer(v => !v)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}
                className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-texto-3 cursor-pointer hover:bg-superficie-2 hover:text-texto [&_svg]:size-4.5">
          <Icone nome={ver ? 'olho-fechado' : 'olho'} />
        </button>
      </span>
    </label>
  );
}

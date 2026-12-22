import { useEffect, useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { useRota } from '../../hooks/useRota.js';
import { carregarConta } from '../../lib/conta.js';
import { traduzirErro } from '../../lib/erros.js';
import { cx, erro as classeErro, tituloPagina } from '../../estilos/classes.js';
import { AvisoDemo } from './pecas.jsx';
import { AbaConta } from './AbaConta.jsx';
import { AbaSenha } from './AbaSenha.jsx';
import { AbaMetas } from './AbaMetas.jsx';
import { AbaCategorias } from './AbaCategorias.jsx';
import { AbaIa } from './AbaIa.jsx';
import { AbaMenu } from './AbaMenu.jsx';
import { AbaTreinos } from './AbaTreinos.jsx';

/* ------------------------------------------------------------------ *
 *  Ajustes (#/ajustes/<aba>)
 *
 *  Um cartão com abas: conta (nome, @, e-mail), áreas do menu, senha, metas
 *  financeiras, categorias, Treinos e a chave da IA. A aba fica na URL, então
 *  dá para mandar alguém direto para ela (o aviso de chave usa #/ajustes/ia).
 *  Na demonstração só Categorias funciona.
 * ------------------------------------------------------------------ */

const ABAS = [
  ['conta', 'Conta'],
  ['menu', 'Menu'],
  ['senha', 'Senha'],
  ['metas', 'Metas financeiras'],
  ['categorias', 'Categorias'],
  ['treinos', 'Treinos'],
  ['ia', 'IA'],
];

export function Ajustes() {
  const estado = useEstado();
  const rota = useRota();
  const pedida = rota.split('/')[1];
  const aba = ABAS.some(([id]) => id === pedida) ? pedida : 'conta';

  // GET /api/v1/conta: perfil e situação da IA (usados por Conta e Chave da IA).
  const [conta, setConta] = useState(null);
  const [erroCarga, setErroCarga] = useState('');
  useEffect(() => {
    if (estado.demo) return undefined;
    let ativo = true;
    carregarConta()
      .then(r => { if (ativo) setConta(r); })
      .catch(falha => { if (ativo) setErroCarga(traduzirErro(falha)); });
    return () => { ativo = false; };
  }, [estado.demo]);

  let painel;
  if (aba === 'categorias') painel = <AbaCategorias />;
  else if (estado.demo) painel = <AvisoDemo />;
  else if (aba === 'senha') painel = <AbaSenha />;
  else if (aba === 'metas') painel = <AbaMetas />;
  else if (aba === 'menu') painel = <AbaMenu />;
  else if (aba === 'treinos') painel = <AbaTreinos />;
  else if (erroCarga) painel = <p className={classeErro} role="alert">{erroCarga}</p>;
  else if (!conta) painel = <p className="py-6 text-md text-texto-2">Carregando…</p>;
  else if (aba === 'ia') painel = <AbaIa ia={conta.ia} provedores={conta.provedores ?? []} aoSalvar={setConta} />;
  else painel = <AbaConta usuario={conta.usuario} aoSalvar={setConta} />;

  return (
    <section className="flex flex-col rounded-3xl border border-borda/80 bg-superficie shadow-card">
      <header className="border-b border-borda px-4 py-4 sm:px-7 sm:py-5">
        <h1 className={tituloPagina}>Ajustes</h1>
        <p className="mt-0.5 text-sm text-texto-2">Sua conta, o que aparece no menu, senha, metas financeiras, categorias, treinos e a chave da IA.</p>
      </header>

      <nav className="flex gap-6 overflow-x-auto border-b border-borda px-4 [scrollbar-width:none] sm:gap-9 sm:px-7" role="tablist" aria-label="Ajustes">
        {ABAS.map(([id, rotulo]) => {
          const ativa = aba === id;
          return (
            <a
              key={id} href={`#/ajustes/${id}`} role="tab" aria-selected={ativa}
              className={cx(
                '-mb-px shrink-0 whitespace-nowrap border-b-2 py-3.5 text-md no-underline',
                ativa ? 'border-marca-600 font-medium text-marca-600' : 'border-transparent text-texto-2 hover:text-texto',
              )}
            >
              {rotulo}
            </a>
          );
        })}
      </nav>

      <div className="flex max-w-3xl flex-col gap-5 px-4 pt-6 pb-7 sm:px-7 sm:pt-7" role="tabpanel">
        {painel}
      </div>
    </section>
  );
}

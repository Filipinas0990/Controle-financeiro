import { useState } from 'react';
import { SENHA_MINIMA, trocarSenha } from '../../lib/conta.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx, erro as classeErro } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Bloco, CampoSenha } from './pecas.jsx';

/* Troca a senha pedindo a atual (dentro da aba Segurança). */

export function TrocarSenha({ aoTrocar }) {
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetida, setRepetida] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    if (!atual) return setErro('Digite a sua senha atual.');
    if (nova.length < SENHA_MINIMA) return setErro(`A senha nova precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
    if (nova !== repetida) return setErro('A senha nova e a repetição não conferem.');
    setSalvando(true);
    try {
      await trocarSenha(atual, nova);
      setAtual(''); setNova(''); setRepetida('');
      toast('Senha trocada. Os outros aparelhos foram desconectados.');
      aoTrocar();
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Bloco titulo="Trocar senha" descricao={`Use pelo menos ${SENHA_MINIMA} caracteres. Uma frase longa é mais fácil de lembrar e mais difícil de adivinhar.`}>
      <form noValidate className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); salvar(); }}>
        {/* Ajuda o gerenciador de senhas a saber de qual conta é a senha nova. */}
        <input type="text" name="username" autoComplete="username" className="hidden" readOnly tabIndex={-1} aria-hidden="true" />
        <CampoSenha rotulo="Senha atual" valor={atual} aoMudar={setAtual} autoComplete="current-password" />
        <CampoSenha rotulo="Senha nova" valor={nova} aoMudar={setNova} autoComplete="new-password" />
        <CampoSenha rotulo="Repita a senha nova" valor={repetida} aoMudar={setRepetida} autoComplete="new-password" />
        {erro && <p className={classeErro} role="alert">{erro}</p>}
        <button type="submit" className={cx(btn('marca'), 'self-start')} disabled={salvando || !atual || !nova}>
          <Icone nome={salvando ? 'relogio' : 'cadeado'} />{salvando ? 'Trocando…' : 'Trocar senha'}
        </button>
      </form>
    </Bloco>
  );
}

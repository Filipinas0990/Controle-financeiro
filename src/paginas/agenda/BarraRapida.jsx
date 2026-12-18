import { useState } from 'react';
import { interpretarTexto, quandoTexto } from '../../lib/agenda.js';
import { adicionarRapido } from '../../lib/acoes-agenda.js';
import { btn, cx, erro as classeErro } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';

/**
 * "Adicionar rápido": uma frase vira compromisso ("Dentista sexta 14h").
 * Enquanto a pessoa digita, mostra como a frase foi entendida.
 */
export function BarraRapida() {
  const [texto, setTexto]       = useState('');
  const [erro, setErro]         = useState('');
  const [salvando, setSalvando] = useState(false);
  const previa = texto.trim() ? interpretarTexto(texto) : null;

  async function enviar(e) {
    e.preventDefault();
    if (!texto.trim() || salvando) return;
    setSalvando(true);
    const falha = await adicionarRapido(texto);
    setSalvando(false);
    setErro(falha || '');
    if (!falha) setTexto('');
  }

  return (
    <div className="flex flex-col gap-1.5 print:hidden">
      <form
        onSubmit={enviar}
        className="flex items-center gap-3 rounded-2xl border border-verde-600/15 bg-verde-50 py-2 pr-2 pl-4 transition-colors focus-within:border-verde-600/50"
      >
        <Icone nome="mais" className="size-5 shrink-0 stroke-[2.2] text-verde-600" />
        <input
          className="h-9 min-w-0 flex-1 text-ellipsis bg-transparent text-sm text-texto placeholder:text-texto-2 focus:outline-none sem-hover:text-[16px]"
          placeholder={'Adicionar rápido… ex.: “Dentista sexta 14h” ou “Reunião amanhã às 9”'}
          aria-label="Adicionar compromisso rápido"
          autoComplete="off"
          maxLength={160}
          value={texto}
          onChange={e => { setTexto(e.target.value); setErro(''); }}
        />
        <button type="submit" className={btn('verde', { tamanho: 'md' })} disabled={salvando || !texto.trim()}>
          {salvando ? 'Salvando…' : 'Adicionar'}
        </button>
      </form>
      {erro
        ? <p className={cx(classeErro, 'px-1')} role="alert">{erro}</p>
        : previa?.titulo && (
          <p className="px-1 text-xs text-texto-2" aria-live="polite">
            Vai marcar <b className="text-texto">{previa.titulo}</b> para {quandoTexto(previa.data, previa.hora)}
            {!previa.hora && ' (dia todo)'}
          </p>
        )}
    </div>
  );
}

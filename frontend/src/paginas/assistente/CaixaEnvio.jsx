import { useLayoutEffect, useRef, useState } from 'react';
import { ACEITOS_CHAT, MAX_TEXTO } from '../../lib/assistente.js';
import { tipoDoArquivo } from '../../lib/extrato.js';
import { abrirModal } from '../../lib/modais.js';
import { btn, cx, iconeBtn } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { FichaAnexo } from './Mensagem.jsx';

/* ------------------------------------------------------------------ *
 *  Caixa de envio do chat
 *
 *  Campo que cresce com o texto, anexar (botão, arrastar na página ou
 *  colar um print com Ctrl+V), fichas dos anexos escolhidos e, quando o
 *  PDF pede, a senha. No computador Enter envia e Shift+Enter quebra a
 *  linha; no celular Enter quebra a linha e o botão envia.
 * ------------------------------------------------------------------ */

const ALTURA_MAX = 168;   // ~6 linhas; depois disso o campo rola

const anexoDoArquivo = arquivo => ({ tipo: tipoDoArquivo(arquivo) === 'imagem' ? 'imagem' : 'pdf', nome: arquivo.name || 'imagem colada' });

export function CaixaEnvio({
  refTexto, texto, aoTexto, arquivos, aoAdicionar, aoRemover, aoEnviar,
  ocupado, desligado, erro, pedirSenha, aoSenha, aoCancelarSenha,
}) {
  const entrada = useRef(null);
  const [senha, setSenha] = useState('');
  const podeEnviar = !ocupado && !desligado && (texto.trim().length > 0 || arquivos.length > 0);

  useLayoutEffect(() => {
    const el = refTexto.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, ALTURA_MAX)}px`;
  }, [texto, refTexto]);

  function aoTeclar(e) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    if (window.matchMedia('(hover: none)').matches) return;   // celular: Enter quebra a linha
    e.preventDefault();
    if (podeEnviar) aoEnviar();
  }

  function aoColar(e) {
    const colados = [...(e.clipboardData?.files || [])];
    if (colados.length) aoAdicionar(colados);
  }

  return (
    <div className="flex flex-col gap-2">
      {erro && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-vermelho-100 px-3.5 py-2.5 text-sm text-vermelho-700">
          <span className="min-w-0 flex-1">{erro.mensagem}</span>
          {erro.ofx && (
            <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('importar')}>
              <Icone nome="upload" />Abrir Importar extrato
            </button>
          )}
        </div>
      )}

      {pedirSenha && (
        <form
          className="flex flex-wrap items-center gap-2 rounded-xl bg-superficie-2 px-3.5 py-3 text-sm"
          onSubmit={e => { e.preventDefault(); if (senha) { aoSenha(senha); setSenha(''); } }}
        >
          <span className="basis-full text-texto-2">
            <b className="text-texto">{pedirSenha.errada ? 'Senha incorreta. Tente de novo.' : 'Este PDF tem senha.'}</b>{' '}
            Bancos costumam usar parte do CPF. A senha fica só no seu navegador: serve para abrir o arquivo e não é enviada.
          </span>
          <input
            type="password" autoComplete="off" autoFocus value={senha} onChange={e => setSenha(e.target.value)}
            aria-label="Senha do PDF" placeholder="Senha do PDF"
            className="h-9 min-w-0 flex-1 rounded-lg border border-borda-forte bg-superficie px-3 text-sm placeholder:text-texto-3 focus:border-marca-600 focus:outline-none focus:ring-3 focus:ring-marca-600/18 sem-hover:text-[16px]"
          />
          <button type="button" className={btn('fantasma', { tamanho: 'sm' })} onClick={() => { setSenha(''); aoCancelarSenha(); }}>Cancelar</button>
          <button type="submit" className={btn('marca', { tamanho: 'sm' })} disabled={!senha}>Abrir PDF</button>
        </form>
      )}

      <form
        className={cx(
          'flex flex-col gap-1.5 rounded-2xl border border-borda-forte bg-superficie p-1.5 shadow-card transition-[border-color,box-shadow] duration-150',
          'focus-within:border-marca-600 focus-within:ring-3 focus-within:ring-marca-600/18',
          desligado && 'opacity-60',
        )}
        onSubmit={e => { e.preventDefault(); if (podeEnviar) aoEnviar(); }}
      >
        {arquivos.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-1 pt-1">
            {arquivos.map((a, i) => (
              <FichaAnexo key={`${a.name}-${a.size}-${i}`} anexo={anexoDoArquivo(a)} aoRemover={ocupado ? undefined : () => aoRemover(i)} />
            ))}
          </div>
        )}
        <div className="flex items-end gap-1">
          <button
            type="button" className={cx(iconeBtn(), '[&_svg]:size-5')}
            onClick={() => entrada.current?.click()} disabled={ocupado || desligado}
            aria-label="Anexar foto, PDF ou CSV" title="Anexar foto, PDF ou CSV"
          >
            <Icone nome="clipe" />
          </button>
          <input
            ref={entrada} type="file" className="sr-only" accept={ACEITOS_CHAT} multiple tabIndex={-1}
            onChange={e => { aoAdicionar([...e.target.files]); e.target.value = ''; }}
          />
          <textarea
            ref={refTexto} rows={1} value={texto} maxLength={MAX_TEXTO}
            onChange={e => aoTexto(e.target.value)} onKeyDown={aoTeclar} onPaste={aoColar}
            disabled={desligado}
            placeholder={desligado ? 'Entre na sua conta para usar o assistente' : 'Escreva, cole um print ou anexe uma foto ou PDF…'}
            aria-label="Mensagem para o assistente"
            className="min-h-9.5 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-base leading-snug placeholder:text-texto-3 focus:outline-none disabled:cursor-not-allowed sem-hover:text-[16px]"
          />
          <button
            type="submit" disabled={!podeEnviar} aria-label="Enviar" title="Enviar"
            className="grid size-9.5 shrink-0 place-items-center rounded-xl bg-marca-600 text-sobre-marca cursor-pointer transition-colors duration-150 hover:bg-marca-800 disabled:cursor-default disabled:bg-borda-forte"
          >
            <Icone nome={ocupado ? 'relogio' : 'enviar'} className={cx('size-5 stroke-[2.2]', ocupado && 'animate-pulsar')} />
          </button>
        </div>
      </form>

      <p className="px-1 text-3xs text-texto-3">
        <span className="max-sm:hidden">Enter envia · Shift+Enter quebra a linha · </span>A IA pode errar: confira antes de lançar.
      </p>
    </div>
  );
}

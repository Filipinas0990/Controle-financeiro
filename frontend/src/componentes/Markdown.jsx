import { Fragment } from 'react';

/* ------------------------------------------------------------------ *
 *  Markdown pequeno, montado em elementos React (nunca innerHTML):
 *  títulos (#, ##, ###), listas (-, *, 1.), caixinhas (- [ ] / - [x]),
 *  citação (>), bloco de código (```), **negrito**, _itálico_, `código`,
 *  ~~riscado~~ e links [texto](https://…) ou https://… soltos.
 *  Com aoMarcar(indiceDaLinha), as caixinhas viram clicáveis.
 * ------------------------------------------------------------------ */

const LINK_SEGURO = /^https?:\/\//i;
const EM_LINHA = /(\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]|_[^_\s][^_]*_|\*[^*\s][^*]*\*)/g;

function emLinha(texto, chave) {
  const partes = texto.split(EM_LINHA);
  return partes.map((p, i) => {
    const k = `${chave}-${i}`;
    if (!p) return null;
    if (/^(\*\*|__)/.test(p) && p.length > 4) return <strong key={k}>{emLinha(p.slice(2, -2), k)}</strong>;
    if (p.startsWith('~~') && p.length > 4) return <s key={k}>{emLinha(p.slice(2, -2), k)}</s>;
    if (p.startsWith('`') && p.length > 2) return <code key={k} className="rounded bg-superficie-2 px-1 py-px font-mono text-[0.9em]">{p.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(p);
    if (link) {
      return LINK_SEGURO.test(link[2])
        ? <a key={k} href={link[2]} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-marca-700 underline-offset-2 hover:underline">{link[1]}</a>
        : <Fragment key={k}>{link[1]}</Fragment>;
    }
    if (LINK_SEGURO.test(p)) return <a key={k} href={p} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-semibold text-marca-700 underline-offset-2 hover:underline">{p}</a>;
    if (/^[_*][^_*]/.test(p) && /[_*]$/.test(p) && p.length > 2) return <em key={k}>{emLinha(p.slice(1, -1), k)}</em>;
    return <Fragment key={k}>{p}</Fragment>;
  });
}

export function Markdown({ texto, aoMarcar, className = '' }) {
  const linhas = String(texto ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocos = [];
  let i = 0;
  while (i < linhas.length) {
    const linha = linhas[i];
    if (/^```/.test(linha)) {
      const corpo = [];
      i++;
      while (i < linhas.length && !/^```/.test(linhas[i])) corpo.push(linhas[i++]);
      i++;
      blocos.push(<pre key={`b${i}`} className="overflow-x-auto rounded-lg bg-superficie-2 px-3 py-2 font-mono text-xs leading-relaxed">{corpo.join('\n')}</pre>);
      continue;
    }
    const titulo = /^(#{1,3})\s+(.*)$/.exec(linha);
    if (titulo) {
      const tam = ['text-lg font-bold', 'text-md font-bold', 'text-sm font-bold uppercase tracking-wide text-texto-2'][titulo[1].length - 1];
      blocos.push(<p key={`h${i}`} className={tam}>{emLinha(titulo[2], `h${i}`)}</p>);
      i++;
      continue;
    }
    if (/^\s*([-*]|\d+[.)])\s+/.test(linha)) {
      const ordenada = /^\s*\d+[.)]/.test(linha);
      const itens = [];
      while (i < linhas.length && /^\s*([-*]|\d+[.)])\s+/.test(linhas[i])) {
        const atual = i;
        const conteudo = linhas[i].replace(/^\s*([-*]|\d+[.)])\s+/, '');
        const caixa = /^\[( |x|X)\]\s*(.*)$/.exec(conteudo);
        itens.push(
          <li key={`i${atual}`} className={caixa ? 'flex list-none items-start gap-2 -ml-5' : ''}>
            {caixa ? (
              <>
                <input
                  type="checkbox"
                  className="mt-0.75 size-3.75 shrink-0 accent-marca-600"
                  checked={caixa[1] !== ' '}
                  disabled={!aoMarcar}
                  onChange={() => aoMarcar?.(atual)}
                  aria-label={caixa[2]}
                />
                <span className={caixa[1] !== ' ' ? 'text-texto-3 line-through' : ''}>{emLinha(caixa[2], `i${atual}`)}</span>
              </>
            ) : emLinha(conteudo, `i${atual}`)}
          </li>,
        );
        i++;
      }
      const Lista = ordenada ? 'ol' : 'ul';
      blocos.push(<Lista key={`l${i}`} className={ordenada ? 'list-decimal pl-5' : 'list-disc pl-5'}>{itens}</Lista>);
      continue;
    }
    if (/^>\s?/.test(linha)) {
      const citacao = [];
      while (i < linhas.length && /^>\s?/.test(linhas[i])) citacao.push(linhas[i++].replace(/^>\s?/, ''));
      blocos.push(<blockquote key={`q${i}`} className="border-l-3 border-borda-forte pl-3 text-texto-2">{emLinha(citacao.join(' '), `q${i}`)}</blockquote>);
      continue;
    }
    if (!linha.trim()) { i++; continue; }
    const paragrafo = [];
    while (i < linhas.length && linhas[i].trim() && !/^(```|#{1,3}\s|\s*([-*]|\d+[.)])\s+|>)/.test(linhas[i])) paragrafo.push(linhas[i++]);
    blocos.push(
      <p key={`p${i}`}>
        {paragrafo.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{emLinha(l, `p${i}-${j}`)}</Fragment>)}
      </p>,
    );
  }
  return <div className={`flex flex-col gap-2 text-md leading-relaxed text-texto break-words ${className}`}>{blocos}</div>;
}

/** Marca/desmarca a caixinha da linha `indice` do texto. */
export function alternarCaixa(texto, indice) {
  const linhas = String(texto ?? '').split('\n');
  linhas[indice] = linhas[indice].replace(/\[( |x|X)\]/, m => (m === '[ ]' ? '[x]' : '[ ]'));
  return linhas.join('\n');
}

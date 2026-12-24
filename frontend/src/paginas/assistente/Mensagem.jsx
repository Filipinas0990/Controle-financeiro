import { plural } from '../../lib/formato.js';
import { cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { CartaoProposta } from './CartaoProposta.jsx';
import { Mascote } from './Mascote.jsx';

/* ------------------------------------------------------------------ *
 *  Uma mensagem do chat: da pessoa (à direita, azul) ou do assistente
 *  (à esquerda, com o cartão de lançamentos quando houver).
 * ------------------------------------------------------------------ */

const custoTexto = usd => `US$ ${usd < 0.01
  ? usd.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
  : usd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** **negrito** vira <strong>; o resto é texto puro (o React escapa). */
function TextoSimples({ texto }) {
  return texto.split(/(\*\*[^*\n]+\*\*)/g).map((parte, i) => (
    /^\*\*[^*\n]+\*\*$/.test(parte) ? <strong key={i}>{parte.slice(2, -2)}</strong> : parte
  ));
}

export function Mensagem({ mensagem, contexto }) {
  return mensagem.papel === 'usuario'
    ? <DaPessoa m={mensagem} />
    : <DoAssistente m={mensagem} contexto={contexto} />;
}

function DaPessoa({ m }) {
  return (
    <div className={cx('flex flex-col items-end gap-1.5 transition-opacity', m.provisoria && 'opacity-70')}>
      {m.origem === 'telegram' && (
        <span className="inline-flex items-center gap-1 rounded-full bg-azul-100 px-2 py-0.5 text-2xs font-bold text-azul-700 [&_svg]:size-3">
          <Icone nome="telegram" />Telegram
        </span>
      )}
      {m.anexos?.length > 0 && (
        <div className="flex max-w-[88%] flex-wrap justify-end gap-1.5 sm:max-w-[70%]">
          {m.anexos.map((a, i) => <FichaAnexo key={i} anexo={a} />)}
        </div>
      )}
      {m.texto && (
        <p className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-marca-600 px-4 py-2.5 text-md leading-normal text-sobre-marca sm:max-w-[70%]">
          {m.texto}
        </p>
      )}
    </div>
  );
}

function DoAssistente({ m, contexto }) {
  return (
    <div className="flex items-start gap-2.5">
      <AvatarIa />
      <div className="flex min-w-0 max-w-[94%] flex-1 flex-col items-start gap-2 sm:max-w-[82%] xl:max-w-[70%]">
        {m.texto && (
          <p className="whitespace-pre-wrap break-words rounded-2xl rounded-tl-md bg-superficie-2 px-4 py-2.5 text-md leading-normal text-texto">
            <TextoSimples texto={m.texto} />
          </p>
        )}
        {m.proposta && <CartaoProposta mensagem={m} contexto={contexto} />}
        {m.custo_usd > 0 && <span className="px-1 text-3xs text-texto-3">{custoTexto(m.custo_usd)}</span>}
      </div>
    </div>
  );
}

function AvatarIa({ pensando = false }) {
  return <Mascote tamanho={34} animado={false} estado={pensando ? 'pensando' : 'parado'} className="-mt-0.5" />;
}

/** Balão de espera enquanto o arquivo é preparado ou a IA responde. */
export function Pensando({ texto }) {
  return (
    <div className="flex items-start gap-2.5" role="status">
      <AvatarIa pensando />
      <p className="flex items-center gap-2 rounded-2xl rounded-tl-md bg-superficie-2 px-4 py-2.5 text-md text-texto-2">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map(i => (
            <i key={i} className="size-1.5 animate-pulsar rounded-full bg-marca-600" style={{ animationDelay: `${i * 0.18}s` }} />
          ))}
        </span>
        {texto}
      </p>
    </div>
  );
}

/** Ficha de um anexo (foto, PDF, planilha). Com aoRemover, ganha um "x". */
export function FichaAnexo({ anexo, aoRemover }) {
  const detalhe = anexo.tipo === 'pdf' && anexo.paginas ? plural(anexo.paginas, 'pág.', 'págs.') : '';
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-borda bg-superficie-2 py-1 pr-1.5 pl-2 text-xs font-semibold text-texto-2 [&_svg]:size-4">
      <Icone nome={anexo.tipo === 'imagem' ? 'imagem' : 'documento'} />
      <span className="min-w-0 truncate" title={anexo.nome}>{anexo.nome}</span>
      {detalhe && <span className="shrink-0 font-medium text-texto-3">· {detalhe}</span>}
      {aoRemover && (
        <button
          type="button" onClick={aoRemover} aria-label={`Tirar ${anexo.nome}`}
          className="grid size-5 shrink-0 place-items-center rounded-md text-texto-3 cursor-pointer hover:bg-borda hover:text-texto [&_svg]:size-3.5"
        >
          <Icone nome="fechar" />
        </button>
      )}
    </span>
  );
}

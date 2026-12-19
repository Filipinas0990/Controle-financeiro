import { Icone } from '../../componentes/Icone.jsx';

/* ------------------------------------------------------------------ *
 *  Conversa vazia: o que o assistente faz e exemplos para começar.
 *  Tocar num exemplo põe o texto na caixa (não envia sozinho).
 * ------------------------------------------------------------------ */

const EXEMPLOS = {
  pessoal: ['Gastei 45 no mercado hoje', 'Recebi meu salário de 3.200', 'Paguei a luz, 182,40', 'Aluguel de 1.500 vence dia 10'],
  empresa: ['Vendi 350 no pix para a Ana', 'Paguei o DAS de 76,90', 'Recebi 2.000 de um cliente', 'Fornecedor de 1.200 vence dia 15'],
};

export function BoasVindas({ demo, contexto, aoEscolher }) {
  return (
    <div className="m-auto flex max-w-xl flex-col items-center gap-3 px-2 py-10 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-marca-50 text-marca-700 [&_svg]:size-7"><Icone nome="brilho" /></span>
      <strong className="text-xl tracking-tight">Oi! Eu ajudo a lançar suas entradas e saídas.</strong>
      <p className="max-w-[48ch] text-md text-texto-2">
        Escreva como você falaria, mande a foto de uma nota ou comprovante, ou o PDF de um extrato. Eu preparo os lançamentos e nada é gravado antes de você conferir.
      </p>
      {demo ? (
        <p className="mt-1 rounded-xl bg-superficie-2 px-4 py-3 text-sm text-texto-2">
          Na demonstração o assistente fica desligado. Entre na sua conta para usar.
        </p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {(EXEMPLOS[contexto] ?? EXEMPLOS.pessoal).map(t => (
              <button
                key={t} type="button" onClick={() => aoEscolher(t)}
                className="rounded-full border border-borda bg-superficie px-3.5 py-2 text-sm font-semibold text-texto-2 cursor-pointer transition-colors duration-150 hover:border-marca-600 hover:text-marca-700"
              >
                {t}
              </button>
            ))}
          </div>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-texto-3 [&_svg]:size-3.75">
            <Icone nome="clipe" />Fotos, PDF ou CSV: pelo clipe, arrastando para cá ou colando um print.
          </p>
        </>
      )}
    </div>
  );
}

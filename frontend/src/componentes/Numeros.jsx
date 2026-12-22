/**
 * Números lado a lado embaixo de um gráfico: itens = [[rotulo, valor], …].
 * Itens falsos (cond && [...]) são ignorados.
 */
export function Numeros({ itens }) {
  return (
    // Celular: dois por linha (o último ocupa a linha se sobrar sozinho), em vez de um embaixo do outro.
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] sm:gap-3 max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
      {itens.filter(Boolean).map(([rotulo, valor]) => (
        <div key={rotulo} className="flex min-w-0 flex-col gap-1 rounded-xl bg-superficie-2 px-3.5 py-3 sm:px-4 sm:py-3.5">
          <span className="text-xs text-texto-2">{rotulo}</span>
          <strong className="text-lg font-extrabold tracking-tight tabular-nums sm:text-xl">{valor}</strong>
        </div>
      ))}
    </div>
  );
}

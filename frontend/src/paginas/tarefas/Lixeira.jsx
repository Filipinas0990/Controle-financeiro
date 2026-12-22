import { useEstado } from '../../hooks/useEstado.js';
import { confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { DIAS_NA_LIXEIRA, codigo, restaurarTarefa, apagarDeVez, esvaziarLixeira, acharTarefa } from '../../lib/tarefas.js';
import { IconeEstado, abrirTarefa } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Lixeira: o que foi excluído fica 30 dias e depois some de vez (o
 *  servidor limpa ao ler). Dá para restaurar, apagar uma de vez ou
 *  esvaziar tudo. Subtarefas vão e voltam com a tarefa de cima.
 * ------------------------------------------------------------------ */

const avisar = falha => toast(traduzirErro(falha), 'erro');
const DIA = 864e5;

export function Lixeira() {
  const estado = useEstado();
  const itens = estado.tarefas
    .filter(t => t.excluida_em && !(t.pai_id && acharTarefa(t.pai_id)?.excluida_em))
    .sort((a, b) => String(b.excluida_em).localeCompare(String(a.excluida_em)));

  async function esvaziar() {
    const ok = await confirmar({
      titulo: 'Esvaziar a lixeira?',
      mensagem: `${itens.length === 1 ? 'A tarefa some' : `As ${itens.length} tarefas somem`} de vez, com subtarefas, comentários e histórico. Não dá para desfazer.`,
      botao: 'Esvaziar',
    });
    if (ok) esvaziarLixeira().then(() => toast('Lixeira esvaziada.')).catch(avisar);
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-titulo text-[26px] leading-tight tracking-[-0.01em] sm:text-[30px]">Lixeira</h1>
          <p className="mt-1 text-sm text-texto-2">Fica aqui por {DIAS_NA_LIXEIRA} dias e depois some de vez. Não conta no total da conta.</p>
        </div>
        {itens.length > 0 && <button type="button" className={cx(btn('secundario'), 'text-vermelho-600')} onClick={esvaziar}><Icone nome="lixeira" />Esvaziar lixeira</button>}
      </header>

      {!itens.length ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-borda-forte bg-superficie px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-superficie-2 text-texto-2"><Icone nome="lixeira" className="size-6" /></span>
          <p className="text-lg font-bold">Lixeira vazia</p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-borda/70 overflow-hidden rounded-2xl border border-borda bg-superficie shadow-card">
          {itens.map((t) => {
            const restam = Math.max(0, DIAS_NA_LIXEIRA - Math.floor((Date.now() - new Date(t.excluida_em).getTime()) / DIA));
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-2.5 px-3 py-2.5">
                <IconeEstado estado={t.estado} />
                <span className="font-mono text-2xs text-texto-3">{codigo(t)}</span>
                <button type="button" onClick={() => abrirTarefa(t.id)} className="min-w-0 flex-1 cursor-pointer truncate text-left text-md text-texto">{t.titulo}</button>
                <span className={cx('text-xs', restam <= 3 ? 'font-semibold text-vermelho-600' : 'text-texto-3')}>
                  {restam === 0 ? 'some hoje' : restam === 1 ? 'some amanhã' : `some em ${restam} dias`}
                </span>
                <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => restaurarTarefa(t.id).then(() => toast(`${codigo(t)} restaurada.`)).catch(avisar)}>
                  Restaurar
                </button>
                <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'text-vermelho-600')}
                        onClick={async () => { if (await confirmar({ titulo: `Apagar ${codigo(t)} de vez?`, mensagem: 'Não dá para desfazer.', botao: 'Apagar de vez' })) apagarDeVez(t.id).catch(avisar); }}>
                  Apagar de vez
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

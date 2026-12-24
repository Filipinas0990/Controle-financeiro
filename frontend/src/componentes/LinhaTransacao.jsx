import { useState } from 'react';
import { valorEfetivo } from '../lib/calculos.js';
import { infoCategoria } from '../lib/categorias.js';
import { fmt } from '../lib/formato.js';
import { dataCurta, hojeIso } from '../lib/datas.js';
import { alternarStatus, removerTransacao } from '../lib/acoes.js';
import { nomeLoja } from '../lib/empresa.js';
import { abrirModal } from '../lib/modais.js';
import { cx, iconeBtn } from '../estilos/classes.js';
import { Icone } from './Icone.jsx';

const BTN = (variante = 'padrao') => iconeBtn(variante, { tamanho: 'sm' });

/** Linha de lançamento (usada em todas as páginas). */
export function LinhaTransacao({ t, acoes = true }) {
  const [ocupado, setOcupado] = useState(false);
  const info     = infoCategoria(t.categoria, t.contexto, t.tipo);
  const entrada  = t.tipo === 'entrada';
  const valor    = valorEfetivo(t);
  const abatido  = valor < Number(t.valor);
  const pendente = t.status === 'pendente';
  const vencida  = pendente && t.dataEf < hojeIso();
  const daVenda  = t.origem === 'vendas';
  const loja     = t.loja_id ? nomeLoja(t.loja_id, '') : '';
  const rotuloStatus = pendente ? (entrada ? 'Marcar como recebido' : 'Marcar como pago') : 'Voltar para pendente';

  async function trocarStatus() {
    setOcupado(true);
    await alternarStatus(t);
    setOcupado(false);
  }

  return (
    <li className="group flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-b border-borda px-2 py-3 last:border-b-0 sm:flex-nowrap">
      <span
        className="grid size-9.5 shrink-0 place-items-center rounded-icone bg-[color-mix(in_srgb,var(--cor)_14%,transparent)] text-[var(--cor)] [&_svg]:size-4.25"
        style={{ '--cor': entrada ? 'var(--color-verde-600)' : 'var(--color-vermelho-600)' }}
      >
        <Icone nome={entrada ? 'seta-entrada' : 'seta-saida'} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-md font-semibold">{t.descricao}</span>
        <span className="text-xs text-texto-2">{info.rotulo} · {dataCurta(t.dataEf)}{loja && ` · ${loja}`}{abatido && ` · abatido de ${fmt(t.valor)}`}</span>
        {t.observacao && (
          <span className="inline-flex items-center gap-1.5 text-xs text-texto-3 [&_svg]:size-3.25 [&_svg]:shrink-0" title={t.observacao}>
            <Icone nome="comentario" />
            <span className="truncate">{t.observacao}</span>
          </span>
        )}
      </div>

      {/* Ações ficam antes do valor: os valores se alinham à direita, com o total do dia.
          No desktop aparecem ao passar o mouse; no toque, sempre. No celular vão para
          uma linha própria embaixo, com botões maiores para o dedo. */}
      {acoes && daVenda && (
        <a className={cx(BTN(), 'order-4 sm:order-none')} href="#/vendas" title="Soma das vendas do dia: mude em Vendas" aria-label={`Ver as vendas de ${t.descricao}`}><Icone nome="sacola" /></a>
      )}
      {acoes && !daVenda && (
        <div className="order-4 flex w-full justify-end gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 sem-hover:opacity-100 max-sm:[&>button]:size-9 sm:order-none sm:w-auto sm:gap-0.5">
          <button className={BTN(pendente ? 'confirmar' : 'padrao')} disabled={ocupado} onClick={trocarStatus}
                  title={rotuloStatus} aria-label={`${rotuloStatus}: ${t.descricao}`}>
            <Icone nome={pendente ? 'check' : 'relogio'} />
          </button>
          <button className={BTN()} onClick={() => abrirModal('transacao', { t })} title="Editar" aria-label={`Editar ${t.descricao}`}>
            <Icone nome="editar" />
          </button>
          {!entrada && valor > 0 && (
            <button className={BTN()} onClick={() => abrirModal('abatimento', { t })} title="Registrar abatimento" aria-label={`Registrar abatimento em ${t.descricao}`}>
              <Icone nome="abater" />
            </button>
          )}
          <button className={BTN('perigo')} onClick={() => removerTransacao(t)} title="Remover" aria-label={`Remover ${t.descricao}`}>
            <Icone nome="lixeira" />
          </button>
        </div>
      )}

      {/* Selo e valor: lado a lado no desktop; no celular o selo vai para baixo do
          valor, e a descrição fica com a largura toda que sobra. */}
      <div className="flex shrink-0 flex-col-reverse items-end gap-1 sm:flex-row sm:items-center sm:gap-3.5">
        {pendente && (
          <span className={cx(
            'inline-flex items-center gap-1.25 whitespace-nowrap rounded-full px-2.25 py-0.75 text-2xs font-bold [&_svg]:size-3.25',
            vencida ? 'bg-vermelho-100 text-vermelho-700' : 'bg-amarelo-100 text-amarelo-700',
          )}>
            <Icone nome={vencida ? 'alerta' : 'relogio'} />
            {vencida ? (entrada ? 'Atrasado' : 'Vencida') : entrada ? 'A receber' : 'A pagar'}
          </span>
        )}
        <span className={cx(
          'whitespace-nowrap text-md font-bold tabular-nums',
          entrada ? (pendente ? 'text-verde-600/75' : 'text-verde-700') : (pendente ? 'text-vermelho-600/75' : 'text-vermelho-600'),
        )}>
          {entrada ? '+' : '−'} {fmt(valor)}
        </span>
      </div>
    </li>
  );
}

import { useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { salvarCartao, apagarCartao, moverCartao, colunasDe, cartoesDe } from '../lib/tarefas.js';
import { CORES_CATEGORIA } from '../lib/categorias.js';
import { confirmar, fecharModal } from '../lib/modais.js';
import { traduzirErro } from '../lib/erros.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro, seletor } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { nomeEtiqueta, statusPrazo } from '../paginas/tarefas/temas.js';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela de um cartão de tarefa (estilo Trello): faixa da etiqueta,
 *  título, descrição, lista (permite mover entre colunas com um clique),
 *  prazo com status e seletor de etiqueta com nomes e confirmação.
 * ------------------------------------------------------------------ */

const CORES = CORES_CATEGORIA.slice(0, 8);

export function ModalCartaoTarefa({ id, cartaoId }) {
  const estado = useEstado();
  const cartao = estado.cartoes.find(c => c.id === cartaoId);
  const colunaAtual = cartao ? estado.colunas.find(c => c.id === cartao.coluna_id) : null;
  const colunas = colunaAtual ? colunasDe(colunaAtual.quadro_id) : [];

  const [titulo, setTitulo] = useState(cartao?.titulo ?? '');
  const [descricao, setDescricao] = useState(cartao?.descricao ?? '');
  const [prazo, setPrazo] = useState(cartao?.prazo ?? '');
  const [etiqueta, setEtiqueta] = useState(cartao?.etiqueta ?? null);
  const [colunaDestino, setColunaDestino] = useState(cartao?.coluna_id ?? '');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  if (!cartao) {
    return (
      <Modal id={id} titulo="Cartão não encontrado" tamanho="estreita">
        <p className="pb-4 text-md text-texto-2">Ele pode ter sido apagado em outra aba ou aparelho.</p>
      </Modal>
    );
  }

  const ehUltima = colunas.length > 0 && colunas.at(-1)?.id === (colunaDestino || cartao.coluna_id);
  const infoPrazo = statusPrazo(prazo || null, ehUltima);
  const colunaDestinoNome = colunas.find(c => c.id === (colunaDestino || cartao.coluna_id))?.nome;

  async function salvar() {
    const limpo = titulo.replace(/\s+/g, ' ').trim();
    if (!limpo) return setErro('Dê um título ao cartão.');
    setSalvando(true);
    try {
      await salvarCartao(cartao.id, {
        titulo: limpo.slice(0, 200),
        descricao: descricao.trim() ? descricao.slice(0, 2000) : null,
        prazo: prazo || null,
        etiqueta,
      });
      if (colunaDestino && colunaDestino !== cartao.coluna_id) {
        await moverCartao(cartao.id, colunaDestino, cartoesDe(colunaDestino).length);
      }
      fecharModal(id);
    } catch (falha) {
      setSalvando(false);
      setErro(traduzirErro(falha));
    }
  }

  async function apagar() {
    if (!(await confirmar({ titulo: 'Apagar este cartão?', mensagem: `"${cartao.titulo}" será apagado.` }))) return;
    fecharModal(id);
    apagarCartao(cartao.id).catch(falha => toast(traduzirErro(falha), 'erro'));
  }

  return (
    <Modal
      id={id}
      titulo="Cartão"
      subtitulo={colunaDestinoNome ? `Na lista ${colunaDestinoNome}` : undefined}
      tamanho="larga"
      aoEnviar={salvar}
      rodape={(
        <>
          <button
            type="button"
            className={cx(btn('fantasma'), 'text-vermelho-600 sm:mr-auto')}
            onClick={apagar}
            disabled={salvando}
          >
            <Icone nome="lixeira" />Apagar
          </button>
          <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)} disabled={salvando}>
            Cancelar
          </button>
          <button type="submit" className={btn('marca')} disabled={salvando}>
            <Icone nome="check" />{salvando ? 'Salvando…' : 'Salvar'}
          </button>
        </>
      )}
    >
      {/* Faixa de destaque quando há etiqueta */}
      {etiqueta && (
        <div className="flex items-center gap-2 -mt-1">
          <span
            className="h-2.5 flex-1 rounded-full transition-colors duration-150"
            style={{ background: etiqueta }}
            aria-hidden="true"
          />
          <span className="text-2xs font-bold text-texto-2">{nomeEtiqueta(etiqueta)}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:gap-5">
        {/* Coluna principal: título e descrição */}
        <div className="flex flex-col gap-3.5 sm:gap-4">
          <label className={campo}>
            <span className={campoRotulo}>Título</span>
            <input
              className={cx(campoInput(), 'font-semibold')}
              value={titulo}
              maxLength={200}
              onChange={e => { setTitulo(e.target.value); setErro(''); }}
              data-foco
            />
          </label>

          <label className={campo}>
            <span className={campoRotulo}>Descrição <small>(opcional)</small></span>
            <textarea
              className={cx(campoInput(), 'h-28 resize-y py-2.5 leading-relaxed sm:h-36')}
              value={descricao}
              maxLength={2000}
              onChange={e => setDescricao(e.target.value)}
              placeholder="Adicione detalhes, links ou o que precisa ser feito…"
            />
          </label>
        </div>

        {/* Coluna lateral: mover lista, prazo e etiqueta */}
        <div className="flex flex-col gap-4 rounded-2xl border border-borda/80 bg-superficie-2/70 p-3.5">
          {colunas.length > 1 && (
            <label className={campo}>
              <span className={campoRotulo}>Lista</span>
              <span className="relative block">
                <select
                  className={cx(seletor('campo'), 'h-10 text-sm font-semibold')}
                  value={colunaDestino}
                  onChange={e => setColunaDestino(e.target.value)}
                >
                  {colunas.map(c => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
                <Icone
                  nome="chev-baixo"
                  className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-texto-2"
                />
              </span>
            </label>
          )}

          <label className={campo}>
            <span className={campoRotulo}>Prazo <small>(opcional)</small></span>
            <input
              className={cx(campoInput(), 'h-10 px-3 text-sm')}
              type="date"
              value={prazo ?? ''}
              onChange={e => setPrazo(e.target.value)}
            />
            {infoPrazo && (
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-2xs font-bold [&_svg]:size-3.25', infoPrazo.classe)}>
                  <Icone nome={infoPrazo.icone} />
                  {infoPrazo.detalhe}
                </span>
                <button
                  type="button"
                  className="text-2xs font-semibold text-texto-2 cursor-pointer hover:text-texto hover:underline"
                  onClick={() => setPrazo('')}
                >
                  Remover
                </button>
              </div>
            )}
          </label>

          <fieldset className={campo}>
            <legend className={cx(campoRotulo, 'mb-1.5')}>Etiqueta</legend>
            <div className="grid grid-cols-4 gap-2">
              {CORES.map(c => {
                const selecionada = etiqueta === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEtiqueta(selecionada ? null : c)}
                    title={nomeEtiqueta(c)}
                    aria-label={`Etiqueta ${nomeEtiqueta(c)}`}
                    aria-pressed={selecionada}
                    className={cx(
                      'inline-grid h-8 w-full place-items-center rounded-lg text-white cursor-pointer transition-transform hover:scale-[1.04]',
                      selecionada && 'ring-2 ring-marca-600 ring-offset-2 ring-offset-superficie-2',
                    )}
                    style={{ background: c }}
                  >
                    {selecionada && <Icone nome="check" className="size-4" />}
                  </button>
                );
              })}
            </div>
            {etiqueta && (
              <button
                type="button"
                onClick={() => setEtiqueta(null)}
                className="mt-2 self-start text-2xs font-semibold text-texto-2 cursor-pointer hover:text-texto hover:underline"
              >
                Remover etiqueta
              </button>
            )}
          </fieldset>
        </div>
      </div>

      {erro && <p className={classeErro} role="alert">{erro}</p>}
    </Modal>
  );
}

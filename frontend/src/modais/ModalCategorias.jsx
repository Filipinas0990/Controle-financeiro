import { useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { categoriasDe } from '../lib/categorias.js';
import { db } from '../lib/db.js';
import { abrirModal } from '../lib/modais.js';
import { traduzirErro } from '../lib/erros.js';
import { toast } from '../lib/toasts.js';
import { btn, cx, iconeBtn } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { IconeCategoria } from '../componentes/IconeCategoria.jsx';
import { Alternador, OpcaoAlternador } from '../componentes/Alternador.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: categorias (gaveta lateral)
 *
 *  Saídas e entradas da conta: prontas (editar, esconder) e criadas
 *  (editar, apagar). "Outros" só se edita. As escondidas ficam numa seção
 *  à parte, com "Mostrar". Criar e editar abrem ModalCategoria; apagar,
 *  ModalApagarCategoria (escolhe para onde vão os lançamentos).
 * ------------------------------------------------------------------ */

export function ModalCategorias({ id, tipoInicial = 'saida' }) {
  const estado = useEstado();
  const contexto = estado.contexto;
  const [tipo, setTipo] = useState(tipoInicial);
  const [verEscondidas, setVerEscondidas] = useState(false);
  const [ocupada, setOcupada] = useState(null);   // código da categoria sendo escondida/mostrada

  const todas = categoriasDe(contexto, tipo, { escondidas: true });
  const visiveis = todas.filter(c => !c.escondida);
  const escondidas = todas.filter(c => c.escondida);

  async function esconder(c, escondida) {
    setOcupada(c.id);
    try {
      await db.salvarCategoria(tipo, c.id, { escondida });
      toast(escondida ? `"${c.rotulo}" foi escondida.` : `"${c.rotulo}" voltou para as listas.`);
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    } finally {
      setOcupada(null);
    }
  }

  return (
    <Modal
      id={id} titulo="Categorias" subtitulo={contexto === 'empresa' ? 'Minha empresa' : 'Minha vida financeira'}
      tamanho="larga" lateral
      rodape={(
        <button type="button" className={btn('marca')} onClick={() => abrirModal('categoria', { tipo })}>
          <Icone nome="mais" />Nova categoria
        </button>
      )}
    >
      <Alternador limpo aria-label="Tipo de categoria">
        <OpcaoAlternador limpo suave cor="saida" icone="seta-saida" rotulo="Saídas" name="tipo-categorias"
                         checked={tipo === 'saida'} onChange={() => setTipo('saida')} />
        <OpcaoAlternador limpo suave cor="entrada" icone="seta-entrada" rotulo="Entradas" name="tipo-categorias"
                         checked={tipo === 'entrada'} onChange={() => setTipo('entrada')} />
      </Alternador>

      <ul className="-mt-1 flex flex-col">
        {visiveis.map(c => (
          <Linha key={c.id} c={c} ocupada={ocupada === c.id}
                 aoEditar={() => abrirModal('categoria', { tipo, codigo: c.id })}
                 aoEsconder={c.pronta && c.id !== 'outros' ? () => esconder(c, true) : null}
                 aoApagar={!c.pronta ? () => abrirModal('apagar-categoria', { tipo, codigo: c.id }) : null} />
        ))}
      </ul>

      {escondidas.length > 0 && (
        <section className="flex flex-col">
          <button
            type="button" onClick={() => setVerEscondidas(v => !v)} aria-expanded={verEscondidas}
            className="flex items-center gap-1.5 self-start rounded-lg px-1 py-1 text-sm font-semibold text-texto-2 cursor-pointer hover:text-texto [&_svg]:size-4 [&_svg]:transition-transform"
          >
            <Icone nome="chev-dir" className={cx('size-4', verEscondidas && 'rotate-90')} />
            Escondidas ({escondidas.length})
          </button>
          {verEscondidas && (
            <ul className="flex flex-col opacity-75">
              {escondidas.map(c => (
                <Linha key={c.id} c={c} ocupada={ocupada === c.id}
                       aoEditar={() => abrirModal('categoria', { tipo, codigo: c.id })}
                       aoMostrar={() => esconder(c, false)} />
              ))}
            </ul>
          )}
        </section>
      )}

      <p className={modalInfo}>
        Renomear ou trocar a cor não muda os lançamentos antigos: eles continuam na mesma categoria.
        Esconder tira a categoria das listas, mas o histórico continua com ela.
      </p>
    </Modal>
  );
}

function Linha({ c, ocupada, aoEditar, aoEsconder, aoApagar, aoMostrar }) {
  return (
    <li className="flex items-center gap-3 border-b border-borda py-2.5 last:border-b-0">
      <IconeCategoria cat={c} pequeno />
      <span className="min-w-0 flex-1 truncate text-md font-semibold" title={c.rotulo}>{c.rotulo}</span>
      {c.pronta && <span className="rounded-full bg-superficie-2 px-2 py-0.5 text-2xs font-bold text-texto-2">Pronta</span>}
      <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={aoEditar}
              title="Editar" aria-label={`Editar ${c.rotulo}`}>
        <Icone nome="editar" />
      </button>
      {aoEsconder && (
        <button type="button" className={iconeBtn('padrao', { tamanho: 'sm' })} onClick={aoEsconder} disabled={ocupada}
                title="Esconder" aria-label={`Esconder ${c.rotulo}`}>
          <Icone nome="olho-fechado" />
        </button>
      )}
      {aoApagar && (
        <button type="button" className={iconeBtn('perigo', { tamanho: 'sm' })} onClick={aoApagar}
                title="Apagar" aria-label={`Apagar ${c.rotulo}`}>
          <Icone nome="lixeira" />
        </button>
      )}
      {aoMostrar && (
        <button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={aoMostrar} disabled={ocupada}>
          <Icone nome="olho" />Mostrar
        </button>
      )}
    </li>
  );
}

import { useRef, useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { db } from '../lib/db.js';
import { recarregar } from '../lib/carga.js';
import { categoriasDe, sugerirCategoria } from '../lib/categorias.js';
import { ACEITOS, lerExtrato, jaLancado, usaIa } from '../lib/extrato.js';
import { fmt, plural } from '../lib/formato.js';
import { dataCurta } from '../lib/datas.js';
import { traduzirErro } from '../lib/erros.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro, linkSeta } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Seletor } from '../componentes/Seletor.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: importar extrato
 *
 *  escolher → (senha do PDF) → lendo → revisar → salva.
 *  Nada entra no banco antes de a pessoa revisar e confirmar.
 * ------------------------------------------------------------------ */

const custoTexto = usd => (usd > 0
  ? `custou US$ ${usd < 0.01 ? usd.toLocaleString('pt-BR', { maximumFractionDigits: 4 }) : usd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  : '');

export function ModalImportar({ id }) {
  const estado = useEstado();
  const contexto = estado.contexto;

  const [etapa, setEtapa]         = useState('escolher');   // escolher | senha | lendo | revisar
  const [arquivos, setArquivos]   = useState([]);
  const [senha, setSenha]         = useState('');
  const [erro, setErro]           = useState('');
  const [itens, setItens]         = useState([]);
  const [leitura, setLeitura]     = useState(null);          // { origem, aviso, custoUsd }
  const [arrastando, setArrastando] = useState(false);
  const [salvando, setSalvando]   = useState(false);
  const entrada = useRef(null);

  async function ler(lista, senhaPdf) {
    setErro('');
    setArquivos(lista);
    setEtapa('lendo');
    try {
      const r = await lerExtrato(lista, { contexto, senha: senhaPdf });
      if (!r.lancamentos.length) {
        setErro(r.aviso || 'Não encontrei lançamentos neste arquivo.');
        setEtapa('escolher');
        return;
      }
      setItens(r.lancamentos.map((l, i) => {
        const duplicado = jaLancado(l, contexto);
        return { ...l, chave: i, duplicado, marcado: !duplicado };
      }));
      setLeitura({ origem: r.origem, aviso: r.aviso, custoUsd: r.custoUsd });
      setEtapa('revisar');
    } catch (falha) {
      if (falha?.name === 'SenhaPdf') {
        setErro(falha.errada ? 'Senha incorreta. Tente de novo.' : '');
        setEtapa('senha');
        return;
      }
      setErro(traduzirErro(falha));
      setEtapa('escolher');
    }
  }

  function escolher(lista) {
    const escolhidos = [...(lista || [])];
    if (entrada.current) entrada.current.value = '';   // escolher o mesmo arquivo de novo dispara onChange
    if (escolhidos.length) ler(escolhidos);
  }

  function mudarItem(chave, campos) {
    setItens(lista => lista.map(i => (i.chave === chave ? { ...i, ...campos } : i)));
  }

  function trocarTipo(item) {
    const tipo = item.tipo === 'entrada' ? 'saida' : 'entrada';
    mudarItem(item.chave, { tipo, categoria: sugerirCategoria(item.descricao, contexto, tipo) || '' });
  }

  const marcados = itens.filter(i => i.marcado);
  const todosMarcados = marcados.length === itens.length;
  const totalEntradas = marcados.filter(i => i.tipo === 'entrada').reduce((a, i) => a + i.valor, 0);
  const totalSaidas   = marcados.filter(i => i.tipo === 'saida').reduce((a, i) => a + i.valor, 0);
  const duplicados = itens.filter(i => i.duplicado).length;

  async function importar() {
    if (!marcados.length) return;
    setErro('');
    setSalvando(true);
    try {
      const { total, meses } = await db.importarTransacoes(marcados);
      await recarregar();
      fecharModal(id);
      toast(meses > 1 ? `${plural(total, 'lançamento importado', 'lançamentos importados')} em ${meses} meses.`
                      : `${plural(total, 'lançamento importado', 'lançamentos importados')}.`);
    } catch (falha) {
      setSalvando(false);
      setErro(traduzirErro(falha));
    }
  }

  let conteudo;
  let rodape = null;

  if (etapa === 'lendo') {
    conteudo = (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <Icone nome="relogio" className="size-8 animate-pulsar text-marca-600" />
        <p className="text-md font-semibold">{usaIa(arquivos) ? 'O Grok está lendo o extrato…' : 'Lendo o arquivo…'}</p>
        {usaIa(arquivos) && <p className="text-sm text-texto-2">Pode levar até um minuto.</p>}
      </div>
    );
  } else if (etapa === 'senha') {
    conteudo = (
      <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); if (senha) ler(arquivos, senha); }}>
        <div className={modalInfo}>
          <b>Este PDF tem senha.</b>
          <span>Bancos costumam usar parte do CPF. A senha fica só no seu navegador: serve para abrir o arquivo e não é enviada.</span>
        </div>
        <label className={campo}>
          <span className={campoRotulo}>Senha do PDF</span>
          <input className={campoInput()} type="password" autoComplete="off" value={senha} onChange={e => setSenha(e.target.value)} autoFocus />
        </label>
        {erro && <p className={classeErro} role="alert">{erro}</p>}
        <div className="flex justify-end gap-2.5">
          <button type="button" className={btn('fantasma')} onClick={() => { setErro(''); setSenha(''); setEtapa('escolher'); }}>Outro arquivo</button>
          <button type="submit" className={btn('marca')} disabled={!senha}>Abrir PDF</button>
        </div>
      </form>
    );
  } else if (etapa === 'revisar') {
    conteudo = (
      <>
        <div className="flex flex-col gap-1">
          <p className="text-md font-semibold">{plural(itens.length, 'lançamento encontrado', 'lançamentos encontrados')}</p>
          <p className="text-xs text-texto-2">
            {leitura.origem === 'ofx'
              ? 'Lido do arquivo OFX, sem custo. Confira antes de importar.'
              : `${['Lido pelo Grok', custoTexto(leitura.custoUsd)].filter(Boolean).join(' · ')}. Confira antes de importar: a IA pode errar.`}
          </p>
        </div>
        {leitura.aviso && (
          <div className={cx(modalInfo, 'flex-row items-start gap-2')}>
            <Icone nome="alerta" className="mt-0.5 size-4 text-amarelo-700" />
            <span>{leitura.aviso}</span>
          </div>
        )}
        {duplicados > 0 && (
          <p className="text-xs text-texto-2">
            {duplicados === 1 ? '1 lançamento parece' : `${duplicados} lançamentos parecem`} já estar no app (mesmo dia, valor e tipo) e {duplicados === 1 ? 'ficou desmarcado' : 'ficaram desmarcados'}.
          </p>
        )}
        <div className="flex items-center justify-between gap-3 border-b border-borda pb-2">
          <button type="button" className={linkSeta} onClick={() => setItens(lista => lista.map(i => ({ ...i, marcado: !todosMarcados })))}>
            {todosMarcados ? 'Desmarcar todos' : 'Marcar todos'}
          </button>
          <span className="text-xs text-texto-2 tabular-nums">
            <span className="text-verde-700">+ {fmt(totalEntradas)}</span> · <span className="text-vermelho-600">− {fmt(totalSaidas)}</span>
          </span>
        </div>
        <ul className="-mt-2 flex flex-col">
          {itens.map(item => (
            <ItemRevisao
              key={item.chave} item={item} contexto={contexto}
              aoMarcar={marcado => mudarItem(item.chave, { marcado })}
              aoCategoria={categoria => mudarItem(item.chave, { categoria })}
              aoTrocarTipo={() => trocarTipo(item)}
            />
          ))}
        </ul>
        {erro && <p className={classeErro} role="alert">{erro}</p>}
      </>
    );
    rodape = (
      <>
        <button type="button" className={btn('fantasma')} onClick={() => { setErro(''); setItens([]); setEtapa('escolher'); }} disabled={salvando}>
          Outro arquivo
        </button>
        <button type="button" className={btn('marca')} onClick={importar} disabled={salvando || !marcados.length}>
          <Icone nome={salvando ? 'relogio' : 'check'} />
          {salvando ? 'Importando…' : marcados.length ? `Importar ${plural(marcados.length, 'lançamento', 'lançamentos')}` : 'Nada marcado'}
        </button>
      </>
    );
  } else {
    conteudo = (
      <>
        <label
          className={cx(
            'flex flex-col items-center gap-2.5 rounded-2xl border-2 border-dashed px-6 py-10 text-center cursor-pointer transition-colors duration-150',
            arrastando ? 'border-marca-600 bg-marca-50' : 'border-borda-forte bg-superficie-2/50 hover:border-marca-600',
          )}
          onDragOver={e => { e.preventDefault(); setArrastando(true); }}
          onDragLeave={() => setArrastando(false)}
          onDrop={e => { e.preventDefault(); setArrastando(false); escolher(e.dataTransfer.files); }}
        >
          <span className="grid size-12 place-items-center rounded-full bg-marca-100 text-marca-700 [&_svg]:size-5.5"><Icone nome="upload" /></span>
          <span className="text-md font-semibold">Escolha ou arraste o extrato aqui</span>
          <span className="text-xs text-texto-2">OFX, PDF, CSV ou foto (pode escolher várias fotos juntas)</span>
          <input ref={entrada} type="file" className="sr-only" accept={ACEITOS} multiple onChange={e => escolher(e.target.files)} />
        </label>
        {erro && <p className={classeErro} role="alert">{erro}</p>}
        <div className={modalInfo}>
          <span><b>OFX (recomendado):</b> lido aqui mesmo, sem custo. Quase todo banco exporta: procure “Exportar extrato” e escolha OFX ou Money.</span>
          <span><b>PDF, foto ou CSV:</b> lido pelo Grok (IA), por uns centavos de dólar por extrato.</span>
          <span>Nada é salvo antes de você revisar.</span>
        </div>
      </>
    );
  }

  return (
    <Modal id={id} titulo="Importar extrato" subtitulo={contexto === 'empresa' ? 'Minha empresa' : 'Minha vida financeira'} tamanho="larga" lateral rodape={rodape}>
      {conteudo}
    </Modal>
  );
}

function ItemRevisao({ item, contexto, aoMarcar, aoCategoria, aoTrocarTipo }) {
  const entradaTipo = item.tipo === 'entrada';
  const categorias = categoriasDe(contexto, item.tipo);
  return (
    <li className={cx('flex items-start gap-3 border-b border-borda py-3 last:border-b-0 transition-opacity', !item.marcado && 'opacity-55')}>
      <input
        type="checkbox" className="mt-1 size-4.5 shrink-0 cursor-pointer accent-marca-600"
        checked={item.marcado} onChange={e => aoMarcar(e.target.checked)} aria-label={`Importar ${item.descricao}`}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-md font-semibold" title={item.descricao}>{item.descricao}</span>
          <strong className={cx('shrink-0 whitespace-nowrap text-md tabular-nums', entradaTipo ? 'text-verde-700' : 'text-vermelho-600')}>
            {entradaTipo ? '+' : '−'} {fmt(item.valor)}
          </strong>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-texto-2">
          <span className="w-12 tabular-nums">{dataCurta(item.data)}</span>
          <button
            type="button" onClick={aoTrocarTipo}
            title={entradaTipo ? 'Trocar para saída' : 'Trocar para entrada'}
            className={cx(
              'inline-flex h-8.5 items-center gap-1 rounded-lg border border-borda px-2.5 font-semibold cursor-pointer transition-colors hover:bg-superficie-2 [&_svg]:size-3.5',
              entradaTipo ? 'text-verde-700' : 'text-vermelho-600',
            )}
          >
            <Icone nome={entradaTipo ? 'seta-entrada' : 'seta-saida'} />{entradaTipo ? 'Entrada' : 'Saída'}
          </button>
          <Seletor tamanho="sm" value={item.categoria} onChange={e => aoCategoria(e.target.value)} aria-label={`Categoria de ${item.descricao}`}>
            <option value="">Sem categoria</option>
            {categorias.map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
          </Seletor>
          {item.duplicado && (
            <span className="rounded-full bg-amarelo-100 px-2 py-0.5 text-2xs font-bold text-amarelo-700">Já lançado?</span>
          )}
        </div>
      </div>
    </li>
  );
}

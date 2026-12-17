import { useRef, useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { db } from '../lib/db.js';
import { recarregar } from '../lib/carga.js';
import { categoriasDe, infoCategoria, sugerirCategoria } from '../lib/categorias.js';
import { lerValor } from '../lib/formato.js';
import { rotuloMes, hojeIso, isoLocal, chaveDe, chaveDoIso, anoDe, mesDe, diasNoMes } from '../lib/datas.js';
import { traduzirErro } from '../lib/erros.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import {
  btn, campo, campoInput, campoMoeda, campoMoedaPrefixo, campoRotulo, campos2, cx, erro as classeErro,
} from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Seletor } from '../componentes/Seletor.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: nova / editar transação
 * ------------------------------------------------------------------ */

const nomeEspaco = ctx => (ctx === 'empresa' ? 'Minha empresa' : 'Minha vida financeira');
const statusPelaData = data => (data > hojeIso() ? 'pendente' : 'pago');

/** Dia de hoje no mês aberto (ou o último dia, se o mês for mais curto). */
function dataPadrao(chave) {
  const hoje = new Date();
  if (chave === chaveDe(hoje)) return isoLocal(hoje);
  return isoLocal(new Date(anoDe(chave), mesDe(chave), Math.min(hoje.getDate(), diasNoMes(chave))));
}

/* Opções lado a lado (tipo, situação): rádios escondidos + caixa visível */

function Alternador({ children, ...props }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl border border-borda bg-superficie-2 p-1" role="radiogroup" {...props}>
      {children}
    </div>
  );
}

const COR_MARCADA = {
  saida:   'peer-checked:text-laranja-700',
  entrada: 'peer-checked:text-verde-700',
  neutra:  'peer-checked:text-texto',
};

function OpcaoAlternador({ cor = 'neutra', suave = false, icone, rotulo, ...input }) {
  return (
    <label className="relative cursor-pointer">
      <input type="radio" className="peer absolute inset-0 m-0 cursor-pointer opacity-0" {...input} />
      <span className={cx(
        'flex items-center justify-center gap-2 rounded-chip font-bold text-texto-2 [&>span]:inline-flex [&_svg]:size-4.25',
        'transition-[background-color,color,box-shadow] duration-150',
        'peer-checked:bg-superficie peer-checked:shadow-opcao',
        'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-verde-600',
        suave ? 'h-9 text-sm' : 'h-10 text-md',
        COR_MARCADA[cor],
      )}>
        <span><Icone nome={icone} /></span><span>{rotulo}</span>
      </span>
    </label>
  );
}

export function ModalTransacao({ id, t = null }) {
  const estado = useEstado();
  const editando = !!t;
  const contexto = t?.contexto || estado.contexto;

  const [tipo, setTipo]           = useState(t?.tipo || 'saida');
  const [descricao, setDescricao] = useState(t?.descricao || '');
  const [valor, setValor]         = useState(t ? Number(t.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');
  const [data, setData]           = useState(() => t?.dataEf || dataPadrao(estado.mesSel));
  const [categoria, setCategoria] = useState(t?.categoria || '');
  const [status, setStatus]       = useState(() => t?.status || statusPelaData(data));
  const [repetir, setRepetir]     = useState(false);
  const [qtd, setQtd]             = useState('12');
  const [erro, setErro]           = useState('');
  const [salvando, setSalvando]   = useState(false);

  // A pessoa escolheu: a sugestão automática não sobrescreve mais.
  const categoriaManual = useRef(!!t?.categoria);
  const statusManual    = useRef(editando);
  const campos = { descricao: useRef(null), valor: useRef(null), data: useRef(null), qtd: useRef(null) };

  const lista = categoriasDe(contexto, tipo);
  const extra = categoria && !lista.some(c => c.id === categoria) ? infoCategoria(categoria, contexto, tipo) : null;
  const entrada = tipo === 'entrada';

  function trocarTipo(novo) {
    setTipo(novo);
    const sugestao = categoriaManual.current ? categoria : sugerirCategoria(descricao, contexto, novo);
    setCategoria(sugestao || '');
  }

  function digitarDescricao(texto) {
    setDescricao(texto);
    if (!categoriaManual.current) setCategoria(sugerirCategoria(texto, contexto, tipo) || '');
  }

  function mudarData(nova) {
    setData(nova);
    // Data futura sugere "pendente"; a escolha manual sempre vence.
    if (!statusManual.current && nova) setStatus(statusPelaData(nova));
  }

  async function salvar() {
    setErro('');
    const dados = { tipo, descricao: descricao.trim(), valor: lerValor(valor), data, categoria: categoria || null, status };
    const repeticoes = !editando && repetir ? Math.round(Number(qtd)) : 1;
    const falhar = (mensagem, campo) => { setErro(mensagem); campo.current?.focus(); };

    if (!dados.descricao)                        return falhar('Informe a descrição.', campos.descricao);
    if (!(dados.valor > 0))                      return falhar('Informe um valor maior que zero.', campos.valor);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data)) return falhar('Informe a data.', campos.data);
    if (!(repeticoes >= 1 && repeticoes <= 24))  return falhar('Repita entre 2 e 24 meses.', campos.qtd);

    setSalvando(true);
    try {
      if (editando) await db.atualizarTransacao(t, dados);
      else          await db.criarTransacoes(dados, repeticoes);
      await recarregar();
    } catch (falha) {
      setSalvando(false);
      setErro(traduzirErro(falha));
      return;
    }
    const chave = chaveDoIso(dados.data);
    fecharModal(id);
    toast(editando               ? 'Transação atualizada.'
        : repeticoes > 1         ? `Transação lançada em ${repeticoes} meses.`
        : chave !== estado.mesSel ? `Transação salva em ${rotuloMes(chave).toLowerCase()}.`
        : 'Transação adicionada.');
  }

  return (
    <Modal
      id={id}
      titulo={editando ? 'Editar transação' : 'Nova transação'}
      aoEnviar={salvar}
      rodape={<>
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
        <button type="submit" className={btn('primario')} disabled={salvando}>
          {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Adicionar transação'}
        </button>
      </>}
    >
      <Alternador aria-label="Tipo">
        <OpcaoAlternador cor="saida" icone="seta-saida" rotulo="Despesa"
                         name="ft-tipo" value="saida" checked={!entrada} onChange={() => trocarTipo('saida')} />
        <OpcaoAlternador cor="entrada" icone="seta-entrada" rotulo="Receita"
                         name="ft-tipo" value="entrada" checked={entrada} onChange={() => trocarTipo('entrada')} />
      </Alternador>

      <label className={campo}>
        <span className={campoRotulo}>Descrição</span>
        <input className={campoInput()} ref={campos.descricao} maxLength={120} autoComplete="off" required
               placeholder="Ex.: Supermercado, Salário, Aluguel…" value={descricao} onChange={e => digitarDescricao(e.target.value)} />
      </label>

      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Valor</span>
          <span className={campoMoeda}>
            <span className={campoMoedaPrefixo} aria-hidden="true">R$</span>
            <input className={campoInput('moeda')} ref={campos.valor} inputMode="decimal" autoComplete="off" placeholder="0,00" required
                   value={valor} onChange={e => setValor(e.target.value)} />
          </span>
        </label>
        <label className={campo}>
          <span className={campoRotulo}>Data</span>
          <input className={campoInput()} ref={campos.data} type="date" required value={data} onChange={e => mudarData(e.target.value)} />
        </label>
      </div>

      <label className={campo}>
        <span className={campoRotulo}>Categoria <small>· sugerida pela descrição</small></span>
        <Seletor tamanho="campo" value={categoria} onChange={e => { categoriaManual.current = true; setCategoria(e.target.value); }}>
          <option value="">Sem categoria</option>
          {lista.map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
          {extra && <option value={extra.id}>{extra.rotulo}</option>}
        </Seletor>
      </label>

      <div className={campo}>
        <span className={campoRotulo} id={`${id}-status`}>Situação</span>
        <Alternador aria-labelledby={`${id}-status`}>
          {[['pago', 'check', entrada ? 'Recebido' : 'Pago'], ['pendente', 'relogio', entrada ? 'A receber' : 'A pagar']].map(([valorStatus, icone, rotulo]) => (
            <OpcaoAlternador key={valorStatus} suave icone={icone} rotulo={rotulo}
                             name="ft-status" value={valorStatus} checked={status === valorStatus}
                             onChange={() => { statusManual.current = true; setStatus(valorStatus); }} />
          ))}
        </Alternador>
      </div>

      {!editando && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-dashed border-borda-forte p-3.5">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-md font-semibold">
            <input type="checkbox" className="size-4.5 accent-verde-700" checked={repetir} onChange={e => setRepetir(e.target.checked)} />
            <span className="inline-flex items-center gap-2 [&_svg]:size-4 [&_svg]:text-texto-2"><Icone nome="repetir" />Repetir nos próximos meses</span>
          </label>
          <label className="flex flex-wrap items-center gap-2 text-sm text-texto-2" hidden={!repetir}>
            por <input className={campoInput('mini')} ref={campos.qtd} type="number" min="2" max="24"
                       value={qtd} onChange={e => setQtd(e.target.value)} /> meses
            <small className="basis-full text-xs text-texto-3">As cópias em meses futuros entram como pendentes.</small>
          </label>
        </div>
      )}

      <p className="flex items-center gap-2 text-xs text-texto-2 [&_svg]:size-4">
        <Icone nome={contexto === 'empresa' ? 'predio' : 'usuario'} />Lançando em <strong className="text-texto">{nomeEspaco(contexto)}</strong>
      </p>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

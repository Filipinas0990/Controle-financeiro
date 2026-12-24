import { useRef, useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { db } from '../lib/db.js';
import { recarregar } from '../lib/carga.js';
import { categoriasDe, infoCategoria, sugerirCategoria } from '../lib/categorias.js';
import { lerValor } from '../lib/formato.js';
import { comprometido, avisoDeLimite } from '../lib/limites.js';
import { rotuloMes, hojeIso, isoLocal, chaveDe, chaveDoIso, anoDe, mesDe, diasNoMes } from '../lib/datas.js';
import { traduzirErro } from '../lib/erros.js';
import { abrirModal, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import {
  campo, campoMoeda, campoMoedaPrefixo, campoRotulo, campos2, cx, erro as classeErro,
} from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Alternador, OpcaoAlternador } from '../componentes/Alternador.jsx';
import { SeletorLoja } from '../componentes/SeletorLoja.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: nova / editar transação (visual clean)
 * ------------------------------------------------------------------ */

const nomeEspaco = ctx => (ctx === 'empresa' ? 'Minha empresa' : 'Minha vida financeira');
const statusPelaData = data => (data > hojeIso() ? 'pendente' : 'pago');

const INPUT_CLEAN = 'block h-11 w-full rounded-xl border border-borda bg-superficie text-base transition-[border-color,box-shadow] duration-150 placeholder:text-texto-3 hover:border-borda-forte sem-hover:text-[16px] focus:outline-none focus:border-marca-600 focus:ring-3 focus:ring-marca-600/15';

const CIRCULO_BASE = 'grid size-11 place-items-center rounded-full border transition-all duration-150 cursor-pointer [&_svg]:size-5';

/** Dia de hoje no mês aberto (ou o último dia, se o mês for mais curto). */
function dataPadrao(chave) {
  const hoje = new Date();
  if (chave === chaveDe(hoje)) return isoLocal(hoje);
  return isoLocal(new Date(anoDe(chave), mesDe(chave), Math.min(hoje.getDate(), diasNoMes(chave))));
}

function BotaoCirculo({ ativo, tom = 'verde', icone, rotulo, aoClicar }) {
  const estilo = ativo
    ? tom === 'amarelo'
      ? 'border-amarelo-600/40 bg-amarelo-100 text-amarelo-700 shadow-[0_0_0_3px_rgb(210_148_0/0.10)]'
      : 'border-marca-600/35 bg-marca-100 text-marca-700 ring-3 ring-marca-600/15'
    : 'border-borda bg-superficie text-texto-2 hover:border-borda-forte hover:bg-superficie-2 hover:text-texto';

  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={aoClicar}
      className="group flex flex-col items-center gap-1.5 bg-transparent cursor-pointer"
    >
      <span className={cx(CIRCULO_BASE, estilo)}>
        <Icone nome={icone} />
      </span>
      <span className={cx('text-[11px] font-semibold transition-colors', ativo ? 'text-texto' : 'text-texto-2 group-hover:text-texto')}>
        {rotulo}
      </span>
    </button>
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
  const [observacao, setObservacao]               = useState(t?.observacao || '');
  const [mostrarComentario, setMostrarComentario] = useState(!!t?.observacao);
  const [lojaId, setLojaId]       = useState(t?.loja_id || '');
  const [erro, setErro]           = useState('');
  const [salvando, setSalvando]   = useState(false);

  // A pessoa escolheu: a sugestão automática não sobrescreve mais.
  const categoriaManual = useRef(!!t?.categoria);
  const statusManual    = useRef(editando);
  const campos = {
    descricao: useRef(null),
    valor: useRef(null),
    data: useRef(null),
    qtd: useRef(null),
    observacao: useRef(null),
  };

  const comLojas = contexto === 'empresa' && estado.empresa.lojas.length > 0;
  const lista = categoriasDe(contexto, tipo);
  const extra = categoria && !lista.some(c => c.id === categoria) ? infoCategoria(categoria, contexto, tipo) : null;
  const catAtual = categoria ? infoCategoria(categoria, contexto, tipo) : null;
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

  function alternarComentario() {
    setMostrarComentario((atual) => {
      const prox = !atual;
      if (prox) requestAnimationFrame(() => campos.observacao.current?.focus());
      return prox;
    });
  }

  async function salvar() {
    setErro('');
    const dados = {
      tipo,
      descricao: descricao.trim(),
      observacao: observacao.trim() || null,
      valor: lerValor(valor),
      data,
      categoria: categoria || null,
      status,
      ...(comLojas && { loja_id: lojaId || null }),
    };
    const repeticoes = !editando && repetir ? Math.round(Number(qtd)) : 1;
    const falhar = (mensagem, campoAlvo) => { setErro(mensagem); campoAlvo.current?.focus(); };

    if (!dados.descricao)                        return falhar('Informe a descrição.', campos.descricao);
    if (!(dados.valor > 0))                      return falhar('Informe um valor maior que zero.', campos.valor);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data)) return falhar('Informe a data.', campos.data);
    if (!(repeticoes >= 1 && repeticoes <= 24))  return falhar('Repita entre 2 e 24 meses.', campos.qtd);

    // Para avisar se a despesa fizer a categoria chegar perto do limite (ou passar dele).
    const chave = chaveDoIso(dados.data);
    const comLimite = dados.tipo === 'saida' && dados.categoria;
    const antes = comLimite ? comprometido(dados.categoria, chave) : null;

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
    fecharModal(id);
    toast(editando                ? 'Transação atualizada.'
        : repeticoes > 1          ? `Transação lançada em ${repeticoes} meses.`
        : chave !== estado.mesSel ? `Transação salva em ${rotuloMes(chave).toLowerCase()}.`
        : 'Transação adicionada.');
    const aviso = comLimite ? avisoDeLimite(dados.categoria, chave, antes) : null;
    if (aviso) toast(aviso.mensagem, aviso.tipo);
  }

  const rotuloEnviar = salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Adicionar transação';

  return (
    <Modal
      id={id}
      titulo={editando ? 'Editar transação' : 'Nova transação'}
      subtitulo={nomeEspaco(contexto)}
      rodapeCentral
      aoEnviar={salvar}
      rodape={<>
        <button
          type="button"
          onClick={() => fecharModal(id)}
          title="Cancelar"
          aria-label="Cancelar"
          className="grid size-10 place-items-center rounded-full bg-superficie-2 text-texto-2 cursor-pointer transition-colors duration-150 hover:bg-borda/60 hover:text-texto [&_svg]:size-4.5"
        >
          <Icone nome="fechar" />
        </button>

        <button
          type="submit"
          disabled={salvando}
          title={rotuloEnviar}
          aria-label={rotuloEnviar}
          className="grid size-13 place-items-center rounded-full bg-marca-600 text-sobre-marca shadow-[0_6px_18px_rgb(0_0_0/0.25)] cursor-pointer transition-all duration-150 hover:bg-marca-800 active:scale-95 disabled:opacity-60 disabled:cursor-progress"
        >
          <Icone nome={salvando ? 'relogio' : 'check'} className={cx('size-6 stroke-[2.4]', salvando && 'animate-pulsar')} />
        </button>

        <span className="size-10" aria-hidden="true" />
      </>}
    >
      <Alternador limpo aria-label="Tipo">
        <OpcaoAlternador
          limpo cor="saida" icone="seta-saida" rotulo="Despesa"
          name="ft-tipo" value="saida" checked={!entrada} onChange={() => trocarTipo('saida')}
        />
        <OpcaoAlternador
          limpo cor="entrada" icone="seta-entrada" rotulo="Receita"
          name="ft-tipo" value="entrada" checked={entrada} onChange={() => trocarTipo('entrada')}
        />
      </Alternador>

      <label className={campo}>
        <span className={campoRotulo}>Descrição</span>
        <input
          className={cx(INPUT_CLEAN, 'px-3.5')}
          ref={campos.descricao}
          maxLength={120}
          autoComplete="off"
          required
          placeholder="Adicione uma descrição (ex.: Supermercado, Salário…)"
          value={descricao}
          onChange={e => digitarDescricao(e.target.value)}
        />
      </label>

      <div className={campos2}>
        <label className={campo}>
          <span className={campoRotulo}>Valor</span>
          <span className={campoMoeda}>
            <span className={campoMoedaPrefixo} aria-hidden="true">R$</span>
            <input
              className={cx(INPUT_CLEAN, 'pl-10.5 pr-3.5 tabular-nums')}
              ref={campos.valor}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              required
              value={valor}
              onChange={e => setValor(e.target.value)}
            />
          </span>
        </label>

        <label className={campo}>
          <span className={campoRotulo}>Data</span>
          <input
            className={cx(INPUT_CLEAN, 'px-3.5 [&::-webkit-date-and-time-value]:text-left')}
            ref={campos.data}
            type="date"
            required
            value={data}
            onChange={e => mudarData(e.target.value)}
          />
        </label>
      </div>

      <label className={campo}>
        <span className="flex items-center gap-2 text-xs font-semibold text-texto-2">
          Categoria
          <span className="inline-flex items-center gap-1 rounded-full border border-borda bg-superficie-2/80 px-2 py-0.5 text-[10px] font-semibold text-texto-2 [&_svg]:size-3 [&_svg]:text-marca-600">
            <Icone nome="brilho" />
            {categoriaManual.current ? 'Manual' : 'Sugerida'}
          </span>
        </span>
        <span className="relative flex items-center">
          {catAtual && (
            <span
              className="pointer-events-none absolute left-3 z-1 grid size-5.5 place-items-center rounded-full text-white [&_svg]:size-3"
              style={{ background: catAtual.cor }}
              aria-hidden="true"
            >
              <Icone nome={catAtual.icone} />
            </span>
          )}
          <select
            className={cx(INPUT_CLEAN, 'appearance-none cursor-pointer pr-9', catAtual ? 'pl-10.5' : 'pl-3.5')}
            value={categoria}
            onChange={(e) => {
              // "+ Nova categoria…" abre a janela; a categoria criada já fica escolhida.
              if (e.target.value === '__nova') {
                abrirModal('categoria', { tipo, aoSalvar: (codigo) => { categoriaManual.current = true; setCategoria(codigo); } });
                return;
              }
              categoriaManual.current = true;
              setCategoria(e.target.value);
            }}
          >
            <option value="">Sem categoria</option>
            {lista.map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
            {extra && <option value={extra.id}>{extra.rotulo}</option>}
            <option value="__nova">+ Nova categoria…</option>
          </select>
          <Icone nome="chev-baixo" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-texto-3" />
        </span>
      </label>

      {comLojas && (
        <label className={campo}>
          <span className={campoRotulo}>Loja</span>
          <SeletorLoja tamanho="campo" valor={lojaId} aoMudar={setLojaId} vazio={entrada ? 'Sem loja' : 'Todas (dividir entre as lojas)'} />
        </label>
      )}

      {/* Ações rápidas circulares: situação, repetir e comentário */}
      <div className="flex items-start justify-center gap-5 pt-1 sm:gap-6">
        <BotaoCirculo
          ativo={status === 'pago'}
          tom="verde"
          icone="check"
          rotulo={entrada ? 'Recebido' : 'Pago'}
          aoClicar={() => { statusManual.current = true; setStatus('pago'); }}
        />
        <BotaoCirculo
          ativo={status === 'pendente'}
          tom="amarelo"
          icone="relogio"
          rotulo={entrada ? 'A receber' : 'A pagar'}
          aoClicar={() => { statusManual.current = true; setStatus('pendente'); }}
        />
        {!editando && (
          <BotaoCirculo
            ativo={repetir}
            tom="verde"
            icone="repetir"
            rotulo="Repetir"
            aoClicar={() => setRepetir(atual => !atual)}
          />
        )}
        <BotaoCirculo
          ativo={mostrarComentario || !!observacao.trim()}
          tom="verde"
          icone="comentario"
          rotulo="Comentário"
          aoClicar={alternarComentario}
        />
      </div>

      {!editando && repetir && (
        <label className="flex flex-wrap items-center justify-center gap-2 rounded-xl bg-superficie-2/80 px-3.5 py-2.5 text-xs text-texto-2 animate-surgir">
          <span>Repetir por</span>
          <input
            className="h-8 w-14 rounded-lg border border-borda bg-superficie px-2 text-center text-sm font-semibold text-texto focus:border-marca-600 focus:outline-none focus:ring-2 focus:ring-marca-600/15"
            ref={campos.qtd}
            type="number"
            min="2"
            max="24"
            value={qtd}
            onChange={e => setQtd(e.target.value)}
          />
          <span>meses <span className="text-texto-3">· futuros entram pendentes</span></span>
        </label>
      )}

      {mostrarComentario && (
        <div className="flex flex-col gap-2 animate-surgir">
          <p className="text-sm font-bold text-texto">Adicionar comentário</p>
          <label className={campo}>
            <span className={campoRotulo}>Observação</span>
            <textarea
              ref={campos.observacao}
              rows={3}
              maxLength={500}
              placeholder="Adicione uma observação…"
              value={observacao}
              onChange={e => setObservacao(e.target.value)}
              className="w-full resize-y rounded-xl border border-borda bg-superficie px-3.5 py-2.5 text-sm leading-relaxed text-texto placeholder:text-texto-3 transition-[border-color,box-shadow] duration-150 hover:border-borda-forte sem-hover:text-[16px] focus:border-marca-600 focus:outline-none focus:ring-3 focus:ring-marca-600/15"
            />
          </label>
        </div>
      )}

      {erro && <p className={cx(classeErro, 'text-center')} role="alert">{erro}</p>}
    </Modal>
  );
}

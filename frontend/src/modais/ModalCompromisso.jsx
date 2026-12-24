import { useId, useRef, useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { estado as estadoGlobal } from '../lib/estado.js';
import { db } from '../lib/db.js';
import { recarregar } from '../lib/carga.js';
import { OPCOES_REPETIR, OPCOES_LEMBRETE, atalhosDeData, quandoTexto, concluido } from '../lib/agenda.js';
import { alternarConcluido } from '../lib/acoes-agenda.js';
import { pedirPermissaoDeNotificar } from '../lib/lembretes.js';
import { chaveDe, chaveDoIso, isoLocal, anoDe, mesDe, diasNoMes, dataLonga } from '../lib/datas.js';
import { traduzirErro } from '../lib/erros.js';
import { confirmar, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { btn, cx, erro as classeErro } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: novo / editar compromisso (gaveta à direita no desktop)
 *
 *  O que é · Local (opcional) · Data e hora (com Hoje, Amanhã e
 *  Próx. segunda) · Repetir · Lembrar.
 *
 *  Ao editar, `ocorrencia` é a data clicada: é ela que fica concluída
 *  (num compromisso que repete, cada data é concluída à parte).
 * ------------------------------------------------------------------ */

const INPUT = 'block h-13 w-full rounded-xl border border-borda-forte bg-superficie px-4 text-lg text-texto '
  + 'transition-[border-color,box-shadow] duration-150 placeholder:text-texto-3 hover:border-texto-3/60 sem-hover:text-[16px] '
  + 'focus:outline-none focus:border-marca-600 focus:ring-1 focus:ring-marca-600 [&::-webkit-date-and-time-value]:text-left';

const ROTULO = 'text-lg font-medium text-texto';

const pilula = ativo => cx(
  'h-10 rounded-full border px-5 text-md cursor-pointer transition-colors duration-150',
  ativo
    ? 'border-marca-600/45 bg-marca-100 font-semibold text-marca-900'
    : 'border-borda-forte bg-superficie font-medium text-texto hover:bg-superficie-2',
);

const atalho = ativo => cx(
  'h-7.5 rounded-full px-3 text-xs cursor-pointer transition-colors duration-150',
  ativo ? 'bg-marca-100 font-bold text-marca-900' : 'bg-superficie-2 font-medium text-texto-2 hover:bg-borda/70 hover:text-texto',
);

/** Dia de hoje no mês aberto (ou o último dia, se o mês for mais curto). */
function dataPadrao(chave) {
  const hoje = new Date();
  if (chave === chaveDe(hoje)) return isoLocal(hoje);
  return isoLocal(new Date(anoDe(chave), mesDe(chave), Math.min(hoje.getDate(), diasNoMes(chave))));
}

function Grupo({ rotulo, children }) {
  const rotuloId = useId();
  return (
    <div role="group" aria-labelledby={rotuloId} className="flex flex-col gap-2.5">
      <span id={rotuloId} className={ROTULO}>{rotulo}</span>
      <div className="flex flex-wrap gap-2.5">{children}</div>
    </div>
  );
}

export function ModalCompromisso({ id, c = null, data: dataInicial, ocorrencia }) {
  const { mesSel } = useEstado();
  const editando = !!c;
  const dataDoItem = ocorrencia || c?.data;

  const [titulo, setTitulo]     = useState(c?.titulo || '');
  const [local, setLocal]       = useState(c?.local || '');
  const [data, setData]         = useState(() => c?.data || dataInicial || dataPadrao(mesSel));
  const [hora, setHora]         = useState(c ? (c.hora || '') : '09:00');
  const [repetir, setRepetir]   = useState(c?.repetir || 'nao');
  const [lembrete, setLembrete] = useState(c?.lembrete ?? null);
  const [erro, setErro]         = useState('');
  const [salvando, setSalvando] = useState(false);
  const campoTitulo = useRef(null);
  const campoData = useRef(null);

  // O compromisso pode mudar enquanto a janela está aberta (concluir, outra aba): lê o atual.
  const atual = editando ? (estadoGlobal.compromissos.find(x => x.id === c.id) || c) : null;
  const feito = atual ? concluido(atual, dataDoItem) : false;

  async function salvar() {
    setErro('');
    const dados = {
      titulo:  titulo.trim(),
      local:   local.trim() || null,
      data,
      hora:    hora || null,
      repetir,
      lembrete,
    };
    const falhar = (mensagem, campo) => { setErro(mensagem); campo.current?.focus(); };
    if (!dados.titulo)                      return falhar('Diga o que é o compromisso.', campoTitulo);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data))  return falhar('Informe a data.', campoData);

    // Ainda dentro do clique: o navegador só mostra o pedido de permissão assim.
    if (lembrete) pedirPermissaoDeNotificar();

    setSalvando(true);
    try {
      if (editando) await db.atualizarCompromisso(c.id, dados);
      else          await db.criarCompromisso(dados);
      estadoGlobal.mesSel = chaveDoIso(data);   // a agenda mostra o mês do compromisso
      await recarregar();
    } catch (falha) {
      setSalvando(false);
      setErro(traduzirErro(falha));
      return;
    }
    fecharModal(id);
    toast(editando ? 'Compromisso atualizado.' : `Compromisso marcado: ${quandoTexto(data, dados.hora)}.`);
  }

  async function excluir() {
    const repete = c.repetir !== 'nao';
    const ok = await confirmar({
      titulo:   'Excluir compromisso?',
      mensagem: repete
        ? `"${c.titulo}" sai da agenda, com todas as repetições.`
        : `"${c.titulo}" sai da agenda. Não dá para desfazer.`,
      botao:    'Excluir',
    });
    if (!ok) return;
    try {
      await db.removerCompromisso(c.id);
      await recarregar();
      fecharModal(id);
      toast('Compromisso excluído.');
    } catch (falha) {
      setErro(traduzirErro(falha));
    }
  }

  return (
    <Modal
      id={id}
      lateral
      tamanho="gaveta"
      titulo={editando ? 'Editar compromisso' : 'Novo compromisso'}
      aoEnviar={salvar}
      rodape={<>
        {editando && (
          <button
            type="button"
            onClick={excluir}
            className="inline-flex h-11.5 items-center justify-center gap-2 rounded-xl px-3 text-md font-semibold text-vermelho-600 cursor-pointer transition-colors hover:bg-vermelho-100 sm:mr-auto [&_svg]:size-4.25"
          >
            <Icone nome="lixeira" /> Excluir
          </button>
        )}
        <button type="button" className={btn('secundario', { tamanho: 'grande' })} onClick={() => fecharModal(id)}>Cancelar</button>
        <button type="submit" className={btn('marca', { tamanho: 'grande' })} disabled={salvando}>
          {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Salvar compromisso'}
        </button>
      </>}
    >
      <div className="flex flex-col gap-7 pb-4">
        {editando && (
          <button
            type="button"
            onClick={() => alternarConcluido(atual, dataDoItem)}
            aria-pressed={feito}
            className={cx(
              'flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-sm font-semibold cursor-pointer transition-colors',
              feito ? 'border-marca-600/40 bg-marca-100 text-marca-900' : 'border-borda bg-superficie-2 text-texto-2 hover:text-texto',
            )}
          >
            <span className={cx(
              'grid size-5.5 shrink-0 place-items-center rounded-full border',
              feito ? 'border-marca-600 bg-marca-600 text-sobre-marca' : 'border-borda-forte bg-superficie',
            )}>
              {feito && <Icone nome="check" className="size-3.5 stroke-[2.6]" />}
            </span>
            {feito
              ? `Concluído (${dataLonga(dataDoItem)})`
              : c.repetir !== 'nao' ? `Marcar ${dataLonga(dataDoItem)} como concluído` : 'Marcar como concluído'}
          </button>
        )}

        <label className="flex flex-col gap-2.5">
          <span className={ROTULO}>O que é</span>
          <input
            ref={campoTitulo}
            className={INPUT}
            maxLength={120}
            autoComplete="off"
            placeholder="Ex.: Dentista, reunião com o contador"
            value={titulo}
            onChange={e => setTitulo(e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-2.5">
          <span className={ROTULO}>Local <span className="font-normal text-texto-3">(opcional)</span></span>
          <input
            className={INPUT}
            maxLength={300}
            autoComplete="off"
            placeholder="Endereço ou link da reunião"
            value={local}
            onChange={e => setLocal(e.target.value)}
          />
        </label>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-2.5">
              <span className={ROTULO}>Data</span>
              <input ref={campoData} className={INPUT} type="date" required value={data} onChange={e => setData(e.target.value)} />
            </label>
            <label className="flex flex-col gap-2.5">
              <span className={ROTULO}>Hora</span>
              <input className={INPUT} type="time" value={hora} onChange={e => setHora(e.target.value)} title="Em branco: o dia todo" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {atalhosDeData().map(a => (
              <button key={a.rotulo} type="button" className={atalho(a.data === data)} aria-pressed={a.data === data} onClick={() => setData(a.data)}>
                {a.rotulo}
              </button>
            ))}
          </div>
        </div>

        <Grupo rotulo="Repetir">
          {OPCOES_REPETIR.map(o => (
            <button key={o.id} type="button" className={pilula(repetir === o.id)} aria-pressed={repetir === o.id} onClick={() => setRepetir(o.id)}>
              {o.rotulo}
            </button>
          ))}
        </Grupo>

        <Grupo rotulo="Lembrar">
          {OPCOES_LEMBRETE.map(o => (
            <button key={String(o.id)} type="button" className={pilula(lembrete === o.id)} aria-pressed={lembrete === o.id} onClick={() => setLembrete(o.id)}>
              {o.rotulo}
            </button>
          ))}
        </Grupo>

        {erro && <p className={classeErro} role="alert">{erro}</p>}
      </div>
    </Modal>
  );
}

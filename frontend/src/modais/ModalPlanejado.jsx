import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { treinos, salvarPlanejado, apagarPlanejado, TIPOS_TREINO } from '../lib/treinos.js';
import { estadoDoPlanejado, itensDoDia, ESTADOS_PLANO, FOCOS } from '../lib/plano-treino.js';
import { confirmar, fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { dataLonga, hojeIso } from '../lib/datas.js';
import { TIPOS_COM_GPS } from '../../../backend/src/compartilhado/treinos.js';
import { btn, cx, erro as classeErro } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { comecarPlanejado } from '../paginas/treinos/acoes.js';
import { fmtDuracao } from '../paginas/treinos/pecas.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: um treino planejado
 *
 *  Começar (força, corrida com GPS ou à mão), pular ou desfazer o pulo,
 *  mudar de dia, tirar do calendário e apagar.
 * ------------------------------------------------------------------ */

export function ModalPlanejado({ id: _modal, planejadoId }) {
  const { planejados, sessoes, fichas } = useLoja(treinos);
  const p = planejados.find(x => x.id === planejadoId);
  const [data, setData] = useState(p?.data ?? hojeIso());
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  if (!p) return <Modal id={_modal} titulo="Treino planejado"><p className={modalInfo}>Esse treino não está mais no plano.</p></Modal>;

  const estado = estadoDoPlanejado(p, sessoes);
  const feito = estado === 'feito' ? itensDoDia(p.data, [p], sessoes)[0]?.sessao : null;
  const ficha = p.ficha_id && fichas.find(f => f.id === p.ficha_id);
  const detalhes = [
    p.tipo === 'descanso' ? 'Descanso' : TIPOS_TREINO[p.tipo],
    p.foco && `foco ${FOCOS[p.foco].toLowerCase()}`,
    ficha && `ficha ${ficha.nome}`,
    p.distancia_km && `${String(p.distancia_km).replace('.', ',')} km`,
    p.duracao_min && fmtDuracao(p.duracao_min),
  ].filter(Boolean).join(' · ');

  async function mudar(campos, aviso) {
    setOcupado(true);
    setErro('');
    try {
      await salvarPlanejado(p.id, campos);
      toast(aviso);
      fecharModal(_modal);
    } catch (falha) {
      setOcupado(false);
      setErro(traduzirErro(falha));
    }
  }

  async function apagar() {
    const ok = await confirmar({ titulo: `Apagar "${p.nome}" do plano?`, mensagem: 'Sai do calendário. Treinos já feitos continuam no histórico.', botao: 'Apagar' });
    if (!ok) return;
    try {
      await apagarPlanejado(p.id);
      toast('Treino tirado do plano.');
      fecharModal(_modal);
    } catch (falha) {
      setErro(traduzirErro(falha));
    }
  }

  function comecar(gps = false) {
    fecharModal(_modal);
    comecarPlanejado(p, { gps, data: p.data && p.data < hojeIso() ? p.data : null });
  }

  return (
    <Modal id={_modal} titulo={p.nome} subtitulo={`${p.data ? dataLonga(p.data) : 'Sem dia'} · ${ESTADOS_PLANO[estado]}`}>
      <p className="text-sm text-texto-2">{detalhes}</p>
      {p.notas && <p className="whitespace-pre-line text-sm text-texto-2">{p.notas}</p>}

      {feito ? (
        <a className={cx(btn('secundario'), 'self-start')} href={`#/treinos/historico/sessao/${feito.id}`} onClick={() => fecharModal(_modal)}>
          <Icone nome="check" />Ver o treino feito
        </a>
      ) : p.tipo !== 'descanso' && (
        <div className="flex flex-wrap gap-2">
          {p.tipo === 'forca' ? (
            <button type="button" className={btn('primario')} onClick={() => comecar()}><Icone nome="haltere" />Começar agora</button>
          ) : <>
            {TIPOS_COM_GPS.includes(p.tipo) && (!p.data || p.data >= hojeIso()) && (
              <button type="button" className={btn('primario')} onClick={() => comecar(true)}><Icone nome="cronometro" />Gravar com GPS</button>
            )}
            <button type="button" className={btn('secundario')} onClick={() => comecar()}>Registrar à mão</button>
          </>}
          {estado === 'pulado'
            ? <button type="button" className={btn('fantasma')} disabled={ocupado} onClick={() => mudar({ estado: 'planejado' }, 'Voltou para o plano.')}>Desfazer pulo</button>
            : <button type="button" className={btn('fantasma')} disabled={ocupado} onClick={() => mudar({ estado: 'pulado' }, 'Marcado como pulado. Acontece.')}>Pular</button>}
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-borda pt-4">
        <span className="text-xs font-semibold text-texto-2">Mudar de dia</span>
        <div className="flex flex-wrap gap-2">
          <input type="date" className="h-10 rounded-lg border border-borda-forte bg-superficie px-3 text-sm" value={data} onChange={e => setData(e.target.value)} />
          <button type="button" className={btn('secundario')} disabled={ocupado || !data || data === p.data} onClick={() => mudar({ data }, `Movido para ${dataLonga(data)}.`)}>Mover</button>
          {p.data && <button type="button" className={btn('fantasma')} disabled={ocupado} onClick={() => mudar({ data: null }, 'Foi para a faixa "Sem dia".')}>Tirar do calendário</button>}
        </div>
      </div>
      <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'self-start text-vermelho-600')} onClick={apagar}><Icone nome="lixeira" />Apagar do plano</button>
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

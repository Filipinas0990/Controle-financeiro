import { useRef, useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import { db } from '../lib/db.js';
import { recarregar } from '../lib/carga.js';
import { categoriasDe, infoCategoria } from '../lib/categorias.js';
import { limiteDe, mediaDaCategoria, usoDosLimites } from '../lib/limites.js';
import { fmt, lerValor } from '../lib/formato.js';
import { nomeMes, rotuloMes } from '../lib/datas.js';
import { traduzirErro } from '../lib/erros.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import {
  btn, campo, campoInput, campoMoeda, campoMoedaPrefixo, campoRotulo, cx, erro as classeErro,
} from '../estilos/classes.js';
import { Seletor } from '../componentes/Seletor.jsx';
import { Alternador, OpcaoAlternador } from '../componentes/Alternador.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: definir, alterar ou remover o limite de uma categoria
 *
 *  A mudança vale do mês aberto em diante (até a próxima mudança) ou só
 *  nele. Os meses anteriores nunca mudam.
 * ------------------------------------------------------------------ */

const emReais = v => (v ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');

export function ModalLimite({ id, categoria: inicial = '' }) {
  const { mesSel, contexto, previstosLimites } = useEstado();
  const lista = categoriasDe(contexto, 'saida');

  // Sem categoria escolhida, sugere a primeira que ainda não tem limite.
  const [categoria, setCategoria] = useState(() => inicial || (lista.find(c => !limiteDe(c.id, mesSel)) ?? lista[0])?.id || '');
  const [valor, setValor]         = useState(() => emReais(limiteDe(categoria, mesSel)));
  const [soEsteMes, setSoEsteMes] = useState(false);
  const [erro, setErro]           = useState('');
  const [salvando, setSalvando]   = useState(null);   // 'salvar' | 'remover'
  const campoValor = useRef(null);

  const atual = limiteDe(categoria, mesSel);
  const info = infoCategoria(categoria, contexto, 'saida');
  const antiga = categoria && !lista.some(c => c.id === categoria) ? info : null;   // categoria que saiu da lista
  const uso = usoDosLimites(mesSel, { comPrevistos: previstosLimites }).find(u => u.id === categoria);
  const media = mediaDaCategoria(categoria, mesSel);
  const mes = nomeMes(mesSel).toLowerCase();
  const mesLongo = rotuloMes(mesSel).toLowerCase();
  const quando = soEsteMes ? `só em ${mes}` : `de ${mes} em diante`;

  function trocarCategoria(nova) {
    setCategoria(nova);
    setValor(emReais(limiteDe(nova, mesSel)));
    setErro('');
  }

  /** novo null remove o limite (no mesmo alcance: só este mês, ou daqui em diante). */
  async function gravar(novo, botao) {
    setErro('');
    setSalvando(botao);
    try {
      if (novo == null) await db.removerLimite(categoria, mesSel, soEsteMes);
      else              await db.definirLimite(categoria, mesSel, novo, soEsteMes);
      await recarregar();
    } catch (falha) {
      setSalvando(null);
      setErro(traduzirErro(falha));
      return;
    }
    fecharModal(id);
    toast(novo == null ? `Limite de ${info.rotulo} removido ${quando}.` : `Limite de ${info.rotulo}: ${fmt(novo)} ${quando}.`);
  }

  function salvar() {
    if (!categoria) { setErro('Escolha a categoria.'); return; }
    const v = lerValor(valor);
    if (!(v > 0)) { setErro('Informe um valor maior que zero.'); campoValor.current?.focus(); return; }
    gravar(v, 'salvar');
  }

  return (
    <Modal
      id={id}
      titulo={atual ? 'Editar limite' : 'Definir limite'}
      aoEnviar={salvar}
      rodape={<>
        {atual ? (
          <button type="button" className={cx(btn('fantasma'), 'mr-auto')} disabled={!!salvando} onClick={() => gravar(null, 'remover')}>
            {salvando === 'remover' ? 'Removendo…' : 'Remover limite'}
          </button>
        ) : (
          <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)}>Cancelar</button>
        )}
        <button type="submit" className={btn('primario')} disabled={!!salvando}>
          {salvando === 'salvar' ? 'Salvando…' : 'Salvar limite'}
        </button>
      </>}
    >
      <label className={campo}>
        <span className={campoRotulo}>Categoria</span>
        <Seletor tamanho="campo" value={categoria} onChange={e => trocarCategoria(e.target.value)}>
          {lista.map(c => {
            const limite = limiteDe(c.id, mesSel);
            return <option key={c.id} value={c.id}>{c.rotulo}{limite ? ` · limite de ${fmt(limite)}` : ''}</option>;
          })}
          {antiga && <option value={antiga.id}>{antiga.rotulo}</option>}
        </Seletor>
      </label>

      <div className={modalInfo}>
        <span>
          Em {mes}: <b>{fmt(uso?.pago || 0)}</b> pagos em {info.rotulo}
          {uso?.pendente > 0 && <> e <b>{fmt(uso.pendente)}</b> previstos</>}.
        </span>
        {media && (
          <span>
            Média dos últimos meses: <b>{fmt(media)}</b>.{' '}
            <button type="button" className="cursor-pointer bg-transparent font-bold text-marca-700 hover:underline" onClick={() => setValor(emReais(media))}>
              Usar a média
            </button>
          </span>
        )}
      </div>

      <label className={campo}>
        <span className={campoRotulo}>Limite do mês</span>
        <span className={campoMoeda}>
          <span className={campoMoedaPrefixo} aria-hidden="true">R$</span>
          <input className={campoInput('moeda')} ref={campoValor} inputMode="decimal" autoComplete="off" placeholder="0,00"
                 value={valor} onChange={e => setValor(e.target.value)} />
        </span>
      </label>

      <div className={campo}>
        <span className={campoRotulo} id={`${id}-vigencia`}>Vale para</span>
        <Alternador aria-labelledby={`${id}-vigencia`}>
          <OpcaoAlternador suave icone="repetir" rotulo="Daqui em diante"
                           name="fl-vigencia" value="diante" checked={!soEsteMes} onChange={() => setSoEsteMes(false)} />
          <OpcaoAlternador suave icone="calendario" rotulo={`Só em ${mes}`}
                           name="fl-vigencia" value="mes" checked={soEsteMes} onChange={() => setSoEsteMes(true)} />
        </Alternador>
        <small className="text-xs text-texto-3">
          {soEsteMes
            ? `Só ${mesLongo} muda. No mês seguinte volta o limite que valia antes.`
            : `Vale de ${mesLongo} em diante, até você mudar de novo. Os meses anteriores não mudam.`}
        </small>
      </div>

      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

import { useState } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { treinos, planejar, TIPOS_TREINO } from '../lib/treinos.js';
import { FOCOS } from '../lib/plano-treino.js';
import { fecharModal } from '../lib/modais.js';
import { toast } from '../lib/toasts.js';
import { traduzirErro } from '../lib/erros.js';
import { dataLonga } from '../lib/datas.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro, seletor } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { lerNumero } from '../paginas/treinos/pecas.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: planejar um dia do calendário
 *
 *  Um toque planeja (corrida pronta, força por foco, uma ficha ou
 *  descanso); "Outra atividade" abre um formulário curto. Dá para mover
 *  ou trocar depois.
 * ------------------------------------------------------------------ */

const RAPIDOS = [
  { tipo: 'corrida', nome: 'Corrida leve', distancia_km: 5, detalhe: '5 km' },
  { tipo: 'corrida', nome: 'Longão', distancia_km: 8, detalhe: '8 km' },
  { tipo: 'corrida', nome: 'Intervalado', duracao_min: 35, detalhe: '35 min' },
  { tipo: 'caminhada', nome: 'Caminhada', duracao_min: 40, detalhe: '40 min' },
];

const opcao = 'flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-xl border border-borda px-3.5 py-2.5 text-left transition-colors duration-150 hover:border-marca-600/50 hover:bg-marca-50/50 disabled:cursor-progress disabled:opacity-60';

export function ModalPlanejar({ id, data }) {
  const { fichas } = useLoja(treinos);
  const [ocupado, setOcupado] = useState(false);
  const [outra, setOutra] = useState(false);
  const [tipo, setTipo] = useState('natacao');
  const [nome, setNome] = useState('');
  const [minutos, setMinutos] = useState('');
  const [erro, setErro] = useState('');

  async function criar(dados) {
    setOcupado(true);
    try {
      await planejar({ data, ...dados });
    } catch (falha) {
      setOcupado(false);
      return setErro(traduzirErro(falha));
    }
    fecharModal(id);
    toast(`${dados.nome} planejado para ${dataLonga(data)}.`);
    return undefined;
  }

  function criarOutra() {
    const m = minutos.trim() ? Math.round(lerNumero(minutos) ?? 0) : null;
    if (m != null && (m < 1 || m > 1440)) return setErro('Tempo em minutos, de 1 a 1440.');
    return criar({ tipo, nome: nome.trim() || TIPOS_TREINO[tipo], ...(m && { duracao_min: m }) });
  }

  return (
    <Modal id={id} titulo={`Planejar para ${dataLonga(data)}`} subtitulo="Um toque planeja. Mover ou trocar depois é fácil." tamanho="larga">
      <Grupo titulo="Corrida e caminhada">
        {RAPIDOS.map(r => (
          <button key={r.nome} type="button" className={opcao} disabled={ocupado} onClick={() => criar({ tipo: r.tipo, nome: r.nome, distancia_km: r.distancia_km, duracao_min: r.duracao_min })}>
            <b className="text-sm">{r.nome}</b><span className="text-xs text-texto-2">{TIPOS_TREINO[r.tipo]} · {r.detalhe}</span>
          </button>
        ))}
      </Grupo>

      <Grupo titulo="Musculação por foco" dica="O Kelmor monta os exercícios na hora, com o seu equipamento.">
        {Object.entries(FOCOS).map(([foco, rotulo]) => (
          <button key={foco} type="button" className={opcao} disabled={ocupado} onClick={() => criar({ tipo: 'forca', nome: rotulo, foco })}>
            <b className="text-sm">{rotulo}</b><span className="text-xs text-texto-2">Gerado na hora</span>
          </button>
        ))}
      </Grupo>

      <Grupo titulo="Suas fichas">
        {fichas.length ? fichas.map(f => (
          <button key={f.id} type="button" className={opcao} disabled={ocupado} onClick={() => criar({ tipo: 'forca', nome: f.nome, ficha_id: f.id })}>
            <b className="w-full truncate text-sm">{f.nome}</b><span className="text-xs text-texto-2">{f.itens.length} exercícios</span>
          </button>
        )) : <p className="col-span-full text-sm text-texto-2">Nenhuma ficha ainda. Crie uma em Biblioteca para planejar com ela.</p>}
      </Grupo>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={opcao} disabled={ocupado} onClick={() => criar({ tipo: 'descanso', nome: 'Descanso' })}>
          <b className="inline-flex items-center gap-1.5 text-sm"><Icone nome="cafe" className="size-4" />Descanso</b><span className="text-xs text-texto-2">Mantém a sequência</span>
        </button>
        <button type="button" className={cx(opcao, outra && 'border-marca-600 bg-marca-50')} aria-expanded={outra} onClick={() => setOutra(v => !v)}>
          <b className="text-sm">Outra atividade</b><span className="text-xs text-texto-2">Natação, yoga, esporte…</span>
        </button>
      </div>

      {outra && (
        <div className="flex flex-col gap-3 rounded-xl bg-superficie-2 p-3.5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={campo}>
              <span className={campoRotulo}>Tipo</span>
              <select className={seletor('campo')} value={tipo} onChange={e => setTipo(e.target.value)}>
                {Object.entries(TIPOS_TREINO).filter(([t]) => t !== 'forca').map(([t, r]) => <option key={t} value={t}>{r}</option>)}
              </select>
            </label>
            <label className={campo}>
              <span className={campoRotulo}>Nome <small>(opcional)</small></span>
              <input className={campoInput()} value={nome} maxLength={60} placeholder={TIPOS_TREINO[tipo]} onChange={e => setNome(e.target.value)} />
            </label>
            <label className={campo}>
              <span className={campoRotulo}>Minutos <small>(opcional)</small></span>
              <input className={campoInput()} inputMode="numeric" value={minutos} placeholder="45" onChange={e => setMinutos(e.target.value)} />
            </label>
          </div>
          <button type="button" className={cx(btn('primario'), 'self-start')} disabled={ocupado} onClick={criarOutra}>Planejar</button>
        </div>
      )}
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

function Grupo({ titulo, dica, children }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold text-texto-2">{titulo}{dica && <span className="font-normal text-texto-3"> · {dica}</span>}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</div>
    </div>
  );
}

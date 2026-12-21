import { useState } from 'react';
import { listarModelosIa, salvarIa, removerIa } from '../../lib/conta.js';
import { traduzirErro } from '../../lib/erros.js';
import { confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { modalInfo } from '../../modais/Modal.jsx';
import { Bloco, CampoSenha } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Aba IA
 *
 *  Cada conta escolhe a IA (xAI, OpenAI, Claude, Gemini…), o modelo, e
 *  cadastra a própria chave, pagando só o próprio uso. Passos: escolher
 *  a IA → colar a chave → "Ver modelos" (a chave é conferida no provedor)
 *  → escolher o modelo → Salvar. Para trocar só o modelo, a chave pode
 *  ficar em branco: vale a guardada. A chave nunca volta do servidor.
 * ------------------------------------------------------------------ */

const dolares = v => `US$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const MAX_NO_SELETOR = 80;   // acima disso, campo com busca (datalist)

export function AbaIa({ ia, provedores, aoSalvar }) {
  const [editando, setEditando] = useState(!ia.temChave);
  const atual = provedores.find(p => p.id === ia.provedor);

  return (
    <Bloco
      titulo="Inteligência artificial"
      descricao="Lê PDF, fotos e CSV, e faz o assistente e o Telegram funcionarem. Escolha a IA que preferir e use a sua chave: você paga só o seu uso, direto ao provedor."
    >
      {ia.temChave && !editando && (
        <Situacao ia={ia} provedor={atual} aoTrocar={() => setEditando(true)} aoSalvar={aoSalvar} />
      )}
      {editando && (
        <Formulario
          ia={ia} provedores={provedores}
          aoCancelar={ia.temChave ? () => setEditando(false) : null}
          aoSalvar={r => { aoSalvar(r); setEditando(false); }}
        />
      )}
    </Bloco>
  );
}

function Situacao({ ia, provedor, aoTrocar, aoSalvar }) {
  const [removendo, setRemovendo] = useState(false);

  async function remover() {
    const ok = await confirmar({
      titulo: 'Remover a IA desta conta?',
      mensagem: 'A leitura de PDF e fotos, o assistente e o Telegram param de usar IA até você cadastrar outra.',
    });
    if (!ok) return;
    setRemovendo(true);
    try {
      aoSalvar(await removerIa());
      toast('IA removida.');
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    } finally {
      setRemovendo(false);
    }
  }

  const uso = ia.limiteUsd > 0 ? `${dolares(ia.gastoUsd)} de ${dolares(ia.limiteUsd)}` : dolares(ia.gastoUsd);
  return <>
    <div className="flex flex-col gap-1 rounded-xl bg-verde-100 px-4 py-3 text-sm text-verde-700">
      <span className="inline-flex items-center gap-2 font-semibold [&_svg]:size-4.5"><Icone nome="check" />{provedor?.nome ?? ia.provedor} · {ia.modelo}</span>
      <span>Chave terminada em …{ia.final}</span>
      <span>
        {provedor?.custoConhecido
          ? <>Uso neste mês: {uso}</>
          : <>O gasto aparece no painel do provedor ({provedor?.painel})</>}
      </span>
    </div>
    <Avisos provedor={provedor} leImagem={ia.leImagem} />
    <div className="flex flex-wrap gap-2">
      <button type="button" className={btn('secundario')} onClick={aoTrocar} disabled={removendo}>
        <Icone nome="repetir" />Trocar IA ou modelo
      </button>
      <button type="button" className={cx(btn('fantasma'), 'text-vermelho-600')} onClick={remover} disabled={removendo}>
        <Icone nome="lixeira" />{removendo ? 'Removendo…' : 'Remover'}
      </button>
    </div>
  </>;
}

/** O que a IA escolhida não faz (áudio, imagem). */
function Avisos({ provedor, leImagem }) {
  if (!provedor) return null;
  const avisos = [];
  if (!provedor.ouveAudio) avisos.push('Não ouve áudio: no Telegram, mande o pedido por texto (xAI, OpenAI e Groq ouvem).');
  if (leImagem === false) avisos.push('Este modelo não lê fotos nem PDF escaneado. PDF com texto, CSV e OFX funcionam.');
  if (!avisos.length) return null;
  return (
    <ul className="flex flex-col gap-1 text-sm text-texto-2">
      {avisos.map(a => <li key={a} className="flex gap-2 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-amarelo-700"><Icone nome="alerta" />{a}</li>)}
    </ul>
  );
}

function Formulario({ ia, provedores, aoCancelar, aoSalvar }) {
  const [provedor, setProvedor] = useState(ia.provedor ?? provedores[0]?.id);
  const [chave, setChave] = useState('');
  const [lista, setLista] = useState(null);       // modelos do provedor, depois de "Ver modelos"
  const [modelo, setModelo] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);   // 'modelos' | 'salvar'

  const p = provedores.find(x => x.id === provedor);
  const temGuardada = ia.temChave && ia.provedor === provedor;   // dá para deixar a chave em branco

  function escolherProvedor(id) {
    setProvedor(id);
    setChave('');
    setLista(null);
    setModelo('');
    setErro('');
  }

  async function verModelos() {
    setErro('');
    if (!chave.trim() && !temGuardada) return setErro(`Cole a chave da ${p.nome}.`);
    setOcupado('modelos');
    try {
      const r = await listarModelosIa(provedor, chave.trim() || undefined);
      setLista(r.modelos);
      setModelo(temGuardada && r.modelos.includes(ia.modelo) ? ia.modelo : r.sugerido || '');
    } catch (falha) {
      setLista(null);
      setErro(traduzirErro(falha));
    } finally {
      setOcupado(null);
    }
  }

  async function salvar() {
    setErro('');
    if (!lista) return verModelos();
    if (!modelo.trim()) return setErro('Escolha um modelo da lista.');
    setOcupado('salvar');
    try {
      const r = await salvarIa({ provedor, modelo: modelo.trim(), chave: chave.trim() || undefined });
      toast(`Pronto: a IA agora é ${p.nome} · ${modelo.trim()}.`);
      aoSalvar(r);
    } catch (falha) {
      setErro(traduzirErro(falha));
      setOcupado(null);
    }
  }

  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={e => { e.preventDefault(); salvar(); }}>
      <fieldset className="flex flex-col gap-2">
        <legend className={cx(campoRotulo, 'mb-2')}>1. Qual IA?</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {provedores.map(x => (
            <label key={x.id}
                   className={cx(
                     'flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors duration-150',
                     x.id === provedor ? 'border-marca-600 bg-marca-50 text-marca-800' : 'border-borda hover:border-borda-forte',
                   )}>
              <input type="radio" name="provedor-ia" className="sr-only" checked={x.id === provedor} onChange={() => escolherProvedor(x.id)} />
              <span className={cx('size-3.5 shrink-0 rounded-full border-2', x.id === provedor ? 'border-marca-600 bg-marca-600 shadow-[inset_0_0_0_2px_white]' : 'border-borda-forte')} />
              {x.nome}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <CampoSenha
          rotulo={`2. Chave da ${p.nome}`}
          dica={temGuardada ? `(em branco: mantém a atual, …${ia.final})` : undefined}
          valor={chave} aoMudar={v => { setChave(v); setLista(null); }} autoComplete="off"
        />
        <p className="text-xs text-texto-3">
          Crie em <a className="font-semibold text-marca-700" href={`https://${p.painel}`} target="_blank" rel="noopener noreferrer">{p.painel}</a>
          {p.prefixo && <> · começa com "{p.prefixo}"</>}. Coloque crédito na conta do provedor antes de usar.
        </p>
      </div>

      {lista ? (
        <label className={campo}>
          <span className={campoRotulo}>3. Modelo <small>({lista.length} disponíveis para a sua chave)</small></span>
          {lista.length <= MAX_NO_SELETOR ? (
            <select className={campoInput()} value={modelo} onChange={e => setModelo(e.target.value)}>
              <option value="">Escolha…</option>
              {lista.map(id => <option key={id} value={id}>{id}</option>)}
            </select>
          ) : <>
            <input className={campoInput()} list="modelos-ia" value={modelo} placeholder="Digite para buscar…" spellCheck={false} onChange={e => setModelo(e.target.value)} />
            <datalist id="modelos-ia">{lista.map(id => <option key={id} value={id} />)}</datalist>
          </>}
        </label>
      ) : (
        <button type="button" className={cx(btn('secundario'), 'self-start')} onClick={verModelos} disabled={!!ocupado}>
          <Icone nome={ocupado === 'modelos' ? 'relogio' : 'busca'} />{ocupado === 'modelos' ? 'Conferindo a chave…' : '3. Conferir chave e ver modelos'}
        </button>
      )}

      <Avisos provedor={p} />
      {erro && <p className={classeErro} role="alert">{erro}</p>}

      <div className="flex flex-wrap gap-2">
        {lista && (
          <button type="submit" className={btn('marca')} disabled={!!ocupado || !modelo.trim()}>
            <Icone nome={ocupado === 'salvar' ? 'relogio' : 'check'} />{ocupado === 'salvar' ? 'Salvando…' : 'Salvar'}
          </button>
        )}
        {aoCancelar && <button type="button" className={btn('fantasma')} onClick={aoCancelar} disabled={!!ocupado}>Cancelar</button>}
      </div>

      <div className={modalInfo}>
        <span>A chave é conferida no provedor, guardada criptografada e nunca aparece de novo, nem para você.</span>
        <span>Para ler extratos e conversar no assistente, prefira um modelo que leia imagens e use ferramentas. O OpenRouter dá acesso a centenas de modelos com uma chave só.</span>
      </div>
    </form>
  );
}

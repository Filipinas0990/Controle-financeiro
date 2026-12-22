import { useEffect, useRef, useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { useRota } from '../../hooks/useRota.js';
import {
  gravacao, comecarGravacao, verificarContagem, adicionarPosicao, pausarGravacao, continuarGravacao, salvarGravacao,
  descartarGravacao, segundosGravados, fmtRitmo, fmtVelocidade, lerPreparo, lembrarPreparo, MODALIDADES_GPS,
} from '../../lib/gps.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { dataLonga, hojeIso } from '../../lib/datas.js';
import { btn, campo, campoInput, campoRotulo, card, cardSub, cx } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Chip, Escolhas, Percurso, fmtCronometro, lerNumero, rotuloPequeno, useAgora } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Atividade com GPS
 *
 *  PrepararGps (#/treinos/treinar/gps[/<modalidade>]): modalidade, meta,
 *  contagem, permissão de localização, tela ligada e bateria.
 *  GravandoGps (#/treinos/gps): tempo, distância, ritmo e o traço.
 * ------------------------------------------------------------------ */

const METAS = [['livre', 'Livre'], ['distancia', 'Distância'], ['tempo', 'Tempo'], ['ritmo', 'Ritmo']];
const CONTAGENS = [[0, 'Sem'], [3, '3 s'], [5, '5 s'], [10, '10 s']];
const temGps = () => typeof navigator !== 'undefined' && 'geolocation' in navigator;

export function PrepararGps() {
  const preset = useRota().split('/')[3];
  const lembrado = lerPreparo();
  const [modalidade, setModalidade] = useState(MODALIDADES_GPS[preset] ? preset : lembrado.modalidade);
  const [meta, setMeta] = useState('livre');
  const [valorMeta, setValorMeta] = useState('');
  const [contagem, setContagem] = useState(lembrado.contagem_s);
  const [tela, setTela] = useState(lembrado.tela);
  const [permissao, setPermissao] = useState(temGps() ? 'desconhecida' : 'sem-gps');
  const [precisao, setPrecisao] = useState(null);
  const [bateria, setBateria] = useState(null);
  const atual = useLoja(gravacao);

  useEffect(() => {
    navigator.permissions?.query({ name: 'geolocation' }).then(r => { if (r.state === 'granted') setPermissao('ok'); else if (r.state === 'denied') setPermissao('negada'); }).catch(() => {});
    navigator.getBattery?.().then(b => setBateria(Math.round(b.level * 100))).catch(() => {});
  }, []);

  function pedirLocalizacao() {
    setPermissao('pedindo');
    navigator.geolocation.getCurrentPosition(
      pos => { setPermissao('ok'); setPrecisao(Math.round(pos.coords.accuracy)); },
      erro => setPermissao(erro.code === 1 ? 'negada' : 'erro'),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  const unidadeMeta = { distancia: 'km', tempo: 'min', ritmo: 'min/km' }[meta];
  const metaValor = meta === 'ritmo' ? valorMeta.trim() : lerNumero(valorMeta);
  const metaOk = meta === 'livre' || (meta === 'ritmo' ? /^\d{1,2}:\d{2}$/.test(metaValor) : metaValor > 0);

  async function comecar() {
    if (atual) {
      const ok = await confirmar({ titulo: 'Já tem uma gravação aberta', mensagem: 'Descartar a anterior e começar outra?', botao: 'Descartar e começar' });
      if (!ok) { location.hash = '#/treinos/gps'; return; }
    }
    lembrarPreparo({ modalidade, contagem_s: contagem, tela });
    comecarGravacao({ modalidade, meta: { tipo: meta, valor: meta === 'livre' ? null : metaValor }, contagem_s: contagem });
    location.hash = '#/treinos/gps';
  }

  const resumo = [MODALIDADES_GPS[modalidade], meta === 'livre' ? 'sem meta' : `meta de ${valorMeta || '…'} ${unidadeMeta}`, contagem ? `contagem de ${contagem} s` : 'sem contagem'].join(' · ');

  return <>
    <a className="inline-flex items-center gap-1 self-start text-sm text-texto-2 no-underline hover:text-texto" href="#/treinos/treinar">
      <Icone nome="chev-esq" className="size-4" />Treinar
    </a>
    <section className={cx(card(), 'max-w-3xl gap-6')}>
      <div>
        <h2 className="font-titulo text-2xl font-normal">Atividade com GPS</h2>
        <p className={cardSub}>Corrida, caminhada ou bike. Confira o sinal antes de sair.</p>
      </div>

      <Secao titulo="Modalidade" dica={<>Natação, yoga e esporte não usam GPS: <button type="button" className="cursor-pointer font-semibold text-marca-700 underline" onClick={() => abrirModal('atividade')}>registre sem GPS</button>.</>}>
        <Escolhas opcoes={Object.entries(MODALIDADES_GPS)} valor={modalidade} aoMudar={setModalidade} rotulo="Modalidade" />
      </Secao>

      <Secao titulo="Meta (opcional)" dica="Sem meta, tempo, distância e ritmo aparecem do mesmo jeito.">
        <Escolhas opcoes={METAS} valor={meta} aoMudar={setMeta} rotulo="Meta" />
        {meta !== 'livre' && (
          <label className={cx(campo, 'max-w-60')}>
            <span className={campoRotulo}>{meta === 'distancia' ? 'Distância (km)' : meta === 'tempo' ? 'Tempo (min)' : 'Ritmo (min:seg por km)'}</span>
            <input className={campoInput()} inputMode={meta === 'ritmo' ? 'text' : 'decimal'} placeholder={meta === 'ritmo' ? '6:00' : meta === 'tempo' ? '30' : '5'}
                   value={valorMeta} onChange={e => setValorMeta(e.target.value)} />
          </label>
        )}
      </Secao>

      <Secao titulo="Contagem regressiva (opcional)" dica="Tempo e distância só começam no zero. A escolha fica guardada para a próxima vez.">
        <Escolhas opcoes={CONTAGENS} valor={contagem} aoMudar={setContagem} rotulo="Contagem" />
      </Secao>

      <Secao titulo="Localização" dica="A posição só é lida enquanto você grava. O traço é desenhado neste aparelho, sem serviço de mapa.">
        {permissao === 'ok' ? (
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-verde-700"><Icone nome="check" className="size-4" />Localização liberada{precisao != null && ` · precisão de ${precisao} m`}</p>
        ) : permissao === 'sem-gps' ? (
          <p className="text-sm text-vermelho-600">Este navegador não dá acesso à localização.</p>
        ) : permissao === 'negada' ? (
          <p className="text-sm text-vermelho-600">A localização está bloqueada para o Kelmor. Libere nas permissões do site (cadeado ao lado do endereço) e volte aqui.</p>
        ) : (
          <button type="button" className={cx(btn('secundario'), 'self-start')} onClick={pedirLocalizacao} disabled={permissao === 'pedindo'}>
            <Icone nome="alvo" />{permissao === 'pedindo' ? 'Procurando sinal…' : permissao === 'erro' ? 'Tentar de novo' : 'Permitir localização'}
          </button>
        )}
      </Secao>

      <Secao titulo="Tela e bateria" dica="Com a tela apagada o navegador para de ler a posição: a gravação pausa e o intervalo fica como trecho sem sinal.">
        <Chip ativo={tela} aoClicar={() => setTela(v => !v)}>{tela && <Icone nome="check" />}Manter a tela ligada{'wakeLock' in navigator ? '' : ' (não disponível aqui)'}</Chip>
        {bateria != null && (
          <p className={cx('text-sm', bateria < 30 ? 'font-semibold text-amarelo-700' : 'text-texto-2')}>
            Bateria em {bateria}%{bateria < 30 ? ': melhor carregar um pouco antes de sair.' : '.'}
          </p>
        )}
      </Secao>

      <p className="rounded-xl bg-superficie-2 px-4 py-3 text-sm text-texto-2"><b className="text-texto">Privado.</b> O percurso fica só na sua conta: o Kelmor não publica nem compartilha atividades.</p>

      <div className="flex flex-wrap items-center gap-3 border-t border-borda pt-5">
        <span className="min-w-0 flex-1 text-sm text-texto-2">{resumo}</span>
        <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={comecar} disabled={permissao !== 'ok' || !metaOk}>
          <Icone nome="cronometro" />Começar a gravar
        </button>
      </div>
      {permissao !== 'ok' && <p className="-mt-3 text-right text-xs text-texto-3">Libere a localização para começar.</p>}
    </section>
  </>;
}

function Secao({ titulo, dica, children }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <h3 className="text-md font-semibold">{titulo}</h3>
        {dica && <p className="mt-0.5 text-xs text-texto-2">{dica}</p>}
      </div>
      {children}
    </div>
  );
}

/* ---------- Gravando ---------- */

const segundosDoRitmo = texto => { const [m, s] = String(texto).split(':').map(Number); return m * 60 + s; };

export function GravandoGps() {
  const g = useLoja(gravacao);
  const agora = useAgora(true, g?.estado === 'contando' ? 200 : 1000);
  const [erroGps, setErroGps] = useState('');
  const [fim, setFim] = useState(false);
  const trava = useRef(null);
  const ativo = g && (g.estado === 'gravando' || g.estado === 'contando');

  useEffect(() => { verificarContagem(agora); }, [agora]);

  // Lê a posição só enquanto grava (ou conta): pausado, o GPS fica desligado.
  useEffect(() => {
    if (!ativo || !temGps()) return undefined;
    const id = navigator.geolocation.watchPosition(
      pos => { setErroGps(''); adicionarPosicao(pos); },
      erro => setErroGps(erro.code === 1 ? 'A localização foi bloqueada. Libere nas permissões do site.' : 'Sem sinal de GPS agora. Continue: os pontos voltam quando o sinal voltar.'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [ativo]);

  // Tela ligada (se escolhido) e pausa automática quando a tela apaga ou o app sai da frente.
  useEffect(() => {
    const querTela = lerPreparo().tela;
    const pedirTela = () => { if (querTela && document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(t => { trava.current = t; }).catch(() => {}); };
    const mudou = () => {
      if (document.visibilityState === 'hidden') pausarGravacao('tela');
      else {
        if (gravacao.ler()?.motivoPausa === 'tela') continuarGravacao();
        pedirTela();
      }
    };
    pedirTela();
    document.addEventListener('visibilitychange', mudou);
    return () => { document.removeEventListener('visibilitychange', mudou); trava.current?.release?.().catch(() => {}); };
  }, []);

  if (!g) return null;
  const segundos = segundosGravados(g, agora);
  const km = g.metros / 1000;
  const bike = g.modalidade === 'bicicleta';

  let progresso = null;
  if (g.meta?.tipo === 'distancia') progresso = { fracao: km / g.meta.valor, texto: `${km.toFixed(2).replace('.', ',')} de ${String(g.meta.valor).replace('.', ',')} km` };
  if (g.meta?.tipo === 'tempo') progresso = { fracao: segundos / (g.meta.valor * 60), texto: `${Math.floor(segundos / 60)} de ${g.meta.valor} min` };
  if (g.meta?.tipo === 'ritmo' && g.metros > 200) {
    const alvo = segundosDoRitmo(g.meta.valor);
    const atual = segundos / km;
    progresso = { fracao: null, texto: atual <= alvo ? `No ritmo (meta ${g.meta.valor}/km)` : `${fmtRitmo(atual - alvo, 1000)} acima da meta de ${g.meta.valor}/km` };
  }

  async function descartar() {
    const ok = await confirmar({ titulo: 'Descartar a gravação?', mensagem: 'Tempo, distância e percurso somem. Nada é salvo.', botao: 'Descartar' });
    if (!ok) return;
    descartarGravacao();
    location.hash = '#/treinos/treinar';
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4 pb-24">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-2xs font-bold uppercase tracking-wider text-laranja-700">{g.estado === 'pausado' ? 'Pausado' : 'Gravando'} · GPS</p>
          <h1 className="font-titulo text-[28px] leading-tight">{MODALIDADES_GPS[g.modalidade]}</h1>
        </div>
        <button type="button" className={btn('fantasma')} onClick={descartar}>Descartar</button>
      </header>

      {g.estado === 'contando' && (
        <div className="grid place-items-center rounded-3xl bg-marca-800 py-16 text-white">
          <span className="font-titulo text-[120px] leading-none tabular-nums">{Math.max(1, Math.ceil((g.comecaEm - agora) / 1000))}</span>
          <span className="mt-2 text-sm text-white/75">Prepare-se</span>
        </div>
      )}

      {g.estado !== 'contando' && (
        <section className={cx(card(), 'gap-5')}>
          <div className="grid grid-cols-3 gap-3 text-center">
            <Medida valor={fmtCronometro(segundos)} rotulo="Tempo" />
            <Medida valor={km.toFixed(2).replace('.', ',')} rotulo="km" />
            <Medida valor={bike ? fmtVelocidade(segundos, g.metros) : fmtRitmo(segundos, g.metros)} rotulo={bike ? 'km/h' : 'ritmo /km'} />
          </div>
          {progresso && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-texto-2">{progresso.texto}</span>
              {progresso.fracao != null && (
                <span className="block h-2 overflow-hidden rounded-full bg-superficie-2">
                  <span className="block h-full rounded-full bg-verde-600 transition-[width] duration-500" style={{ width: `${Math.min(100, progresso.fracao * 100)}%` }} />
                </span>
              )}
            </div>
          )}
          {g.pontos.length >= 2 ? <Percurso linha={g.pontos} altura={240} />
            : <p className="rounded-xl bg-superficie-2 px-4 py-10 text-center text-sm text-texto-2">{g.estado === 'gravando' ? 'Procurando sinal… o traço aparece assim que o GPS achar você.' : 'Pausado.'}</p>}
          {erroGps && <p className="text-sm text-amarelo-700" role="status">{erroGps}</p>}
          {g.trechosSemSinal > 0 && <p className="text-xs text-texto-3">{g.trechosSemSinal} {g.trechosSemSinal === 1 ? 'trecho' : 'trechos'} sem sinal (tela apagada), fora do tempo.</p>}
        </section>
      )}

      {!fim ? (
        <div className="flex flex-wrap gap-2">
          {g.estado === 'pausado'
            ? <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={continuarGravacao}><Icone nome="seta-dir" />Continuar</button>
            : <button type="button" className={btn('secundario', { tamanho: 'grande' })} onClick={() => pausarGravacao()} disabled={g.estado === 'contando'}>Pausar</button>}
          <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={() => { pausarGravacao(); setFim(true); }} disabled={g.estado === 'contando'}>
            <Icone nome="check" />Terminar
          </button>
        </div>
      ) : <Finalizar aoVoltar={() => { setFim(false); continuarGravacao(); }} />}
    </div>
  );
}

function Medida({ valor, rotulo }) {
  return (
    <div className="flex flex-col items-center">
      <strong className="font-mono text-[30px] font-semibold leading-none tabular-nums sm:text-[38px]">{valor}</strong>
      <span className="mt-1.5 text-xs text-texto-2">{rotulo}</span>
    </div>
  );
}

function Finalizar({ aoVoltar }) {
  const g = useLoja(gravacao);
  const [nome, setNome] = useState(`${MODALIDADES_GPS[g.modalidade]} de ${dataLonga(hojeIso()).split(',')[0]}`);
  const [esforco, setEsforco] = useState(null);
  const [notas, setNotas] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setSalvando(true);
    try {
      const sessao = await salvarGravacao({ nome, esforco, notas });
      toast(`${MODALIDADES_GPS[sessao.tipo] ?? 'Atividade'} salva: ${String(sessao.distancia_km).replace('.', ',')} km em ${sessao.duracao_min} min.`);
      location.hash = `#/treinos/historico/sessao/${sessao.id}`;
    } catch (falha) {
      setSalvando(false);
      toast(`${traduzirErro(falha)} A gravação continua guardada neste aparelho.`, 'erro');
    }
  }

  return (
    <section className={cx(card(), 'gap-4')}>
      <h2 className="text-lg font-bold">Salvar a atividade</h2>
      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={nome} maxLength={60} onChange={e => setNome(e.target.value)} />
      </label>
      <div className="flex flex-col gap-2">
        <span className={campoRotulo}>Como foi? <small>De 1 (muito leve) a 10 (no limite). Opcional.</small></span>
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
            <Chip key={n} tamanho="sm" ativo={esforco === n} aoClicar={() => setEsforco(e => (e === n ? null : n))}>{n}</Chip>
          ))}
        </div>
      </div>
      <label className={campo}>
        <span className={campoRotulo}>Notas <small>(opcional)</small></span>
        <textarea className={cx(campoInput(), 'h-20 py-2')} value={notas} maxLength={1000} onChange={e => setNotas(e.target.value)} />
      </label>
      <p className={rotuloPequeno}>Só você vê esta atividade.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn('primario', { tamanho: 'grande' })} onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar atividade'}</button>
        <button type="button" className={btn('fantasma', { tamanho: 'grande' })} onClick={aoVoltar} disabled={salvando}>Voltar a gravar</button>
      </div>
    </section>
  );
}

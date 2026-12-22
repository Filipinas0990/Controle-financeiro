import { estado } from './estado.js';
import { ocorrencias, concluido, HORA_DIA_TODO } from './agenda.js';
import { deIso, isoLocal, hojeIso } from './datas.js';
import { toast } from './toasts.js';

/* ------------------------------------------------------------------ *
 *  Lembretes dos compromissos
 *
 *  Com o app aberto, confere a cada 30 s se algum compromisso entrou na
 *  janela do lembrete (15 min, 1 hora ou 1 dia antes). Avisa com um toast
 *  e, se a pessoa deixou, com uma notificação do navegador. Cada aviso sai
 *  uma vez só, mesmo com o app aberto em várias abas (fica anotado no
 *  localStorage).
 * ------------------------------------------------------------------ */

const CHAVE = 'cf_lembretes_avisados';
const INTERVALO_MS = 30_000;
let timer = null;

function lerAvisados() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch { return []; }
}

function guardarAvisados(lista) {
  try { localStorage.setItem(CHAVE, JSON.stringify(lista.slice(-300))); } catch { /* sem espaço: tudo bem */ }
}

/** Date do início do compromisso naquela data. */
function inicioDe(data, hora) {
  const [h, m] = (hora || HORA_DIA_TODO).split(':').map(Number);
  const d = deIso(data);
  d.setHours(h, m, 0, 0);
  return d;
}

function quandoFalta(inicio, agora, c) {
  const minutos = Math.round((inicio - agora) / 60000);
  const hora = c.hora ? ` às ${c.hora}` : '';
  if (isoLocal(inicio) !== isoLocal(agora)) return `amanhã${hora}`;
  if (!c.hora) return 'hoje';
  if (minutos <= 1) return 'agora';
  if (minutos < 60) return `em ${minutos} min${hora}`;
  return `hoje${hora}`;
}

function avisar(c, inicio, agora, chave) {
  const quando = quandoFalta(inicio, agora, c);
  toast(`Lembrete: ${c.titulo}, ${quando}.`, 'aviso');
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(c.titulo, { body: [capitalizarPrimeira(quando), c.local].filter(Boolean).join(' · '), tag: chave });
    } catch { /* alguns celulares só notificam por service worker */ }
  }
}

const capitalizarPrimeira = t => t.charAt(0).toUpperCase() + t.slice(1);

function verificar() {
  if (!estado.carregado || estado.tela !== 'app') return;
  const agora = new Date();
  // O maior lembrete é 1 dia antes: basta olhar hoje, amanhã e depois.
  const ate = isoLocal(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 2));
  const avisados = lerAvisados();
  const jaFoi = new Set(avisados);
  let mudou = false;

  for (const c of estado.compromissos) {
    if (!c.lembrete) continue;
    for (const data of ocorrencias(c, hojeIso(), ate)) {
      if (concluido(c, data)) continue;
      const inicio = inicioDe(data, c.hora);
      const lembrarEm = new Date(inicio.getTime() - c.lembrete * 60000);
      if (agora < lembrarEm || agora >= inicio) continue;
      const chave = `${c.id}|${data}|${c.hora || ''}|${c.lembrete}`;
      if (jaFoi.has(chave)) continue;
      jaFoi.add(chave);
      avisados.push(chave);
      mudou = true;
      avisar(c, inicio, agora, chave);
    }
  }
  if (mudou) guardarAvisados(avisados);
}

export function ligarLembretes() {
  desligarLembretes();
  verificar();
  timer = setInterval(verificar, INTERVALO_MS);
}

export function desligarLembretes() {
  clearInterval(timer);
  timer = null;
}

/** Pede para notificar (uma vez, quando a pessoa escolhe um lembrete). */
export function pedirPermissaoDeNotificar() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
  Notification.requestPermission().catch(() => {});
}

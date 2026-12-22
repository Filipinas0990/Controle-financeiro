import { estado } from './estado.js';
import { criarLoja } from './loja.js';
import { isoLocal } from './datas.js';
import { registrarTreino } from './treinos.js';

/* ------------------------------------------------------------------ *
 *  Atividade com GPS (corrida, caminhada, bike)
 *
 *  A posição só é lida enquanto grava, e o traço é desenhado aqui no
 *  aparelho, sem serviço de mapa. A gravação fica no localStorage a cada
 *  ponto: recarregar a página não perde nada. Na conta vai só a linha
 *  simplificada, junto com a sessão.
 *
 *  Tela bloqueada ou app em segundo plano: o navegador para de mandar
 *  posições. A gravação pausa sozinha e, na volta, o intervalo conta como
 *  trecho sem sinal (fica fora do tempo).
 * ------------------------------------------------------------------ */

export const MODALIDADES_GPS = { corrida: 'Corrida', caminhada: 'Caminhada', bicicleta: 'Bike' };

/** Velocidade máxima aceita (m/s): acima disso o ponto é salto de sinal. */
const VELOCIDADE_MAXIMA = { corrida: 9, caminhada: 4, bicicleta: 25 };
const PRECISAO_MINIMA_M = 35;
const PASSO_MINIMO_M = 3;
const MAX_PONTOS_SALVOS = 3000;

const RAIO_TERRA = 6_371_000;
const rad = g => (g * Math.PI) / 180;

/** Distância em metros entre [lat, lon] e [lat, lon] (haversine). */
export function distanciaM([lat1, lon1], [lat2, lon2]) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAIO_TERRA * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Projeção plana local (metros), boa para distâncias de uma atividade. */
function plano(pontos) {
  const lat0 = rad(pontos[0][0]);
  return pontos.map(([lat, lon]) => [rad(lon) * RAIO_TERRA * Math.cos(lat0), rad(lat) * RAIO_TERRA]);
}

function distanciaAoSegmento([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Douglas-Peucker: tira os pontos que se desviam menos que `tolerancia` metros da linha. */
export function simplificar(pontos, tolerancia = 4) {
  if (pontos.length < 3) return pontos.slice();
  const xy = plano(pontos);
  const manter = new Uint8Array(pontos.length);
  manter[0] = 1;
  manter[pontos.length - 1] = 1;
  const pilha = [[0, pontos.length - 1]];
  while (pilha.length) {
    const [i, j] = pilha.pop();
    let maior = 0;
    let indice = -1;
    for (let k = i + 1; k < j; k++) {
      const d = distanciaAoSegmento(xy[k], xy[i], xy[j]);
      if (d > maior) { maior = d; indice = k; }
    }
    if (indice >= 0 && maior > tolerancia) {
      manter[indice] = 1;
      pilha.push([i, indice], [indice, j]);
    }
  }
  return pontos.filter((_, k) => manter[k]);
}

/** Linha para guardar: [lat, lon] com 5 casas e no máximo 3000 pontos. */
export function linhaParaSalvar(pontos) {
  let linha = simplificar(pontos.map(([lat, lon]) => [lat, lon]));
  for (let tol = 8; linha.length > MAX_PONTOS_SALVOS; tol *= 2) linha = simplificar(linha, tol);
  return linha.map(([lat, lon]) => [+lat.toFixed(5), +lon.toFixed(5)]);
}

/** "5:32" (min:seg por km); sem distância: "—". */
export function fmtRitmo(segundos, metros) {
  if (!metros || metros < 50 || !segundos) return '—';
  const porKm = segundos / (metros / 1000);
  if (porKm > 60 * 60) return '—';
  return `${Math.floor(porKm / 60)}:${String(Math.round(porKm % 60)).padStart(2, '0')}`;
}

/** km/h, para bike. */
export const fmtVelocidade = (segundos, metros) => (segundos ? `${((metros / segundos) * 3.6).toFixed(1).replace('.', ',')}` : '0');

/** GPX simples (sem horários) da linha guardada, para exportar. */
export function gpxDe(nome, linha) {
  const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
  const pontos = linha.map(([lat, lon]) => `      <trkpt lat="${lat}" lon="${lon}"></trkpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Kelmor" xmlns="http://www.topografix.com/GPX/1/1">\n  <trk>\n    <name>${esc(nome)}</name>\n    <trkseg>\n${pontos}\n    </trkseg>\n  </trk>\n</gpx>\n`;
}

/* ---------- Gravação ---------- */

/*
 * { modalidade, meta: { tipo: 'livre'|'distancia'|'tempo'|'ritmo', valor }, contagem_s,
 *   estado: 'contando' | 'gravando' | 'pausado', comecaEm, inicio, pausadoDesde,
 *   pausadoMs, pontos: [[lat, lon, ms]], metros, trechosSemSinal, motivoPausa }
 */
export const gravacao = criarLoja(null);
const chave = () => `kelmor:gps:${estado.usuario?.id ?? 'anonimo'}`;

function guardar(proximo) {
  gravacao.definir(proximo);
  try {
    const valor = gravacao.ler();
    if (valor) localStorage.setItem(chave(), JSON.stringify(valor));
    else localStorage.removeItem(chave());
  } catch { /* sem espaço: segue na memória */ }
}

export function retomarGravacao() {
  if (gravacao.ler()) return;
  try {
    const salvo = JSON.parse(localStorage.getItem(chave()) ?? 'null');
    if (salvo?.modalidade && Array.isArray(salvo.pontos)) gravacao.definir(salvo);
  } catch { /* estragado: ignora */ }
}

/** Preferências da preparação (contagem e modalidade) lembradas para a próxima vez. */
const CHAVE_PREPARO = 'kelmor:gps-preparo';
export function lerPreparo() {
  try { return { modalidade: 'corrida', contagem_s: 0, tela: true, ...JSON.parse(localStorage.getItem(CHAVE_PREPARO) ?? '{}') }; } catch { return { modalidade: 'corrida', contagem_s: 0, tela: true }; }
}
export function lembrarPreparo(preparo) {
  try { localStorage.setItem(CHAVE_PREPARO, JSON.stringify(preparo)); } catch { /* ok */ }
}

export function comecarGravacao({ modalidade, meta = { tipo: 'livre', valor: null }, contagem_s = 0 }) {
  const agora = Date.now();
  guardar({
    modalidade, meta, contagem_s,
    estado: contagem_s ? 'contando' : 'gravando',
    comecaEm: agora + contagem_s * 1000, inicio: contagem_s ? null : agora,
    pausadoDesde: null, pausadoMs: 0, pontos: [], metros: 0, trechosSemSinal: 0, motivoPausa: null, novoTrecho: false,
  });
}

/** Fim da contagem regressiva: o tempo e a distância começam agora. */
export function verificarContagem(agora = Date.now()) {
  const g = gravacao.ler();
  if (g?.estado === 'contando' && agora >= g.comecaEm) guardar({ ...g, estado: 'gravando', inicio: g.comecaEm });
}

/** Recebe uma posição do navegador; descarta as imprecisas e os saltos. */
export function adicionarPosicao({ coords, timestamp }) {
  const g = gravacao.ler();
  if (!g || g.estado !== 'gravando' || coords.accuracy > PRECISAO_MINIMA_M) return;
  const ponto = [coords.latitude, coords.longitude, timestamp];
  const ultimo = g.pontos.at(-1);
  // Primeiro ponto, ou o primeiro depois de uma pausa: começa um trecho, sem somar distância.
  if (!ultimo || g.novoTrecho) { guardar({ ...g, pontos: [...g.pontos, ponto], novoTrecho: false }); return; }
  const metros = distanciaM(ultimo, ponto);
  if (metros < PASSO_MINIMO_M) return;
  const segundos = Math.max(1, (timestamp - ultimo[2]) / 1000);
  if (metros / segundos > VELOCIDADE_MAXIMA[g.modalidade]) return;
  guardar({ ...g, pontos: [...g.pontos, ponto], metros: g.metros + metros });
}

export function pausarGravacao(motivo = 'manual') {
  const g = gravacao.ler();
  if (g?.estado === 'gravando') guardar({ ...g, estado: 'pausado', pausadoDesde: Date.now(), motivoPausa: motivo });
}

/** Continua; a pausa por tela bloqueada vira um trecho sem sinal. */
export function continuarGravacao() {
  const g = gravacao.ler();
  if (g?.estado !== 'pausado') return;
  const pausa = Date.now() - g.pausadoDesde;
  // O que andou durante a pausa não conta: o próximo ponto começa um trecho novo.
  guardar({
    ...g, estado: 'gravando', pausadoDesde: null, pausadoMs: g.pausadoMs + pausa, motivoPausa: null, novoTrecho: true,
    trechosSemSinal: g.trechosSemSinal + (g.motivoPausa === 'tela' ? 1 : 0),
  });
}

/** Segundos em movimento (sem as pausas). */
export function segundosGravados(g, agora = Date.now()) {
  if (!g?.inicio) return 0;
  const fim = g.estado === 'pausado' ? g.pausadoDesde : agora;
  return Math.max(0, Math.round((fim - g.inicio - g.pausadoMs) / 1000));
}

export async function salvarGravacao({ nome, esforco = null, notas = '' }) {
  const g = gravacao.ler();
  if (!g) return null;
  const segundos = segundosGravados(g);
  const sessao = await registrarTreino({
    tipo: g.modalidade, nome: nome.trim().slice(0, 60) || MODALIDADES_GPS[g.modalidade],
    data: isoLocal(new Date(g.inicio ?? Date.now())),
    duracao_min: Math.min(1440, Math.max(1, Math.round(segundos / 60))),
    distancia_km: +(g.metros / 1000).toFixed(2),
    ...(esforco && { esforco }), ...(notas.trim() && { notas: notas.trim().slice(0, 1000) }),
    ...(g.pontos.length >= 2 && { percurso: { linha: linhaParaSalvar(g.pontos), trechos_sem_sinal: g.trechosSemSinal } }),
  });
  guardar(null);
  return sessao;
}

export const descartarGravacao = () => guardar(null);

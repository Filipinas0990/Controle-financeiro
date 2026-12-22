import { hojeIso, deIso, isoLocal } from './datas.js';
import { FOCOS, MODALIDADES_PROGRAMA } from '../../../backend/src/compartilhado/treinos.js';
import { diaDaSemana, inicioDaSemana, somarDias } from './treinos.js';

/* ------------------------------------------------------------------ *
 *  Plano: o calendário e o montador de programas
 *
 *  Estado de um treino planejado: planejado, feito, pulado, descanso ou
 *  prova. "Feito" não é guardado: sai de uma sessão no mesmo dia (mesma
 *  ficha, ou mesmo tipo quando o planejado não tem ficha).
 * ------------------------------------------------------------------ */

export { FOCOS, MODALIDADES_PROGRAMA };

export const ESTADOS_PLANO = {
  planejado: 'Planejado',
  feito:     'Feito',
  pulado:    'Pulado',
  descanso:  'Descanso',
  prova:     'Prova alvo',
};

const casaCom = (p, s) => s.data === p.data && (p.ficha_id ? s.ficha_id === p.ficha_id : s.tipo === p.tipo);

export function estadoDoPlanejado(p, sessoes) {
  if (p.tipo === 'descanso') return 'descanso';
  if (p.data && sessoes.some(s => casaCom(p, s))) return 'feito';
  if (p.estado === 'pulado') return 'pulado';
  if (p.prova) return 'prova';
  return 'planejado';
}

/**
 * O que aparece num dia do calendário: os planejados (com o estado) e as
 * sessões feitas que não casam com nenhum planejado.
 * → [{ chave, nome, tipo, estado, planejado?, sessao? }]
 */
export function itensDoDia(iso, planejados, sessoes) {
  const doDia = planejados.filter(p => p.data === iso);
  const sessoesDoDia = sessoes.filter(s => s.data === iso);
  const usadas = new Set();
  const itens = doDia.map(p => {
    const sessao = p.tipo === 'descanso' ? null : sessoesDoDia.find(s => !usadas.has(s.id) && casaCom(p, s));
    if (sessao) usadas.add(sessao.id);
    return { chave: `p:${p.id}`, nome: p.nome, tipo: p.tipo, estado: estadoDoPlanejado(p, sessoes), planejado: p, sessao: sessao ?? null };
  });
  for (const s of sessoesDoDia) {
    if (!usadas.has(s.id)) itens.push({ chave: `s:${s.id}`, nome: s.nome, tipo: s.tipo, estado: 'feito', planejado: null, sessao: s });
  }
  return itens;
}

/** Semanas (segunda a domingo) que cobrem o mês de `iso`: [[iso × 7], …]. */
export function semanasDoMes(iso) {
  const d = deIso(iso);
  const primeiro = isoLocal(new Date(d.getFullYear(), d.getMonth(), 1));
  const ultimo = isoLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const semanas = [];
  for (let inicio = inicioDaSemana(primeiro); inicio <= ultimo; inicio = somarDias(inicio, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => somarDias(inicio, i)));
  }
  return semanas;
}

/**
 * O treino de hoje, para o cartão "Próxima sessão":
 * { tipo: 'planejado', planejado } | { tipo: 'descanso', planejado } |
 * { tipo: 'ficha', ficha } | null (treino livre). Pula o que já foi feito.
 */
export function treinoDeHoje(planejados, sessoes, fichas, hoje = hojeIso()) {
  const doDia = planejados.filter(p => p.data === hoje);
  const aberto = doDia.find(p => p.tipo !== 'descanso' && estadoDoPlanejado(p, sessoes) !== 'feito' && p.estado !== 'pulado');
  if (aberto) return { tipo: 'planejado', planejado: aberto };
  const descanso = doDia.find(p => p.tipo === 'descanso');
  if (descanso && !sessoes.some(s => s.data === hoje)) return { tipo: 'descanso', planejado: descanso };
  if (doDia.length) return null;   // o calendário manda no dia: com tudo feito, sobra o treino livre
  const feitasHoje = new Set(sessoes.filter(s => s.data === hoje && s.ficha_id).map(s => s.ficha_id));
  const ficha = fichas.find(f => f.dias?.includes(diaDaSemana(hoje)) && !feitasHoje.has(f.id));
  return ficha ? { tipo: 'ficha', ficha } : null;
}

/** Próximos treinos planejados (a partir de amanhã), para o cartão de hoje. */
export const proximosPlanejados = (planejados, hoje = hojeIso(), n = 3) =>
  planejados.filter(p => p.data && p.data > hoje && p.tipo !== 'descanso' && p.estado !== 'pulado').slice(0, n);

/* ---------- Montador de programas ---------- */

/** Divisão dos dias de força quando o programa não usa fichas. */
const DIVISOES = {
  1: ['corpo'],
  2: ['corpo', 'corpo'],
  3: ['empurrar', 'puxar', 'pernas'],
  4: ['superior', 'inferior', 'superior', 'inferior'],
  5: ['empurrar', 'puxar', 'pernas', 'superior', 'inferior'],
  6: ['empurrar', 'puxar', 'pernas', 'empurrar', 'puxar', 'pernas'],
  7: ['empurrar', 'puxar', 'pernas', 'empurrar', 'puxar', 'pernas', 'corpo'],
};

/** Corrida pelo nível: km do leve e do longo, minutos do intervalado. */
const BASE_CORRIDA = {
  iniciante:     { leve: 3, longo: 5, intervalado: 30 },
  intermediario: { leve: 5, longo: 8, intervalado: 40 },
  avancado:      { leve: 8, longo: 14, intervalado: 50 },
};

const meioKm = km => Math.max(1, Math.round(km * 2) / 2);

/** Carga da semana: sobe 8% por semana, alivia a cada quarta, e a última antes da prova é leve. */
function fatorDaSemana(semana, ultimaAntesDaProva) {
  if (ultimaAntesDaProva) return 0.6;
  const subida = Math.min(1.6, 1 + 0.08 * semana);
  return semana % 4 === 3 ? subida * 0.8 : subida;
}

/** Semanas entre o início e a prova (contando a da prova), entre 1 e 26. */
export function semanasAteAProva(inicio, prova) {
  const dias = Math.round((deIso(prova) - deIso(inicioDaSemana(inicio))) / 86_400_000);
  return Math.max(1, Math.min(26, Math.floor(dias / 7) + 1));
}

/**
 * Monta as sessões do programa.
 * opcoes: { modalidade: 'forca'|'corrida'|'misto', inicio, semanas, dias: [1..7],
 *           fichas: [ficha], nivel, prova: { data, km, nome } | null }
 * → [{ data, tipo, nome, ficha_id?, foco?, distancia_km?, duracao_min?, prova? }]
 */
export function montarPrograma({ modalidade, inicio, semanas, dias, fichas = [], nivel = null, prova = null }) {
  const ordenados = [...new Set(dias)].sort((a, b) => a - b);
  // Misto: alterna força e corrida, começando pela força.
  const papel = ordenados.map((d, i) => (modalidade === 'misto' ? (i % 2 === 0 ? 'forca' : 'corrida') : modalidade));
  const diasForca = papel.filter(p => p === 'forca').length;
  const diasCorrida = papel.filter(p => p === 'corrida').length;
  const divisao = DIVISOES[Math.max(1, diasForca)] ?? DIVISOES[3];
  const base = BASE_CORRIDA[nivel ?? 'iniciante'];
  const tetoLongo = prova?.km ? Math.max(base.longo, prova.km * 0.9) : Infinity;
  const semanaDaProva = prova?.data ? inicioDaSemana(prova.data) : null;

  const sessoes = [];
  let forcaFeitas = 0;
  for (let w = 0; w < semanas; w++) {
    const segunda = somarDias(inicioDaSemana(inicio), w * 7);
    const ultimaAntes = semanaDaProva && somarDias(segunda, 7) === semanaDaProva;
    const fator = fatorDaSemana(w, ultimaAntes);
    let corridaNaSemana = 0;
    ordenados.forEach((d, i) => {
      const data = somarDias(segunda, d - 1);
      if (data < inicio || (prova?.data && data >= prova.data)) return;
      if (papel[i] === 'forca') {
        if (fichas.length) {
          const ficha = fichas[forcaFeitas % fichas.length];
          sessoes.push({ data, tipo: 'forca', nome: ficha.nome, ficha_id: ficha.id });
        } else {
          // Foco que aparece duas vezes na divisão vira A e B (Superior A, Superior B).
          const posicao = forcaFeitas % divisao.length;
          const foco = divisao[posicao];
          const repetida = divisao.filter(f => f === foco).length > 1;
          const letra = repetida ? ` ${'ABC'[divisao.slice(0, posicao).filter(f => f === foco).length]}` : '';
          sessoes.push({ data, tipo: 'forca', nome: `${FOCOS[foco]}${letra}`, foco });
        }
        forcaFeitas++;
        return;
      }
      corridaNaSemana++;
      const ultimaDaSemana = corridaNaSemana === diasCorrida;
      const meio = diasCorrida >= 3 && corridaNaSemana === Math.ceil(diasCorrida / 2);
      if (ultimaDaSemana && diasCorrida >= 2) {
        sessoes.push({ data, tipo: 'corrida', nome: 'Longão', distancia_km: meioKm(Math.min(tetoLongo, base.longo * fator)) });
      } else if (meio) {
        sessoes.push({ data, tipo: 'corrida', nome: 'Intervalado', duracao_min: Math.round(base.intervalado * Math.min(1.3, fator)) });
      } else {
        sessoes.push({ data, tipo: 'corrida', nome: 'Corrida leve', distancia_km: meioKm(Math.min(tetoLongo * 0.7, base.leve * fator)) });
      }
    });
  }
  if (prova?.data) {
    sessoes.push({ data: prova.data, tipo: 'corrida', nome: (prova.nome || `Prova de ${String(prova.km).replace('.', ',')} km`).slice(0, 60), distancia_km: prova.km ?? null, prova: true });
  }
  return sessoes;
}

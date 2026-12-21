/* ------------------------------------------------------------------ *
 *  Estudos: o que a API e o app compartilham
 *
 *  Cores das matérias, padrões do foco e a repetição espaçada dos
 *  cartões (decide quando cada cartão volta, pela resposta dada).
 * ------------------------------------------------------------------ */

export const CORES_MATERIA = {
  marca: 'Azul-marinho', azul: 'Azul', verde: 'Verde', amarelo: 'Amarelo',
  laranja: 'Laranja', vermelho: 'Vermelho', violeta: 'Violeta',
};

export const ORIGENS_ESTUDO = { foco: 'Foco', manual: 'Registro manual' };

export const PREFERENCIAS_ESTUDO_PADRAO = { foco_min: 25, pausa_min: 5, meta_min: 60, meta_cartoes: 20 };

/** As quatro respostas da revisão, da pior para a melhor. */
export const NOTAS = { errei: 'Errei', dificil: 'Difícil', bom: 'Bom', facil: 'Fácil' };

export const FACILIDADE_INICIAL = 2.5;
const FACILIDADE_MIN = 1.3;
const FACILIDADE_MAX = 3.0;
const INTERVALO_MAX = 365;

const arred2 = n => Math.round(n * 100) / 100;

/**
 * Próximo estado de um cartão depois da resposta.
 * `intervalo_dias` = em quantos dias ele volta (0 = ainda hoje).
 *
 *   errei   volta hoje, recomeça a contagem e fica um pouco mais difícil
 *   dificil volta logo (1 dia na primeira vez; depois +20%)
 *   bom     1 dia, depois 3, depois multiplica pela facilidade
 *   facil   4 dias na primeira vez; depois pula mais longe e fica mais fácil
 */
export function agendarCartao({ intervalo_dias = 0, facilidade = FACILIDADE_INICIAL, repeticoes = 0 } = {}, nota) {
  const f = Number(facilidade) || FACILIDADE_INICIAL;
  const i = Math.max(0, Number(intervalo_dias) || 0);
  let intervalo;
  let novaF = f;
  let reps = repeticoes + 1;

  if (nota === 'errei') {
    return { intervalo_dias: 0, facilidade: arred2(Math.max(FACILIDADE_MIN, f - 0.2)), repeticoes: 0 };
  }
  if (nota === 'dificil') {
    intervalo = repeticoes === 0 ? 1 : Math.max(i + 1, Math.round(i * 1.2));
    novaF = Math.max(FACILIDADE_MIN, f - 0.15);
  } else if (nota === 'bom') {
    intervalo = repeticoes === 0 ? 1 : repeticoes === 1 ? 3 : Math.max(i + 1, Math.round(i * f));
  } else if (nota === 'facil') {
    intervalo = repeticoes === 0 ? 4 : Math.max(i + 2, Math.round(i * f * 1.3));
    novaF = Math.min(FACILIDADE_MAX, f + 0.15);
  } else {
    throw new Error(`Resposta desconhecida: ${nota}`);
  }
  return { intervalo_dias: Math.min(INTERVALO_MAX, intervalo), facilidade: arred2(novaF), repeticoes: reps };
}

/** Soma dias a uma data AAAA-MM-DD (sem fuso: conta no calendário). */
export function somarDiasIso(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d + n));
  return data.toISOString().slice(0, 10);
}

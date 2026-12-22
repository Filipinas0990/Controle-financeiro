import { estado, avisarMudanca } from '../../lib/estado.js';
import {
  MESES_CURTOS, anoDe, mesDe, diasNoMes, nomeMes, chaveHoje, chaveDoIso,
  inicioDoMesIso, isoLocal, deIso, hojeIso, diasEntre,
} from '../../lib/datas.js';
import { capitalizar } from '../../lib/formato.js';

/* ------------------------------------------------------------------ *
 *  Relatórios: escolhas da tela e período
 *
 *  O período "mes" segue estado.mesSel (o mesmo mês das outras telas);
 *  os outros guardam as datas de início e fim (ISO "aaaa-mm-dd").
 * ------------------------------------------------------------------ */

export const rel = {
  aba:         'categorias',   // 'categorias' | 'fluxo' | 'limites'
  grafico:     'rosca',        // categorias: 'rosca' | 'linhas'
  escalaCat:   'dia',          // categorias em linhas: 'dia' | 'semana' | 'mes'
  escalaFluxo: 'dia',          // entradas x saídas: 'dia' | 'semana' | 'mes' | 'acumulado'
  naoPagas:    true,           // considerar o que ainda está pendente
  periodo:     { tipo: 'mes' },
};

export function mudarRel(campos) {
  Object.assign(rel, campos);
  avisarMudanca();
}

const pad = n => String(n).padStart(2, '0');
const somarDias = (iso, n) => { const d = deIso(iso); d.setDate(d.getDate() + n); return isoLocal(d); };
const fimDoMesIso = c => `${anoDe(c)}-${pad(mesDe(c) + 1)}-${pad(diasNoMes(c))}`;
const mesCurtoCap = c => capitalizar(MESES_CURTOS[mesDe(c)]);

/* "01/12" · "01/12/2026" · "1 Dez 2026" */
export const ddmm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const dmy  = iso => `${ddmm(iso)}/${iso.slice(0, 4)}`;
const diaMes = iso => `${iso.slice(8, 10)} ${mesCurtoCap(chaveDoIso(iso))}`;

const MESES_PRESET = { m3: 3, m6: 6, m12: 12 };

export const OPCOES_PERIODO = [
  { tipo: 'hoje',   rotulo: 'Hoje' },
  { tipo: 'semana', rotulo: 'Esta semana' },
  { tipo: 'mes',    rotulo: 'Este mês' },
  { tipo: 'm3',     rotulo: 'Últimos 3 meses' },
  { tipo: 'm6',     rotulo: 'Últimos 6 meses' },
  { tipo: 'm12',    rotulo: 'Últimos 12 meses' },
  { tipo: 'ano',    rotulo: 'Este ano' },
];

export function escolherPreset(tipo) {
  const hoje = hojeIso(), c = chaveHoje();
  if (tipo === 'mes') {
    estado.mesSel = c;
    mudarRel({ periodo: { tipo } });
    return;
  }
  let de, ate;
  if (tipo === 'hoje') de = ate = hoje;
  else if (tipo === 'semana') { de = somarDias(hoje, -deIso(hoje).getDay()); ate = somarDias(de, 6); }
  else if (tipo === 'ano') { de = `${anoDe(c)}-01-01`; ate = `${anoDe(c)}-12-31`; }
  else { de = inicioDoMesIso(c - MESES_PRESET[tipo] + 1); ate = fimDoMesIso(c); }
  mudarRel({ periodo: { tipo, de, ate } });
}

export function escolherIntervalo(de, ate) {
  if (de > ate) [de, ate] = [ate, de];
  mudarRel({ periodo: { tipo: 'livre', de, ate } });
}

/** { tipo, de, ate } do período aberto. */
export function periodoAtual() {
  const p = rel.periodo;
  if (p.tipo === 'mes') return { tipo: 'mes', de: inicioDoMesIso(estado.mesSel), ate: fimDoMesIso(estado.mesSel) };
  return p;
}

/** Setas ao lado do período: anda um período inteiro para trás ou para frente. */
export function deslocarPeriodo(passo) {
  const p = periodoAtual();
  if (p.tipo === 'mes') { estado.mesSel += passo; avisarMudanca(); return; }
  const meses = { ...MESES_PRESET, ano: 12 }[p.tipo];
  let de, ate;
  if (meses) {
    de  = inicioDoMesIso(chaveDoIso(p.de) + meses * passo);
    ate = fimDoMesIso(chaveDoIso(p.ate) + meses * passo);
  } else {
    const n = (diasEntre(p.de, p.ate) + 1) * passo;
    de = somarDias(p.de, n);
    ate = somarDias(p.ate, n);
  }
  mudarRel({ periodo: { ...p, de, ate } });
}

/** "Dezembro 2026" · "13 Dez - 19 Dez 2026" · "Out 2026 - Dez 2026" · "2026" */
export function rotuloPeriodo(p) {
  const cDe = chaveDoIso(p.de), cAte = chaveDoIso(p.ate);
  const mesInteiro = p.de === inicioDoMesIso(cDe) && p.ate === fimDoMesIso(cAte);
  if (mesInteiro && cDe === cAte) return `${nomeMes(cDe)} ${anoDe(cDe)}`;
  if (mesInteiro && mesDe(cDe) === 0 && mesDe(cAte) === 11 && anoDe(cDe) === anoDe(cAte)) return String(anoDe(cDe));
  if (mesInteiro) return `${mesCurtoCap(cDe)} ${anoDe(cDe)} - ${mesCurtoCap(cAte)} ${anoDe(cAte)}`;
  if (p.de === p.ate) return `${diaMes(p.de)} ${p.de.slice(0, 4)}`;
  if (p.tipo === 'livre') return `${dmy(p.de)} - ${dmy(p.ate)}`;
  return p.de.slice(0, 4) === p.ate.slice(0, 4)
    ? `${diaMes(p.de)} - ${diaMes(p.ate)} ${p.ate.slice(0, 4)}`
    : `${diaMes(p.de)} ${p.de.slice(0, 4)} - ${diaMes(p.ate)} ${p.ate.slice(0, 4)}`;
}

/* ------------------------------------------------------------------ *
 *  Escalas (diário, semanal, mensal) e os intervalos de cada uma
 * ------------------------------------------------------------------ */

export const ESCALAS = [['dia', 'diário'], ['semana', 'semanal'], ['mes', 'mensal']];

/** Escalas que fazem sentido no período (mensal num mês só, por exemplo, não). */
export function escalasDisponiveis(p) {
  const dias = diasEntre(p.de, p.ate) + 1;
  const meses = chaveDoIso(p.ate) - chaveDoIso(p.de) + 1;
  return { dia: dias <= 93, semana: dias > 7 && dias <= 740, mes: meses > 1 };
}

export function escalaEfetiva(escolhida, p) {
  const ok = escalasDisponiveis(p);
  return ok[escolhida] ? escolhida : ESCALAS.map(e => e[0]).find(e => ok[e]) || 'mes';
}

/**
 * Intervalos do período na escala: [{ de, ate, rotulo, longo }].
 * Semanas vão de domingo a sábado; a primeira e a última são cortadas no período.
 */
export function intervalos(p, escala) {
  const lista = [];
  if (escala === 'dia') {
    const anos = p.de.slice(0, 4) !== p.ate.slice(0, 4);
    for (let d = p.de; d <= p.ate; d = somarDias(d, 1)) {
      lista.push({ de: d, ate: d, rotulo: anos ? `${ddmm(d)}/${d.slice(2, 4)}` : ddmm(d), longo: dmy(d) });
    }
  } else if (escala === 'semana') {
    for (let d = p.de; d <= p.ate;) {
      let fim = somarDias(d, 6 - deIso(d).getDay());
      if (fim > p.ate) fim = p.ate;
      lista.push({ de: d, ate: fim, rotulo: d === fim ? ddmm(d) : `${ddmm(d)} - ${ddmm(fim)}`, longo: `${ddmm(d)} a ${dmy(fim)}` });
      d = somarDias(fim, 1);
    }
  } else {
    for (let c = chaveDoIso(p.de); c <= chaveDoIso(p.ate); c++) {
      const de = inicioDoMesIso(c) < p.de ? p.de : inicioDoMesIso(c);
      const ate = fimDoMesIso(c) > p.ate ? p.ate : fimDoMesIso(c);
      lista.push({ de, ate, rotulo: `${mesCurtoCap(c)}/${String(anoDe(c)).slice(2)}`, longo: `${nomeMes(c)} ${anoDe(c)}` });
    }
  }
  return lista;
}

/** Índice do intervalo que contém a data (a lista está em ordem). */
export function indiceDoIntervalo(lista, iso) {
  let lo = 0, hi = lista.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (lista[m].ate < iso) lo = m + 1; else hi = m;
  }
  return lo;
}

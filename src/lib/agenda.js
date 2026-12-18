import { estado } from './estado.js';
import { doContexto, valorEfetivo } from './calculos.js';
import { semAcento, capitalizar } from './formato.js';
import { deIso, isoLocal, somarMeses, diasEntre, hojeIso, dataLonga, anoDe, mesDe, diasNoMes } from './datas.js';

/* ------------------------------------------------------------------ *
 *  Agenda
 *
 *  O calendário junta duas fontes:
 *  - compromissos (tabela própria), com as repetições calculadas aqui;
 *  - lançamentos do espaço, no dia da data deles.
 *
 *  Cada item cai num grupo, que dá a cor e o filtro:
 *    compromissos  compromisso ainda não concluído
 *    contas        despesa pendente (conta ou fatura a pagar)
 *    receitas      receita pendente (a receber)
 *    concluidos    compromisso concluído ou lançamento pago/recebido
 * ------------------------------------------------------------------ */

export const GRUPOS = {
  compromissos: { rotulo: 'Compromissos',       ponto: 'bg-violeta-600',  chip: 'bg-violeta-100 text-violeta-700' },
  contas:       { rotulo: 'Contas e faturas',   ponto: 'bg-laranja-600',  chip: 'bg-laranja-100 text-laranja-700' },
  receitas:     { rotulo: 'Receitas previstas', ponto: 'bg-marca-600',    chip: 'bg-marca-100 text-marca-800' },
  concluidos:   { rotulo: 'Concluídos',         ponto: 'bg-texto-3',      chip: 'bg-borda/70 text-texto-3' },
};

export const OPCOES_REPETIR = [
  { id: 'nao',    rotulo: 'Não repete' },
  { id: 'semana', rotulo: 'Toda semana' },
  { id: 'mes',    rotulo: 'Todo mês' },
  { id: 'ano',    rotulo: 'Todo ano' },
];

export const OPCOES_LEMBRETE = [
  { id: null, rotulo: 'Sem lembrete' },
  { id: 15,   rotulo: '15 min antes' },
  { id: 60,   rotulo: '1 hora antes' },
  { id: 1440, rotulo: '1 dia antes' },
];

/** Hora usada para lembrar de um compromisso do dia todo. */
export const HORA_DIA_TODO = '09:00';

const somarDias = (data, n) => new Date(data.getFullYear(), data.getMonth(), data.getDate() + n);

/** "Hoje", "Amanhã" e "Próx. segunda" do formulário. */
export function atalhosDeData(agora = new Date()) {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const ateSegunda = ((8 - hoje.getDay()) % 7) || 7;
  return [
    { rotulo: 'Hoje',          data: isoLocal(hoje) },
    { rotulo: 'Amanhã',        data: isoLocal(somarDias(hoje, 1)) },
    { rotulo: 'Próx. segunda', data: isoLocal(somarDias(hoje, ateSegunda)) },
  ];
}

/* ------------------------------------------------------------------ *
 *  Repetições
 * ------------------------------------------------------------------ */

/** Datas ('AAAA-MM-DD') em que o compromisso acontece entre inicio e fim (inclusive). */
export function ocorrencias(c, inicio, fim) {
  if (c.data > fim) return [];
  if (!c.repetir || c.repetir === 'nao') return c.data >= inicio ? [c.data] : [];

  const base = deIso(c.data);
  const datas = [];

  if (c.repetir === 'semana') {
    const pulo = c.data < inicio ? Math.ceil(diasEntre(c.data, inicio) / 7) : 0;
    for (let d = somarDias(base, pulo * 7); isoLocal(d) <= fim; d = somarDias(d, 7)) datas.push(isoLocal(d));
    return datas;
  }

  // Todo mês / todo ano: mesmo dia (dia 31 cai no último dia dos meses mais curtos).
  const passo = c.repetir === 'ano' ? 12 : 1;
  const ini = deIso(inicio);
  const mesesAteInicio = (ini.getFullYear() - base.getFullYear()) * 12 + ini.getMonth() - base.getMonth();
  for (let n = Math.max(0, Math.floor(mesesAteInicio / passo) - 1); ; n++) {
    const iso = isoLocal(somarMeses(base, n * passo));
    if (iso > fim) break;
    if (iso >= inicio) datas.push(iso);
  }
  return datas;
}

export const concluido = (c, data) => c.concluidas.includes(data);

/* ------------------------------------------------------------------ *
 *  Itens do calendário
 * ------------------------------------------------------------------ */

const ORDEM_GRUPO = { compromissos: 0, contas: 1, receitas: 2, concluidos: 3 };

function ordenar(a, b) {
  return a.data.localeCompare(b.data)
    || ORDEM_GRUPO[a.grupo] - ORDEM_GRUPO[b.grupo]
    || (a.hora || '').localeCompare(b.hora || '')
    || a.titulo.localeCompare(b.titulo, 'pt-BR');
}

/**
 * Tudo o que a agenda mostra entre inicio e fim, em ordem:
 * [{ chave, origem: 'compromisso' | 'transacao', grupo, data, hora, titulo, valor?, compromisso?, transacao? }]
 */
export function itensDaAgenda(inicio, fim) {
  const itens = [];
  for (const c of estado.compromissos) {
    for (const data of ocorrencias(c, inicio, fim)) {
      const feito = concluido(c, data);
      itens.push({
        chave: `c:${c.id}:${data}`, origem: 'compromisso', grupo: feito ? 'concluidos' : 'compromissos',
        data, hora: c.hora, titulo: c.titulo, concluido: feito, compromisso: c,
      });
    }
  }
  for (const t of doContexto()) {
    if (t.dataEf < inicio || t.dataEf > fim) continue;
    const pago = t.status === 'pago';
    itens.push({
      chave: `t:${t.id}`, origem: 'transacao', grupo: pago ? 'concluidos' : t.tipo === 'saida' ? 'contas' : 'receitas',
      data: t.dataEf, hora: null, titulo: t.descricao, valor: valorEfetivo(t), concluido: pago, transacao: t,
    });
  }
  return itens.sort(ordenar);
}

/** Só os grupos ligados nos filtros da agenda. */
export function filtrarItens(itens, filtros = estado.filtrosAgenda) {
  return itens.filter(i => filtros[i.grupo]);
}

/** Compromissos (não concluídos) de hoje, do mais cedo para o mais tarde. */
export function compromissosDeHoje() {
  const hoje = hojeIso();
  return itensDaAgenda(hoje, hoje).filter(i => i.grupo === 'compromissos');
}

/** "sex, 25 de dezembro às 14:00" */
export function quandoTexto(data, hora) {
  return hora ? `${dataLonga(data)} às ${hora}` : dataLonga(data);
}

const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** "sexta, 18" */
export function diaDaSemana(iso) {
  const d = deIso(iso);
  return `${DIAS_LONGOS[d.getDay()]}, ${d.getDate()}`;
}

/** Dias ('AAAA-MM-DD') do calendário do mês: semanas inteiras, de domingo a sábado. */
export function diasDaGrade(chave) {
  const primeiro = new Date(anoDe(chave), mesDe(chave), 1);
  const total = Math.ceil((primeiro.getDay() + diasNoMes(chave)) / 7) * 7;
  return Array.from({ length: total }, (_, i) =>
    isoLocal(new Date(primeiro.getFullYear(), primeiro.getMonth(), 1 - primeiro.getDay() + i)));
}

/* ------------------------------------------------------------------ *
 *  Adicionar rápido: "Dentista sexta 14h", "Reunião amanhã às 9"
 *
 *  Entende hoje / amanhã / depois de amanhã, dias da semana (com
 *  "próxima" ou "que vem"), "dia 20", "20/12" e "20/12/2027", e horas
 *  como 14h, 14h30, 14:30, "às 9", "9 horas", "3 da tarde", meio-dia.
 *  O que sobra do texto vira o título. Sem data, é hoje; sem hora, o dia todo.
 * ------------------------------------------------------------------ */

const DIAS_SEMANA = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const PREFIXO = '(?:(?:na|no|nesta|neste|nessa|nesse|esta|este|essa|esse|em)\\s+)?';
const pad = n => String(n).padStart(2, '0');

export function interpretarTexto(texto, agora = new Date()) {
  const original = String(texto || '').normalize('NFC');
  // Mesma largura do original (só tira acentos): os índices batem nos dois.
  let busca = semAcento(original.toLowerCase());
  let resto = original;
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());

  /** Acha o padrão no texto sem acento (ou no original) e apaga o trecho dos dois textos. */
  function tirar(regex, noOriginal = false) {
    const m = (noOriginal ? resto.toLowerCase() : busca).match(regex);
    if (!m) return null;
    const fim = m.index + m[0].length;
    const branco = ' '.repeat(m[0].length);
    busca = busca.slice(0, m.index) + branco + busca.slice(fim);
    resto = resto.slice(0, m.index) + branco + resto.slice(fim);
    return m;
  }

  /* Hora */
  let hora = null;
  let m;
  if ((m = tirar(/(?:\b(?:as|ao)\s+)?\bmeio[\s-]dia\b/))) hora = '12:00';
  else if ((m = tirar(/(?:\b(?:as|a)\s+)?\bmeia[\s-]noite\b/))) hora = '00:00';
  else {
    // 14h, 14h30, 14:30, 9 horas (com "às" opcional) ou só "às 9". Sem acento,
    // "as 3" só é hora no fim do texto ou antes de uma data ("comprar as 3 camisetas" não é).
    let h = null, min = 0, periodo;
    if ((m = tirar(/(?:\b(?:as|a partir das|das)\s+)?\b([01]?\d|2[0-3])(?::([0-5]\d)|h([0-5]\d)?|\s*horas?\b)(?:\s*(?:da|de)\s+(manha|tarde|noite))?/))) {
      h = Number(m[1]); min = Number(m[2] || m[3] || 0); periodo = m[4];
    } else if (
      (m = tirar(/(?<![\p{L}\d])às\s+([01]?\d|2[0-3])(?![\d/:])(?:\s*(?:da|de)\s+(manhã|manha|tarde|noite))?(?![\p{L}\d])/u, true))
      || (m = tirar(/\b(?:as|a partir das)\s+([01]?\d|2[0-3])(?![\d/:])(?:\s*(?:da|de)\s+(manha|tarde|noite))?(?=\s*$|\s*[,.;]|\s+(?:hoje|amanha|depois|na|no|nesta|neste|nessa|nesse|esta|este|essa|esse|proxim\w*|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia|\d))/))
    ) {
      h = Number(m[1]); periodo = m[2];
    }
    if (h != null) {
      if ((periodo === 'tarde' || periodo === 'noite') && h < 12) h += 12;
      hora = `${pad(h)}:${pad(min)}`;
    }
  }

  /* Data */
  let data = null;
  if (tirar(/\bdepois\s+de\s+amanha\b/))                data = somarDias(hoje, 2);
  else if (tirar(/\b(?:para\s+)?amanha\b/))             data = somarDias(hoje, 1);
  else if (tirar(/\b(?:para\s+)?hoje\b/))               data = hoje;
  else if ((m = tirar(new RegExp(`${PREFIXO}\\b(?:(proxima|proximo)\\s+)?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[\\s-]feira)?(?:\\s+(que\\s+vem))?\\b`)))) {
    let dif = (DIAS_SEMANA[m[2]] - hoje.getDay() + 7) % 7;
    const jaPassou = hora && dif === 0 && hora <= `${pad(agora.getHours())}:${pad(agora.getMinutes())}`;
    if (dif === 0 && (m[1] || m[3] || jaPassou)) dif = 7;
    data = somarDias(hoje, dif);
  } else if ((m = tirar(/\b(?:(?:no\s+)?dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    const dia = Number(m[1]), mes = Number(m[2]) - 1;
    let ano = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : hoje.getFullYear();
    let d = new Date(ano, mes, dia);
    if (!m[3] && d < hoje) d = new Date(ano + 1, mes, dia);
    if (d.getDate() === dia && d.getMonth() === mes) data = d;
  } else if ((m = tirar(/\b(?:no\s+)?dia\s+(\d{1,2})\b/))) {
    const dia = Number(m[1]);
    for (let n = 0; n < 3 && !data; n++) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() + n, dia);
      if (d.getDate() === dia && d >= hoje) data = d;
    }
  }

  // O que sobrou é o título, sem as palavras de ligação soltas nas pontas.
  const titulo = resto
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:às|as|de|do|da|no|na|em|para|pra|dia|,|-)\s+)+/i, '')
    .replace(/(?:\s+(?:às|as|de|do|da|no|na|em|para|pra|dia|,|-))+$/i, '')
    .replace(/^[,\-\s]+|[,\-\s]+$/g, '');

  return {
    titulo: titulo ? capitalizar(titulo) : '',
    data:   isoLocal(data || hoje),
    hora,
  };
}

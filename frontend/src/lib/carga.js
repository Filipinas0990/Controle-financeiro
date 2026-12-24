import { estado, avisarMudanca } from './estado.js';
import { backend } from './armazenamento.js';
import { chaveDoNome, chaveDoIso, isoLocal, inicioDoMesIso } from './datas.js';
import { carregarTarefas, aplicarTarefas } from './tarefas-dados.js';
import { carregarMetas, aplicarMetas } from './metas.js';

/* ------------------------------------------------------------------ *
 *  Carga
 * ------------------------------------------------------------------ */

export function prepararMes(m) {
  return { ...m, contexto: m.contexto || 'pessoal', chave: chaveDoNome(m.nome) };
}

/**
 * Data efetiva de um lançamento. Linhas antigas não têm "data":
 * valem o mês a que pertencem (no dia em que foram criadas, se for o
 * mesmo mês) e, quando o nome do mês não diz nada, a data de criação.
 */
function dataEfetiva(t, mes) {
  if (t.data) return String(t.data).slice(0, 10);
  const criado = isoLocal(new Date(t.criado_em));
  if (mes?.chave != null && chaveDoIso(criado) !== mes.chave) {
    return inicioDoMesIso(mes.chave);
  }
  return criado;
}

function prepararTransacao(t, mes) {
  const dataEf = dataEfetiva(t, mes);
  return {
    ...t,
    status:   t.status === 'pendente' ? 'pendente' : 'pago',
    dataEf,
    chave:    chaveDoIso(dataEf),
    contexto: mes?.contexto || 'pessoal',
  };
}

/** mes "2026-12" vira chave; valor null (sem limite dali em diante) continua null. */
function prepararLimite(l) {
  return { ...l, valor: l.valor == null ? null : Number(l.valor), chave: chaveDoIso(l.mes) };
}

/** data 'AAAA-MM-DD', hora 'HH:MM' (null = o dia todo) e as datas concluídas no mesmo formato. */
function prepararCompromisso(c) {
  return {
    ...c,
    data:       String(c.data).slice(0, 10),
    hora:       c.hora ? String(c.hora).slice(0, 5) : null,
    repetir:    c.repetir || 'nao',
    lembrete:   c.lembrete == null ? null : Number(c.lembrete),
    concluidas: (c.concluidas || []).map(d => String(d).slice(0, 10)),
  };
}

export async function carregarDados() {
  const [meses, transacoes, limites, compromissos, categorias, tarefas, metas, empresa] = await Promise.all([
    backend().listarTudo('meses'),
    backend().listarTudo('transacoes'),
    backend().listarTudo('limites'),
    backend().listarTudo('compromissos'),
    backend().listarTudo('categorias'),
    // As tarefas não derrubam as finanças: se falharem, fica o que já havia na tela.
    // Na demonstração ficam de fora (moram na conta).
    estado.demo ? null : carregarTarefas()
      .catch((erro) => { console.error('Falha ao carregar as tarefas:', erro); return null; }),
    estado.demo ? null : carregarMetas()
      .catch((erro) => { console.error('Falha ao carregar as metas:', erro); return null; }),
    estado.contexto === 'empresa' ? backend().empresa() : null,
  ]);
  if (empresa) estado.empresa = empresa;
  estado.categorias = categorias;
  if (tarefas) aplicarTarefas(tarefas);
  if (metas) aplicarMetas(metas);
  estado.meses = meses.map(prepararMes);
  const porId  = new Map(estado.meses.map(m => [m.id, m]));
  estado.transacoes = transacoes.map(t => prepararTransacao(t, porId.get(t.mes_id)));
  estado.limites    = limites.map(prepararLimite);
  estado.compromissos = compromissos.map(prepararCompromisso);
  estado.carregado  = true;
  estado.cargas    += 1;
}

export async function recarregar() {
  await carregarDados();
  avisarMudanca();
}

/** Carga completa: mostra a tela de espera e, se falhar, a tela de erro (estado.erro). */
export async function carregarTudo() {
  estado.erro      = null;
  estado.carregado = false;
  avisarMudanca();
  try {
    await carregarDados();
  } catch (erro) {
    console.error('Falha ao carregar os dados:', erro);
    estado.erro = erro;
  }
  avisarMudanca();
}

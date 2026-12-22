import { estado } from '../../lib/estado.js';
import { compromissosDeHoje } from '../../lib/agenda.js';
import { treinos, calcularProntidao, checkinDe } from '../../lib/treinos.js';
import { gerarTreino, TEMPOS } from '../../lib/gerador-treino.js';
import { TIPOS_COM_GPS } from '../../../api/src/compartilhado/treinos.js';
import { abrirModal } from '../../lib/modais.js';
import { hojeIso } from '../../lib/datas.js';
import { comecarTreino } from './pecas.jsx';

/* Ações de Treinos usadas por mais de uma tela. */

/** Compromissos e tarefas com prazo hoje: só a contagem entra na prontidão, nunca o texto. */
export function contarAgendaDeHoje() {
  const hoje = hojeIso();
  let n = 0;
  try { n += compromissosDeHoje().length; } catch { /* agenda ainda não carregada */ }
  n += (estado.cartoes ?? []).filter(c => c.prazo && String(c.prazo).slice(0, 10) === hoje).length;
  return n;
}

/** Prontidão de hoje (null sem check-in ou com a prontidão desligada). */
export function prontidaoDeHoje() {
  const { checkins, preferencias } = treinos.ler();
  if (!preferencias.mostrar_prontidao) return null;
  return calcularProntidao(checkinDe(checkins), { agenda: preferencias.prontidao_agenda ? contarAgendaDeHoje() : null });
}

/** Como a pessoa chega ao treino, pela prontidão: baixa = cansado, alta = disposto. */
export function sensacaoDoDia() {
  const p = prontidaoDeHoje();
  return p?.faixa === 'baixa' ? 'cansado' : p?.faixa === 'alta' ? 'leve' : 'normal';
}

/** Contexto do gerador: perfil, regiões a poupar e as dores do check-in de hoje. */
export function contextoDoGerador(extra = {}) {
  const { preferencias: p, checkins } = treinos.ler();
  return {
    nivel: p.nivel, objetivo: p.objetivo, poupar: p.poupar ?? [],
    dores: checkinDe(checkins)?.dores ?? [], semente: hojeIso(), ...extra,
  };
}

/** Tempo de treino do perfil, no degrau mais próximo das opções do gerador. */
export function minutosDoPerfil() {
  const m = treinos.ler().preferencias.minutos_sessao;
  if (!m) return 45;
  return TEMPOS.reduce((melhor, t) => (Math.abs(t - m) < Math.abs(melhor - m) ? t : melhor), TEMPOS[0]);
}

/**
 * Começa um treino planejado: força com ficha (a ficha), com foco (o
 * gerador monta na hora) ou livre; atividades abrem o registro (ou o GPS).
 */
export function comecarPlanejado(planejado, { data = null, gps = false } = {}) {
  const { fichas, preferencias } = treinos.ler();
  if (planejado.tipo === 'forca') {
    const ficha = planejado.ficha_id && fichas.find(f => f.id === planejado.ficha_id);
    if (ficha) return comecarTreino({ ficha, planejado, data });
    if (planejado.foco) {
      const gerado = gerarTreino(
        { minutos: minutosDoPerfil(), foco: planejado.foco, equipamentos: preferencias.equipamentos, sensacao: sensacaoDoDia() },
        contextoDoGerador({ semente: `${hojeIso()}|${planejado.id}` }),
      );
      return comecarTreino({ itens: gerado.itens, nome: planejado.nome, planejado, data });
    }
    return comecarTreino({ nome: planejado.nome, planejado, data });
  }
  if (gps && TIPOS_COM_GPS.includes(planejado.tipo)) {
    location.hash = `#/treinos/treinar/gps/${planejado.tipo}`;
    return undefined;
  }
  return abrirModal('atividade', {
    tipo: planejado.tipo === 'descanso' ? 'corrida' : planejado.tipo, nome: planejado.nome,
    distancia: planejado.distancia_km, minutos: planejado.duracao_min, data: data ?? (planejado.data <= hojeIso() ? planejado.data : hojeIso()),
  });
}

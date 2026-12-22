import { useEffect, useState } from 'react';
import { useLoja } from '../../hooks/useLoja.js';
import { treinos, carregarTreinos, salvarPreferencias, apagarCheckins, excluirTudoDeTreinos, TIPOS_SERIE } from '../../lib/treinos.js';
import { GRUPOS, EQUIPAMENTOS } from '../../lib/exercicios.js';
import { EQUIPAMENTOS_GERADOR } from '../../lib/gerador-treino.js';
import { MUSCULOS_DO_MAPA, NIVEIS, OBJETIVOS } from '../../../../backend/src/compartilhado/treinos.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { dataLonga, hojeIso } from '../../lib/datas.js';
import { btn, cx, erro as classeErro, seletor } from '../../estilos/classes.js';
import { Chave } from '../../componentes/EscolhaDeAreas.jsx';
import { MapaMuscular } from '../../componentes/MapaMuscular.jsx';
import { Escolhas, baixarArquivo, fmtRelogio } from '../treinos/pecas.jsx';
import { exportarCsv } from '../treinos/Historico.jsx';
import { Bloco } from './pecas.jsx';

/* ------------------------------------------------------------------ *
 *  Aba Treinos (#/ajustes/treinos)
 *
 *  Perfil (usado pelo gerador e pelos programas), treino ao vivo, anéis,
 *  prontidão (e a autorização dos dados de saúde), regiões a poupar e
 *  os dados: exportar ou apagar tudo. Cada mudança grava na hora.
 * ------------------------------------------------------------------ */

const DESCANSOS = [30, 45, 60, 90, 120, 150, 180, 240, 300];
const MINUTOS = [[20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1h30']];

export function AbaTreinos() {
  const dados = useLoja(treinos);
  const [erro, setErro] = useState('');
  useEffect(() => { carregarTreinos(); }, []);

  if (dados.situacao === 'erro') {
    return <div className="flex flex-col items-start gap-3">
      <p className={classeErro} role="alert">{traduzirErro(dados.erro)}</p>
      <button type="button" className={btn('secundario')} onClick={() => carregarTreinos({ forcar: true })}>Tentar de novo</button>
    </div>;
  }
  if (dados.situacao !== 'pronto') return <p className="py-6 text-md text-texto-2">Carregando…</p>;

  const p = dados.preferencias;
  async function mudar(campos, aviso = 'Salvo.') {
    setErro('');
    try {
      await salvarPreferencias(campos);
      toast(aviso);
    } catch (falha) {
      setErro(traduzirErro(falha));
    }
  }
  const linha = (rotulo, dica, controle) => (
    <div className="flex items-center justify-between gap-4 border-t border-borda pt-3 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{rotulo}</p>
        {dica && <p className="text-xs text-texto-2">{dica}</p>}
      </div>
      {controle}
    </div>
  );

  async function apagarSaude() {
    const ok = await confirmar({
      titulo: 'Apagar os check-ins?',
      mensagem: `Apaga ${dados.checkins.length} ${dados.checkins.length === 1 ? 'check-in' : 'check-ins'} (sono, energia, estresse e dores) e tira a autorização. Para fazer outro, o Kelmor pergunta de novo.`,
      botao: 'Apagar check-ins',
    });
    if (!ok) return;
    try {
      await apagarCheckins();
      toast('Check-ins apagados e autorização retirada.');
    } catch (falha) {
      setErro(traduzirErro(falha));
    }
  }

  function exportarJson() {
    const { fichas, sessoes, exercicios, planejados, programas, checkins, preferencias } = treinos.ler();
    const conteudo = JSON.stringify({ exportado_em: new Date().toISOString(), preferencias, fichas, exercicios, sessoes, programas, planejados, checkins }, null, 2);
    baixarArquivo(`kelmor-treinos-${hojeIso()}.json`, conteudo, 'application/json');
  }

  async function excluirTudo() {
    const ok = await confirmar({
      titulo: 'Excluir tudo de Treinos?',
      mensagem: `Some de vez: ${dados.sessoes.length} treinos, ${dados.fichas.length} fichas, ${dados.exercicios.length} exercícios seus, o plano, os check-ins e estes ajustes. Não dá para desfazer. Se quiser guardar, exporte antes.`,
      botao: 'Excluir tudo',
    });
    if (!ok) return;
    try {
      await excluirTudoDeTreinos();
      toast('Tudo de Treinos foi excluído.');
    } catch (falha) {
      setErro(traduzirErro(falha));
    }
  }

  return <>
    <p className={classeErro} role="alert">{erro}</p>

    <Bloco titulo="Seu perfil" descricao="O gerador e os programas usam isto para escolher exercícios, séries e descanso.">
      <Campo titulo="Objetivo"><Escolhas tamanho="sm" opcoes={Object.entries(OBJETIVOS)} valor={p.objetivo} aoMudar={v => mudar({ objetivo: v === p.objetivo ? null : v })} rotulo="Objetivo" /></Campo>
      <Campo titulo="Nível"><Escolhas tamanho="sm" opcoes={Object.entries(NIVEIS)} valor={p.nivel} aoMudar={v => mudar({ nivel: v === p.nivel ? null : v })} rotulo="Nível" /></Campo>
      <Campo titulo="Dias por semana"><Escolhas tamanho="sm" opcoes={[2, 3, 4, 5, 6].map(n => [n, String(n)])} valor={p.dias_semana} aoMudar={v => mudar({ dias_semana: v === p.dias_semana ? null : v })} rotulo="Dias por semana" /></Campo>
      <Campo titulo="Tempo por treino"><Escolhas tamanho="sm" opcoes={MINUTOS} valor={p.minutos_sessao} aoMudar={v => mudar({ minutos_sessao: v === p.minutos_sessao ? null : v })} rotulo="Tempo por treino" /></Campo>
      <Campo titulo="Equipamento que você tem" dica="Nada marcado: o gerador pergunta na hora.">
        <Escolhas multiplo tamanho="sm" opcoes={EQUIPAMENTOS_GERADOR.map(e => [e, EQUIPAMENTOS[e]])} valor={p.equipamentos ?? []} aoMudar={v => mudar({ equipamentos: v })} rotulo="Equipamentos" />
      </Campo>
    </Bloco>

    <Bloco titulo="Treino ao vivo">
      {linha('Descanso padrão', 'Quando o exercício não tem um descanso próprio na ficha.',
        <select className={seletor('sm')} value={p.descanso_s} onChange={e => mudar({ descanso_s: Number(e.target.value) })} aria-label="Descanso padrão">
          {DESCANSOS.map(s => <option key={s} value={s}>{fmtRelogio(s)}</option>)}
        </select>)}
      {linha('Começar o descanso sozinho', 'Ao marcar uma série como feita.', <Chave ligada={p.descanso_auto !== false} rotulo="Começar o descanso sozinho" aoMudar={v => mudar({ descanso_auto: v })} />)}
      {linha('Som no fim do descanso', null, <Chave ligada={p.som !== false} rotulo="Som no fim do descanso" aoMudar={v => mudar({ som: v })} />)}
      {linha('Vibrar no fim do descanso', 'No celular.', <Chave ligada={p.vibrar !== false} rotulo="Vibrar no fim do descanso" aoMudar={v => mudar({ vibrar: v })} />)}
      {linha('Manter a tela ligada', 'Durante o treino, se o aparelho deixar.', <Chave ligada={p.tela_ligada !== false} rotulo="Manter a tela ligada" aoMudar={v => mudar({ tela_ligada: v })} />)}
      {linha('Tipo de série que já vem marcado', null,
        <select className={seletor('sm')} value={p.serie_padrao ?? 'normal'} onChange={e => mudar({ serie_padrao: e.target.value })} aria-label="Tipo de série padrão">
          {Object.entries(TIPOS_SERIE).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>)}
    </Bloco>

    <Bloco titulo="Anéis" acao={<button type="button" className={btn('secundario', { tamanho: 'sm' })} onClick={() => abrirModal('metas-treino')}>Mudar metas</button>}
           descricao={`Metas do dia: ${p.meta_min} min de movimento, ${p.meta_series} séries de força e ${String(p.meta_km).replace('.', ',')} km.`}>
      {linha('Mostrar os anéis', 'Em Hoje e em Progresso.', <Chave ligada={p.aneis !== false} rotulo="Mostrar os anéis" aoMudar={v => mudar({ aneis: v })} />)}
    </Bloco>

    <Bloco titulo="Prontidão" descricao="O check-in do dia (sono, energia, estresse e dores) vira uma nota de 0 a 100 e ajusta a sugestão de treino.">
      {linha('Mostrar a prontidão', 'O cartão de check-in em Hoje.', <Chave ligada={p.mostrar_prontidao !== false} rotulo="Mostrar a prontidão" aoMudar={v => mudar({ mostrar_prontidao: v })} />)}
      {linha('Contar a agenda do dia', 'Dia cheio de compromissos e tarefas pesa um pouco (só a quantidade, nada do conteúdo).', <Chave ligada={p.prontidao_agenda !== false} rotulo="Contar a agenda do dia" aoMudar={v => mudar({ prontidao_agenda: v })} />)}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-superficie-2 px-4 py-3">
        <p className="text-sm text-texto-2">
          {p.saude_autorizada_em
            ? <>Você autorizou guardar dados de saúde em <b className="text-texto">{dataLonga(p.saude_autorizada_em.slice(0, 10))}</b>. {dados.checkins.length} {dados.checkins.length === 1 ? 'check-in guardado' : 'check-ins guardados'}.</>
            : 'Nenhuma autorização de dados de saúde. O primeiro check-in pede.'}
        </p>
        {(p.saude_autorizada_em || dados.checkins.length > 0) && (
          <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'text-vermelho-600')} onClick={apagarSaude}>Apagar check-ins</button>
        )}
      </div>
    </Bloco>

    <Bloco titulo="Regiões a poupar" descricao="O gerador deixa de fora os exercícios que trabalham estas regiões (como principal ou auxiliar). Toque no corpo ou nos nomes.">
      <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <MapaMuscular marcados={p.poupar ?? []} tomMarcado="vermelho" className="mx-auto w-40 sm:w-full"
                      aoTocar={m => mudar({ poupar: (p.poupar ?? []).includes(m) ? p.poupar.filter(x => x !== m) : [...(p.poupar ?? []), m] })} />
        <Escolhas multiplo tamanho="sm" tom="vermelho" opcoes={MUSCULOS_DO_MAPA.map(m => [m, GRUPOS[m]])} valor={p.poupar ?? []} aoMudar={v => mudar({ poupar: v })} rotulo="Regiões a poupar" />
      </div>
    </Bloco>

    <Bloco titulo="Seus dados" descricao="Tudo de Treinos fica só na sua conta. Exporte quando quiser.">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn('secundario')} onClick={exportarJson}>Exportar tudo (JSON)</button>
        <button type="button" className={btn('secundario')} disabled={!dados.sessoes.length} onClick={() => exportarCsv(dados.sessoes)}>Exportar treinos (CSV)</button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-vermelho-600/25 bg-vermelho-100/40 px-4 py-3">
        <p className="text-sm text-texto-2">Excluir treinos, fichas, exercícios seus, plano, check-ins e estes ajustes. Não dá para desfazer.</p>
        <button type="button" className={cx(btn('secundario', { tamanho: 'sm' }), 'text-vermelho-600')} onClick={excluirTudo}>Excluir tudo de Treinos</button>
      </div>
    </Bloco>
  </>;
}

function Campo({ titulo, dica, children }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{titulo}{dica && <span className="font-normal text-texto-2"> · {dica}</span>}</p>
      {children}
    </div>
  );
}

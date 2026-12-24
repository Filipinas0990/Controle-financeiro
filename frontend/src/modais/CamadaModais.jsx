import { useEffect } from 'react';
import { useLoja } from '../hooks/useLoja.js';
import { pilhaModais, fecharModal } from '../lib/modais.js';
import { ModalTransacao } from './ModalTransacao.jsx';
import { ModalAbatimento } from './ModalAbatimento.jsx';
import { ModalAtividades } from './ModalAtividades.jsx';
import { ModalMeta } from './ModalMeta.jsx';
import { ModalLimite } from './ModalLimite.jsx';
import { ModalLancamentos } from './ModalLancamentos.jsx';
import { ModalConfirmar } from './ModalConfirmar.jsx';
import { ModalAjuda } from './ModalAjuda.jsx';
import { ModalCompromisso } from './ModalCompromisso.jsx';
import { ModalDiaAgenda } from './ModalDiaAgenda.jsx';
import { ModalAgendaAjuda } from './ModalAgendaAjuda.jsx';
import { ModalImportar } from './ModalImportar.jsx';
import { ModalCategorias } from './ModalCategorias.jsx';
import { ModalCategoria } from './ModalCategoria.jsx';
import { ModalApagarCategoria } from './ModalApagarCategoria.jsx';
import { ModalTelegram } from './ModalTelegram.jsx';
import { ModalNovaTarefa } from './ModalNovaTarefa.jsx';
import { ModalListaTarefas, ModalProjeto, ModalIniciativa, ModalSalvarVisao } from './ModaisTarefas.jsx';
import {
  ModalNovaMeta, ModalAtualizarMeta, ModalFonteMeta, ModalAjustarMeta, ModalComoCalculado, ModalAreasRoda, ModalAtalhosMetas,
} from './ModaisMetas.jsx';
import { ModalFicha } from './ModalFicha.jsx';
import { ModalEscolherExercicio } from './ModalEscolherExercicio.jsx';
import { ModalAtividade } from './ModalAtividade.jsx';
import { ModalExercicio } from './ModalExercicio.jsx';
import { ModalMetasTreino } from './ModalMetasTreino.jsx';
import { ModalCheckin } from './ModalCheckin.jsx';
import { ModalPlanejar } from './ModalPlanejar.jsx';
import { ModalPlanejado } from './ModalPlanejado.jsx';
import { ModalPrograma } from './ModalPrograma.jsx';
import { ModalTerminarTreino } from './ModalTerminarTreino.jsx';
import { ModalEditarSessao } from './ModalEditarSessao.jsx';
import { ModalEscolherFicha } from './ModalEscolherFicha.jsx';
import { ModalMateria } from './ModalMateria.jsx';
import { ModalSessaoEstudo } from './ModalSessaoEstudo.jsx';
import { ModalBaralho } from './ModalBaralho.jsx';
import { ModalCartao } from './ModalCartao.jsx';
import { ModalImportarCartoes } from './ModalImportarCartoes.jsx';
import { ModalMetasEstudo } from './ModalMetasEstudo.jsx';
import { ModalBusca } from './ModalBusca.jsx';
import { ModalFormulario } from './ModalFormulario.jsx';
import { ModalToken } from './ModalToken.jsx';
import { ModalAreas } from './ModalAreas.jsx';

/* ------------------------------------------------------------------ *
 *  Desenha as janelas abertas com abrirModal(tipo, props).
 *  Para criar uma nova: um componente aqui na pasta e uma entrada em TIPOS.
 * ------------------------------------------------------------------ */

const TIPOS = {
  transacao:   ModalTransacao,
  abatimento:  ModalAbatimento,
  atividades:  ModalAtividades,
  meta:        ModalMeta,
  limite:      ModalLimite,
  lancamentos: ModalLancamentos,
  confirmar:   ModalConfirmar,
  ajuda:       ModalAjuda,
  compromisso:    ModalCompromisso,
  'dia-agenda':   ModalDiaAgenda,
  'agenda-ajuda': ModalAgendaAjuda,
  importar:       ModalImportar,
  categorias:         ModalCategorias,
  categoria:          ModalCategoria,
  'apagar-categoria': ModalApagarCategoria,
  telegram:           ModalTelegram,
  'nova-tarefa':      ModalNovaTarefa,
  'lista-tarefas':    ModalListaTarefas,
  projeto:            ModalProjeto,
  iniciativa:         ModalIniciativa,
  'salvar-visao':     ModalSalvarVisao,
  'nova-meta':        ModalNovaMeta,
  'atualizar-meta':   ModalAtualizarMeta,
  'fonte-meta':       ModalFonteMeta,
  'ajustar-meta':     ModalAjustarMeta,
  'como-calculado':   ModalComoCalculado,
  'areas-roda':       ModalAreasRoda,
  'atalhos-metas':    ModalAtalhosMetas,
  ficha:                ModalFicha,
  'escolher-exercicio': ModalEscolherExercicio,
  atividade:            ModalAtividade,
  exercicio:            ModalExercicio,
  'metas-treino':       ModalMetasTreino,
  'checkin-treino':     ModalCheckin,
  'planejar-treino':    ModalPlanejar,
  planejado:            ModalPlanejado,
  programa:             ModalPrograma,
  'terminar-treino':    ModalTerminarTreino,
  'editar-sessao':      ModalEditarSessao,
  'escolher-ficha':     ModalEscolherFicha,
  materia:              ModalMateria,
  'sessao-estudo':      ModalSessaoEstudo,
  baralho:              ModalBaralho,
  cartao:               ModalCartao,
  'importar-cartoes':   ModalImportarCartoes,
  'metas-estudo':       ModalMetasEstudo,
  areas:                ModalAreas,
  busca:                ModalBusca,
  formulario:           ModalFormulario,
  'token-pdv':          ModalToken,
};

export function CamadaModais() {
  const pilha = useLoja(pilhaModais);
  const aberta = pilha.length > 0;

  // Página de fundo não rola enquanto há janela aberta.
  useEffect(() => {
    document.body.classList.toggle('overflow-hidden', aberta);
  }, [aberta]);

  // Esc fecha a janela de cima.
  useEffect(() => {
    if (!aberta) return undefined;
    const aoTeclar = (e) => { if (e.key === 'Escape') { e.preventDefault(); fecharModal(); } };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aberta]);

  return pilha.map(({ id, tipo, props }) => {
    const Janela = TIPOS[tipo];
    return <Janela key={id} id={id} {...props} />;
  });
}

import { Icone } from '../componentes/Icone.jsx';
import { Modal } from './Modal.jsx';

const TOPICOS = [
  ['calendario', 'Compromissos', 'O que você marca aqui: dentista, reunião, renovar um documento. Podem ter hora e local, repetir toda semana, todo mês ou todo ano, e lembrar antes.'],
  ['fatura', 'Contas e faturas', 'As despesas pendentes das suas transações aparecem sozinhas no dia em que vencem. Ao marcar como paga, ela vai para Concluídos.'],
  ['seta-entrada', 'Receitas previstas', 'As receitas pendentes (salário, cliente que vai pagar) aparecem no dia em que devem entrar.'],
  ['check', 'Concluídos', 'Compromissos que você marcou como feitos e lançamentos já pagos ou recebidos. Nos filtros acima do calendário dá para esconder qualquer grupo.'],
  ['brilho', 'Adicionar rápido', <>Escreva do jeito que fala: <b>"Dentista sexta 14h"</b>, <b>"Reunião amanhã às 9"</b> ou <b>"Pagar boleto dia 20"</b>. Sem data, fica para hoje; sem hora, vale o dia todo.</>],
  ['sino', 'Lembretes', 'Com o app aberto, avisamos 15 minutos, 1 hora ou 1 dia antes. Se você deixar, o navegador também mostra uma notificação.'],
];

export function ModalAgendaAjuda({ id }) {
  return (
    <Modal id={id} titulo="Como funciona a agenda" tamanho="larga" corpo="ajuda">
      {TOPICOS.map(([icone, titulo, texto]) => (
        <section key={titulo}>
          <h4 className="mb-1.5 flex items-center gap-2 text-md font-bold [&_svg]:text-marca-700">
            <span><Icone nome={icone} /></span>{titulo}
          </h4>
          <p className="text-sm leading-[1.55] text-texto-2">{texto}</p>
        </section>
      ))}
    </Modal>
  );
}

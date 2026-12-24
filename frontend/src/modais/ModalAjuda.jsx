import { Icone } from '../componentes/Icone.jsx';
import { Modal } from './Modal.jsx';
import { areaDisponivel } from '../lib/areas.js';

const TOPICOS = [
  ['relogio', 'Pago e pendente', <>Só o que já foi pago ou recebido entra no saldo. Use <b>pendente</b> para contas a pagar e valores a receber: eles aparecem em "A pagar" e no saldo previsto, e o sino avisa quando estão perto de vencer.</>],
  ['predio', 'Pessoal e empresa', 'Cada conta é pessoal ou de empresa e já abre no seu espaço, com lançamentos, categorias e relatórios próprios. Para cuidar dos dois, use uma conta de cada tipo.'],
  ['brilho', 'Assistente IA', 'Escreva como você falaria ("gastei 45 no mercado"), mande a foto de uma nota ou comprovante, ou o PDF de um extrato: o assistente prepara os lançamentos num cartão. Nada é gravado antes de você tocar em "Lançar". Para corrigir, é só dizer no chat ou editar o cartão.'],
  ['tarefas', 'Tarefas', 'Tudo o que você precisa fazer, em listas com código (PES-1). Veja em lista, quadro, linha do tempo ou calendário, filtre e salve visões. Agrupe em projetos com marcos e planeje no Roteiro. Aperte C para criar e ? para ver os atalhos.'],
  ['alvo', 'Metas', 'O que você quer alcançar, com número e prazo: em formato livre, SMART ou OKR. O progresso pode vir sozinho das tarefas, treinos, estudos ou lançamentos. A roda da vida mostra onde pôr energia, os horizontes organizam por ano, trimestre e mês, e a revisão da semana e do mês leva cinco minutos. Suas metas financeiras antigas estão lá, em reais.'],
  ['telegram', 'Telegram', 'Lance pelo celular sem abrir o app: em Assistente IA → Telegram, conecte sua conta ao robô. Depois é só mandar foto, PDF da fatura, áudio ou texto para ele e confirmar com um toque. Quem tem conta pessoal e de empresa conecta as duas no mesmo Telegram.'],
  ['relatorios', 'Categorias', 'A categoria é sugerida pela descrição ("Supermercado" vira Alimentação) e alimenta o gráfico "Para onde vai seu dinheiro?". Em Transações → Categorias você cria as suas, renomeia, troca cor e ícone, esconde as prontas que não usa e apaga as que criou (escolhendo para onde vão os lançamentos).'],
  ['repetir', 'Repetir nos próximos meses', 'Lança a mesma transação, no mesmo dia, nos meses seguintes: bom para aluguel, salário e assinaturas. As cópias futuras entram como pendentes.'],
  ['limites', 'Limite de gastos', 'Em Ajustes → Finanças, defina quanto quer gastar em cada categoria. O limite vale do mês escolhido em diante (ou só naquele mês). Em Relatórios → Limites (na conta pessoal), a barra enche conforme as despesas entram. A marca "hoje" mostra onde o gasto estaria num ritmo constante; avisamos quando uma categoria chega a 80% do limite.'],
  ['abater', 'Abatimento', 'Registra um pagamento parcial de uma despesa. O valor que conta passa a ser o restante.'],
  ['brilho', 'Regra 50-30-20', 'Uma referência simples: até 50% da renda em gastos e pelo menos 20% guardado. Sem uma renda definida, usamos as receitas do mês.'],
];

export function ModalAjuda({ id }) {
  return (
    <Modal id={id} titulo="Ajuda e orientações" tamanho="larga" corpo="ajuda">
      {TOPICOS.filter(([, titulo]) => titulo !== 'Metas' || areaDisponivel('metas')).map(([icone, titulo, texto]) => (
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

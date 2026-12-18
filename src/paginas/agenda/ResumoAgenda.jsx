import { compromissosDeHoje, diaDaSemana } from '../../lib/agenda.js';
import { pendentes, valorEfetivo } from '../../lib/calculos.js';
import { fmt, plural } from '../../lib/formato.js';
import { hojeIso, nomeMes } from '../../lib/datas.js';

/* Três cartões: o dia de hoje, o que falta pagar e o que falta receber no mês aberto. */

function Cartao({ rotulo, valor, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl bg-superficie-2 px-5 py-4.5">
      <span className="text-xs font-semibold text-texto-2">{rotulo}</span>
      <strong className="truncate text-xl font-extrabold tracking-tight text-texto tabular-nums">{valor}</strong>
      <span className="truncate text-xs text-texto-3">{children}</span>
    </div>
  );
}

function agoraHM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function ResumoAgenda({ c, itensDoMes }) {
  const hoje = hojeIso();
  const deHoje = compromissosDeHoje();
  const contasHoje = pendentes().filter(t => t.tipo === 'saida' && t.dataEf === hoje).length;
  const proximo = deHoje.find(i => i.hora && i.hora >= agoraHM()) || deHoje.find(i => !i.hora);

  let subHoje = 'Nenhum compromisso pendente hoje';
  if (proximo) subHoje = proximo.hora ? `Próximo: ${proximo.hora} · ${proximo.titulo}` : `Hoje: ${proximo.titulo}`;
  else if (deHoje.length) subHoje = `${plural(deHoje.length, 'compromisso', 'compromissos')} de hoje ainda sem concluir`;

  const mes = nomeMes(c).toLowerCase();
  const contas = itensDoMes.filter(i => i.grupo === 'contas');
  const receitas = itensDoMes.filter(i => i.grupo === 'receitas');
  const vencidas = contas.filter(i => i.data < hoje).length;
  const soma = lista => lista.reduce((total, i) => total + valorEfetivo(i.transacao), 0);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Cartao
        rotulo={`Hoje · ${diaDaSemana(hoje)}`}
        valor={`${plural(deHoje.length, 'compromisso', 'compromissos')}, ${contasHoje === 1 ? '1 conta vence' : `${contasHoje} contas vencem`}`}
      >
        {subHoje}
      </Cartao>
      <Cartao rotulo={`Ainda a pagar em ${mes}`} valor={fmt(soma(contas))}>
        {contas.length === 1 ? '1 conta ou fatura' : `${contas.length} contas e faturas`}
        {vencidas > 0 && <b className="font-semibold text-vermelho-600"> · {plural(vencidas, 'vencida', 'vencidas')}</b>}
      </Cartao>
      <Cartao rotulo={`A receber em ${mes}`} valor={fmt(soma(receitas))}>
        {receitas.length ? plural(receitas.length, 'receita prevista', 'receitas previstas') : 'Nenhuma receita prevista pendente'}
      </Cartao>
    </div>
  );
}

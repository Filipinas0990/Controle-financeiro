/* ------------------------------------------------------------------ *
 *  Dados de exemplo do modo demonstração
 *
 *  Gerados em memória a cada visita — nada é gravado no banco.
 *  O gerador é determinístico: a demonstração é sempre a mesma.
 * ------------------------------------------------------------------ */

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
               'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const pad = n => String(n).padStart(2, '0');

export function gerarDadosDemo() {
  let semente = 20241;
  const aleatorio = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const entre = (min, max) => +(min + aleatorio() * (max - min)).toFixed(2);

  const hoje       = new Date();
  const hojeIso    = `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}-${pad(hoje.getDate())}`;
  const chaveAtual = hoje.getFullYear() * 12 + hoje.getMonth();

  const banco = { meses: [], transacoes: [], abatimentos: [], logs: [], limites: [], compromissos: [], categorias: [], quadros: [], colunas: [], cartoes: [] };

  // Agenda: uma reunião daqui a dois dias e uma revisão que repete todo dia 1.
  const emDias = n => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const diaUm = `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}-01`;
  banco.compromissos.push(
    {
      id: crypto.randomUUID(), user_id: 'demo', titulo: 'Reunião com o contador', local: 'Escritório',
      data: emDias(2), hora: '14:00', repetir: 'nao', lembrete: 60, concluidas: [], criado_em: hoje.toISOString(),
    },
    {
      id: crypto.randomUUID(), user_id: 'demo', titulo: 'Revisar o orçamento do mês', local: null,
      data: diaUm, hora: '09:00', repetir: 'mes', lembrete: null,
      concluidas: diaUm < hojeIso ? [diaUm] : [], criado_em: hoje.toISOString(),
    },
  );

  function container(contexto, chave) {
    const ano = Math.floor(chave / 12), mes = chave % 12;
    const linha = {
      id: crypto.randomUUID(), user_id: 'demo', contexto, meta_renda: null,
      nome: `${MESES[mes]} ${ano}`,
      criado_em: new Date(ano, mes, 1, 9).toISOString(),
    };
    banco.meses.push(linha);
    return { linha, ano, mes, dias: new Date(ano, mes + 1, 0).getDate() };
  }

  /** Conta fixa: se a data ainda não chegou, entra como pendente. */
  function lancar(c, dia, tipo, categoria, descricao, valor) {
    const d    = Math.min(dia, c.dias);
    const data = `${c.ano}-${pad(c.mes + 1)}-${pad(d)}`;
    banco.transacoes.push({
      id: crypto.randomUUID(), user_id: 'demo', mes_id: c.linha.id,
      descricao, valor, valor_restante: valor, tipo, categoria, data,
      status: data > hojeIso ? 'pendente' : 'pago',
      criado_em: new Date(c.ano, c.mes, d, 12).toISOString(),
    });
  }

  /** Gasto do dia a dia: só existe depois que acontece. */
  function variavel(c, dia, tipo, categoria, descricao, valor) {
    const data = `${c.ano}-${pad(c.mes + 1)}-${pad(Math.min(dia, c.dias))}`;
    if (data <= hojeIso) lancar(c, dia, tipo, categoria, descricao, valor);
  }

  // Seis meses de histórico, o mês atual e dois meses à frente.
  for (let chave = chaveAtual - 5; chave <= chaveAtual + 2; chave++) {
    const futuro = chave > chaveAtual;

    /* ---------- Pessoal ---------- */
    const p = container('pessoal', chave);
    lancar(p, 5,  'entrada', 'salario',  'Salário', 8500);
    lancar(p, 10, 'saida',   'moradia',  'Aluguel', 1450);
    lancar(p, 10, 'saida',   'moradia',  'Condomínio', 380);
    lancar(p, 20, 'saida',   'contas',   'Internet e celular', 219);
    lancar(p, 8,  'saida',   'contas',   'Streaming', 55.9);
    if (!futuro) {
      if (aleatorio() > 0.35) variavel(p, 12, 'entrada', 'freelance', 'Projeto freelance', entre(1400, 2600));
      variavel(p, 15, 'saida', 'moradia',     'Conta de luz', entre(140, 230));
      variavel(p, 3,  'saida', 'alimentacao', 'Supermercado', entre(320, 480));
      variavel(p, 17, 'saida', 'alimentacao', 'Supermercado', entre(260, 420));
      variavel(p, 7,  'saida', 'alimentacao', 'Restaurante', entre(70, 160));
      variavel(p, 22, 'saida', 'alimentacao', 'iFood', entre(45, 95));
      variavel(p, 6,  'saida', 'transporte',  'Combustível', entre(190, 260));
      variavel(p, 9,  'saida', 'transporte',  'Uber', entre(25, 60));
      variavel(p, 11, 'saida', 'compras',     'Compras online', entre(180, 520));
      if (aleatorio() > 0.4) variavel(p, 13, 'saida', 'saude', 'Farmácia', entre(40, 140));
      if (aleatorio() > 0.5) variavel(p, 19, 'saida', 'lazer', 'Cinema', entre(60, 110));
    }

    /* ---------- Empresa ---------- */
    const e = container('empresa', chave);
    lancar(e, 5,  'saida', 'folha',     'Pró-labore', 6500);
    lancar(e, 10, 'saida', 'estrutura', 'Aluguel da sala', 1900);
    lancar(e, 15, 'saida', 'software',  'Software e ferramentas', 389);
    lancar(e, 18, 'saida', 'servicos',  'Contabilidade', 480);
    lancar(e, 28, 'saida', 'taxas',     'Tarifas bancárias', 39.9);
    lancar(e, 8,  'entrada', 'servicos', 'Contrato de manutenção', 4200);
    if (!futuro) {
      let vendas = 0;
      [4, 11, 18, 25].forEach(dia => {
        const v = entre(2600, 6800);
        vendas += v;
        variavel(e, dia, 'entrada', 'vendas', 'Vendas da semana', v);
      });
      // Guia de imposto é conta fixa: no mês atual aparece como pendente.
      lancar(e, 20, 'saida', 'impostos', 'DAS Simples Nacional', +(Math.max(vendas, 14000) * 0.06).toFixed(2));
      variavel(e, 7,  'saida', 'fornecedores', 'Fornecedor de insumos', entre(2200, 3900));
      variavel(e, 21, 'saida', 'fornecedores', 'Reposição de estoque', entre(900, 1800));
      variavel(e, 12, 'saida', 'marketing',    'Anúncios online', entre(600, 1200));
    }
  }

  return banco;
}

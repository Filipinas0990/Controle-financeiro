/* ------------------------------------------------------------------ *
 *  Dados de exemplo do modo demonstração
 *
 *  Gerados em memória a cada visita — nada é gravado no banco.
 *  O gerador é determinístico: a demonstração é sempre a mesma.
 * ------------------------------------------------------------------ */

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
               'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const pad = n => String(n).padStart(2, '0');

/** Lojas, equipe e clientes da empresa de exemplo. */
function cadastrosDemo() {
  const id = () => crypto.randomUUID();
  const lojas = [['Centro', 'São Paulo'], ['Shopping', 'São Paulo'], ['Praia', 'Santos']]
    .map(([nome, cidade]) => ({ id: id(), nome, cidade, ativa: true }));
  const pessoa = (nome, cargo, loja, salario, comissao_pct, comissao_de, meta, bonus, admissao) =>
    ({ id: id(), nome, cargo, loja_id: loja.id, salario, comissao_pct, comissao_de, meta, bonus, admissao, ativo: true });
  const equipe = lojas.flatMap((loja, i) => {
    const [a, b, g] = [['Ana Souza', 'Bruno Lima', 'Carla Dias'], ['Diego Alves', 'Elisa Rocha', 'Fábio Nunes'], ['Gabi Melo', 'Hugo Reis', 'Íris Costa']][i];
    return [
      pessoa(a, 'vendedor', loja, 1800, 2, 'proprias', 18000, 300, '2025-03-10'),
      pessoa(b, 'vendedor', loja, 1800, 2, 'proprias', 18000, 300, '2025-08-01'),
      pessoa(g, 'gerente', loja, 2500, 0.5, 'loja', 36000, 500, '2024-02-01'),
    ];
  });
  const clientes = ['Mercado Bom Dia', 'Padaria Sol', 'Júlia Martins', 'Oficina do Zé', 'Renata Prado', 'Clínica Vida', 'Paulo Teles', 'Bar da Esquina']
    .map((nome, i) => ({ id: id(), nome, documento: null, telefone: null, email: null, cidade: i % 3 ? 'São Paulo' : 'Santos', observacao: null }));
  return {
    empresa: {
      perfil: { ramo: 'Moda e acessórios', regime: 'simples', sobre: null, rateio: 'faturamento', vendas_no_caixa: true },
      lojas, equipe, integracoes: [{ id: id(), nome: 'PDV da loja', loja_id: null, token_final: '3f9a', ultimo_uso: new Date().toISOString() }],
    },
    clientes, vendas: [],
  };
}

export function gerarDadosDemo() {
  let semente = 20241;
  const aleatorio = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const entre = (min, max) => +(min + aleatorio() * (max - min)).toFixed(2);

  const hoje       = new Date();
  const hojeIso    = `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}-${pad(hoje.getDate())}`;
  const chaveAtual = hoje.getFullYear() * 12 + hoje.getMonth();

  const banco = { meses: [], transacoes: [], abatimentos: [], logs: [], limites: [], compromissos: [], categorias: [], ...cadastrosDemo() };
  const { lojas, equipe } = banco.empresa;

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
  function lancar(c, dia, tipo, categoria, descricao, valor, extra) {
    const d    = Math.min(dia, c.dias);
    const data = `${c.ano}-${pad(c.mes + 1)}-${pad(d)}`;
    banco.transacoes.push({
      id: crypto.randomUUID(), user_id: 'demo', mes_id: c.linha.id,
      descricao, valor, valor_restante: valor, tipo, categoria, data,
      status: data > hojeIso ? 'pendente' : 'pago',
      criado_em: new Date(c.ano, c.mes, d, 12).toISOString(), ...extra,
    });
  }

  /** Gasto do dia a dia: só existe depois que acontece. */
  function variavel(c, dia, tipo, categoria, descricao, valor, extra) {
    const data = `${c.ano}-${pad(c.mes + 1)}-${pad(Math.min(dia, c.dias))}`;
    if (data <= hojeIso) lancar(c, dia, tipo, categoria, descricao, valor, extra);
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

    /* ---------- Empresa: despesas de todas as lojas + as de cada uma ---------- */
    const e = container('empresa', chave);
    lancar(e, 5,  'saida', 'folha',    'Pró-labore', 6500);
    lancar(e, 15, 'saida', 'software', 'Sistema de vendas', 389);
    lancar(e, 18, 'saida', 'servicos', 'Contabilidade', 980);
    const passo = chave - (chaveAtual - 5);   // 0 a 7: a loja da Praia vai perdendo venda
    let faturado = 0;
    lojas.forEach((loja, i) => {
      const naLoja = { loja_id: loja.id };
      lancar(e, 10, 'saida', 'estrutura', `Aluguel · ${loja.nome}`, [4200, 6800, 5200][i], naLoja);
      lancar(e, 5,  'saida', 'folha',     `Salários · ${loja.nome}`, [6100, 6100, 5900][i], naLoja);
      if (futuro) return;
      const ritmo = [1, 1.15, Math.max(0.3, 0.62 - passo * 0.05)][i];
      let daLoja = 0;
      const vendedores = equipe.filter(p => p.loja_id === loja.id && p.cargo === 'vendedor');
      [3, 6, 9, 12, 15, 18, 21, 24, 27].forEach((dia, n) => {
        const data = `${e.ano}-${pad(e.mes + 1)}-${pad(dia)}`;
        if (data > hojeIso) return;
        let doDia = 0;
        vendedores.forEach((vendedor, v) => {
          const valor = +(entre(1500, 2700) * ritmo * (v ? 0.85 : 1.1)).toFixed(2);
          doDia += valor;
          const cliente = aleatorio() > 0.4 ? banco.clientes[Math.floor(aleatorio() * banco.clientes.length)] : null;
          banco.vendas.push({
            id: crypto.randomUUID(), codigo: String(1000 + banco.vendas.length), data, valor, loja_id: loja.id, vendedor_id: vendedor.id,
            cliente_id: cliente?.id ?? null, pagamento: ['credito', 'pix', 'debito', 'dinheiro'][(n + v) % 4], situacao: 'concluida',
            descricao: null, integracao: 'PDV da loja', criado_em: `${data}T12:00:00Z`,
          });
        });
        daLoja += doDia;
        lancar(e, dia, 'entrada', 'vendas', `Vendas do dia · ${loja.nome}`, +doDia.toFixed(2), { ...naLoja, origem: 'vendas' });
      });
      faturado += daLoja;
      variavel(e, 7,  'saida', 'fornecedores', `Mercadoria · ${loja.nome}`, +(18000 * ritmo * 0.38).toFixed(2), naLoja);
      variavel(e, 12, 'saida', 'marketing',    `Anúncios · ${loja.nome}`, entre(300, 700), naLoja);
      variavel(e, 28, 'saida', 'taxas',        `Taxas da maquininha · ${loja.nome}`, +(daLoja * 0.02).toFixed(2), naLoja);
    });
    // Guia de imposto é conta fixa: no mês atual aparece como pendente.
    if (!futuro) lancar(e, 20, 'saida', 'impostos', 'DAS Simples Nacional', +(Math.max(faturado, 30000) * 0.06).toFixed(2));
  }

  return banco;
}

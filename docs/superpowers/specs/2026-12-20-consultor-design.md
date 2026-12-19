# Consultor (perguntas sobre o dinheiro): design curto

Data: 2026-12-20 · Situação: aprovado pelo dono

**Intenção.** O assistente, no app e no Telegram, passa a responder perguntas sobre o dinheiro da conta com números de verdade: "quanto gastei com iFood esse mês?", "gastei mais que mês passado? onde?", "quanto ainda tenho para pagar?", "dá para comprar um celular de R$ 2.000?".

**Objetivos.**
- 5 ferramentas de leitura no núcleo (`FERRAMENTAS`, `terminal: false`): `resumo_periodo`, `buscar_lancamentos`, `contas_pendentes`, `limites_do_mes` e `saldo_e_projecao`.
- Toda consulta é filtrada pelo `userId` do contexto, **nunca** por argumento da IA.
- As respostas das ferramentas são resumos compactos, com listas de no máximo 30 itens.
- O prompt deixa de dizer "por enquanto só lanço". Passa a pedir: responder com os números das ferramentas, não inventar, conselhos curtos com base nos dados, valores em R$.
- Telegram: resposta sem cartão até 3.000 caracteres (com cartão continua 1.500).

**Fora.** Gráficos; avisos automáticos (próximo passo); somar a conta pessoal com a da empresa; alterar dados pelo chat.

**O que não pode acontecer.**
- Uma conta ler dados de outra.
- A IA citar número que não veio de ferramenta.
- Resposta de ferramenta enorme, que encarece cada pergunta.

**Restrições.**
- **Os números batem com a tela** (`src/lib/calculos.js`, função `resumir`):
  - valor efetivo = `valor_restante`;
  - saldo do período = entradas pagas − saídas pagas;
  - "a pagar" e "a receber" = pendentes;
  - previsto = (entradas + a receber) − (saídas + a pagar);
  - vencida = pendente com data anterior a hoje.
- **O limite de um mês** é o da linha mais recente de `limites` com `mes ≤` aquele mês; `valor null` = sem limite (o mesmo de `src/lib/limites.js`).
- **Datas** no formato `AAAA-MM-DD`, com intervalo de no máximo 2 anos. "Hoje" usa o fuso de Brasília.
- **Laço:** até 4 voltas por mensagem (o `MAX_VOLTAS` atual). Uso e limite mensal continuam como estão.

**Abordagens.**
- **Ferramentas de leitura executadas pelo servidor: escolhida, é o único caminho que faz sentido.**
- **Mandar um resumo de tudo em cada prompt:** descartada. É caro e fica desatualizado.
- **Deixar a IA escrever SQL:** descartada. Com várias pessoas, uma consulta errada vazaria dados de outra conta.

**Ferramentas (parâmetros → retorno).**
- `resumo_periodo({ de, ate })` → totais (entradas e saídas pagas, saldo, a pagar, a receber, previsto), as saídas por categoria (top 10, com rótulo), as entradas por categoria (top 5) e o mesmo total do período anterior de mesma duração, para comparar.
- `buscar_lancamentos({ de, ate, texto?, categoria?, tipo?, status?, limite? })` → até `limite` itens (padrão 20, máximo 30) com data, descrição, valor, tipo, categoria e status, mais a quantidade e a soma de todos os encontrados. O `texto` busca na descrição sem diferenciar maiúsculas.
- `contas_pendentes({ ate? })` → pendentes até a data (padrão: fim do mês seguinte), com até 30 itens, totais a pagar e a receber e a quantidade de vencidas.
- `limites_do_mes({ mes? })` → por categoria com limite: limite, gasto pago, previsto pendente, % usado e dias que faltam no mês.
- `saldo_e_projecao()` → o mês atual (os mesmos totais do resumo), a média de entradas e saídas pagas dos 3 meses completos anteriores e os pendentes dos próximos 3 meses, por mês.

**Fica para quem constrói.** O SQL exato; os textos do prompt; como os testes simulam o banco.

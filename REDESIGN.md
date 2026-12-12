# Redesign visual: em andamento

Branch `redesign-visual`. O app **ainda roda a interface antiga**: o `index.html`
continua carregando `script.js` e `dashboard.js`. Os módulos novos já estão no
repositório, mas nenhuma página os usa ainda.

## Objetivo

Tema claro, menu lateral e visão geral no estilo da imagem de referência:

- **Menu lateral:** logo "Controle Financeiro.", botão Pessoal | Empresa, menu
  (Visão geral, Transações, Projeções com selo "Novo", Relatórios), card
  "Um futuro mais tranquilo", "Ajuda e orientações" e o perfil no rodapé.
- **Barra do topo:** caminho "Finanças pessoais > Visão geral", "Seu espaço,
  seguro", sino de avisos (contas pendentes) e avatar.
- **Visão geral:** chamada pequena "MAIS CLAREZA. MAIS CONTROLE.", título "Seu
  dinheiro, em perspectiva.", botão "+ Nova transação", abas "Minha vida
  financeira | Minha empresa", seletor de mês (‹ Dezembro de 2026 ›) e uma linha
  de aviso.
- **4 cards:** Saldo disponível (fundo verde-escuro), Receitas do mês, Despesas
  do mês, A pagar.
- **Fluxo de caixa:** linhas acumuladas por dia, com área verde sob as receitas
  e seletor "Este mês | Últimos 6 meses".
- **Para onde vai seu dinheiro?:** rosca por categoria com o total no centro e
  legenda em 2 colunas.
- **Mais abaixo:** "Um olhar para o futuro" (projeção), "Seu equilíbrio
  financeiro" (regra 50-30-20) e últimos lançamentos.

## Decisões já tomadas

- Visual novo **e** campos novos no banco: `categoria`, `data` e `status`
  (pago/pendente) nas transações; `contexto` (pessoal/empresa) nos meses.
- Pessoal e Empresa funcionam de verdade, com dados separados por `meses.contexto`.
- O nome continua "Controle Financeiro".
- Saldo, receitas e despesas contam só o que está **pago**. O pendente aparece em
  "A pagar" e entra no "saldo previsto".
- Linhas antigas ficam com `data` nula, e o app deduz o mês pelo nome do mês ou
  pela data de criação (`dataEfetiva` em `core.js`).
- A navegação passa a ser por mês do calendário: o contêiner em `meses` é criado
  sozinho (`db.garantirMes`) no formato "Dezembro 2026".
- Modo demonstração ("Explorar com dados de exemplo" no login): os dados ficam
  em memória (`demo.js`) e nada é gravado no banco.
- As cores das categorias foram validadas para daltonismo, em ordem fixa (a cor
  acompanha a categoria). Receitas usam `#23815a` e despesas `#ec7a3c`.

## Feito

- `supabase/schema.sql`: colunas novas, com uma migração que só acrescenta
  colunas e pode rodar de novo sem problema. **Ainda falta rodar no SQL Editor
  do Supabase.**
- `core.js`: conexão com o Supabase, estado, datas, categorias, resumos,
  tradução de erros e acesso aos dados (Supabase ou memória, com a mesma
  interface) em `db.*`.
- `demo.js`: gerador de dados de exemplo.
- `ui.js`: ícones, ações por `data-acao` (sem onclick), toasts, modais,
  `confirmar()`, cabeçalho, abas e seletor de mês.
- `graficos.js`: gráfico de linhas com cursor e dica, rosca, legenda e formas
  de barra, todos redesenhados quando a largura muda (`montar`).

## Falta

1. `visao-geral.js`: cards, fluxo, rosca, futuro, equilíbrio e recentes.
2. `transacoes.js`: lista agrupada por dia, filtros (tipo, busca, categoria) e
   modais (nova/editar com repetição mensal, abatimento, atividades, renda de
   referência).
3. `projecoes.js`: ritmo de gastos do mês, próximos 6 meses (o que já foi
   lançado; sem lançamentos, a média de 3 meses) e contas pendentes.
4. `relatorios.js`: adaptar o `dashboard.js` (período, resumo, 50-30-20,
   gráficos e CSV) aos dados novos e ao tema claro; depois apagar o `dashboard.js`.
5. `script.js`: virar o ponto de entrada (login, rotas por `#/view`, menu
   lateral, avisos, menu do usuário, realtime e modo demo).
6. `index.html` (estrutura da página e modais) e `style.css` (tema claro, fonte
   Plus Jakarta Sans).
7. Atualizar o README e testar no navegador, primeiro no modo demonstração.

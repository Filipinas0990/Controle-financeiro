# 💰 Controle Financeiro

Aplicação web para acompanhar receitas, despesas e contas a pagar, com espaços separados para a **vida pessoal** e para a **empresa**. Os dados ficam no Supabase, com login e regras de acesso por usuário.

## 🚀 Funcionalidades

- **Visão geral do mês:** saldo disponível, receitas, despesas e contas a pagar; fluxo de caixa acumulado; gráfico "Para onde vai seu dinheiro?" por categoria; projeção do fim do mês; equilíbrio pela regra 50-30-20; últimos lançamentos.
- **Pessoal e Empresa:** cada espaço tem lançamentos, categorias e relatórios próprios.
- **Transações:** lista agrupada por dia, com filtros por tipo, categoria e busca. Cada lançamento tem data, categoria (sugerida pela descrição) e situação: pago ou pendente.
- **Contas pendentes:** contam no "A pagar" e no saldo previsto, mas não no saldo. O sino avisa o que vence nos próximos dias.
- **Repetir nos próximos meses:** lança aluguel, salário ou assinaturas de uma vez. As cópias futuras entram como pendentes.
- **Abatimentos e histórico** de atividades de cada mês.
- **Projeções:** ritmo de gastos do mês e estimativa dos próximos 6 meses.
- **Relatórios:** 6 meses, 12 meses ou tudo; entradas e saídas, resultado mensal, saldo acumulado, categorias, maiores despesas e exportação em CSV.
- **Modo demonstração:** no login, "Explorar com dados de exemplo" abre o app com dados fictícios. Nada é salvo.
- Atualização em tempo real entre abas e aparelhos.

## 🛠️ Tecnologias

- HTML, CSS e JavaScript (módulos ES, sem etapa de build)
- [Supabase](https://supabase.com): autenticação, Postgres com RLS e Realtime
- Gráficos em SVG feitos à mão (sem biblioteca)

## ▶️ Como rodar

1. **Banco de dados:** no painel do Supabase, abra **SQL Editor → New query**, cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**. O script pode rodar mais de uma vez: num banco que já existe, ele só acrescenta as colunas novas (categoria, data, situação e espaço) e não apaga nada.
2. **Usuários:** o app não tem tela de cadastro. Crie as contas em **Authentication → Users → Add user**.
3. **Servidor local:** abra a pasta com o Live Server do VS Code ou rode `python3 -m http.server` e acesse `http://localhost:8000`. Abrir o `index.html` direto do disco não funciona, porque os módulos ES precisam de um servidor.

A URL do projeto e a chave pública do Supabase ficam no início de `core.js`. A chave pública pode ficar no código, porque o acesso aos dados é protegido pelas regras de RLS do banco.

## 🗂️ Estrutura

| Arquivo | O que faz |
|---|---|
| `index.html` | Login, menu lateral, topo e janelas (modais) |
| `style.css` | Tema claro e layout responsivo |
| `script.js` | Ponto de entrada: sessão, rotas (`#/visao-geral`, `#/transacoes`…), sino e menu do usuário |
| `core.js` | Estado, datas, categorias, cálculos e acesso aos dados (Supabase ou memória) |
| `ui.js` | Ícones, ações por `data-acao`, modais, avisos e peças comuns das páginas |
| `graficos.js` | Linhas, rosca, barras, legenda e dicas ao passar o mouse |
| `visao-geral.js`, `transacoes.js`, `projecoes.js`, `relatorios.js` | Uma página cada |
| `demo.js` | Dados de exemplo do modo demonstração |
| `supabase/schema.sql` | Tabelas, migração, índices e regras de acesso |

## 📚 Aprendizados

- Manipulação de estado sem framework
- Migração do Firebase para o Supabase (modelo relacional + RLS)
- Gráficos acessíveis em SVG
- Organização do código em módulos

## 📌 Melhorias futuras

- 🎯 Orçamento por categoria
- 📥 Importar extrato bancário (OFX/CSV)
- 🌙 Tema escuro

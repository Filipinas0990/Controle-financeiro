# Consultor: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** o assistente responde perguntas sobre o dinheiro da conta usando 5 ferramentas de leitura.
**Architecture:** `api/src/assistente/consultas.js` (funções puras de consulta, filtradas por `userId`) + registro das ferramentas em `FERRAMENTAS` do núcleo (`terminal: false`, laço já existente).
**Tech Stack:** Fastify/PostgreSQL, `node --test`.
**Spec:** [docs/superpowers/specs/2026-12-20-consultor-design.md](../specs/2026-12-20-consultor-design.md)

## Global Constraints
- Toda query com `user_id = $1` vindo de `ctx.userId`. Datas validadas (`AAAA-MM-DD`, intervalo ≤ 2 anos); `limite` ≤ 30; `texto` ≤ 60 chars com `%`/`_` escapados.
- Números como `resumir` da tela (valor = `valor_restante`; saldo = entradas pagas − saídas pagas; previsto inclui pendentes).
- Testes: `cd api && node --test "test/*.test.js"`. Commits na branch `consultor`.

## Review Focus
1. Argumento da IA tentando outro usuário (ex.: `user_id` nos argumentos) → ignorado; queries só com `ctx.userId`. Teste no Task 1.
2. Datas inválidas ou intervalo gigante → erro curto devolvido à IA, sem quebrar a resposta. Teste no Task 1.
3. Pergunta que precisa de duas ferramentas → o laço executa as duas e a resposta final sai. Teste no Task 2.
4. Busca por texto com `%` → tratada como texto, não como curinga. Teste no Task 1.
5. Resposta longa no Telegram sem cartão → até 3000 caracteres. Teste no Task 2.

### Task 1: consultas.js
**Files:** Create `api/src/assistente/consultas.js`; Test `api/test/consultas.test.js`.
**Produces:** `resumoPeriodo(pool, userId, args, rotulos)`, `buscarLancamentos(...)`, `contasPendentes(...)`, `limitesDoMes(...)`, `saldoEProjecao(...)` → objetos compactos; argumento inválido → `{ erro: '...' }`. `rotulos(id, tipo)` dá o nome da categoria.
- [ ] Testes (pool falso por SQL): totais de `resumoPeriodo` a partir de linhas agrupadas (saldo, previsto, top categorias com rótulo, período anterior); toda query recebe `'u'` como `$1` mesmo com `{ user_id: 'outro' }` nos args; data inválida e intervalo de 3 anos → `{ erro }`; `texto: '50%'` vira `%50\%%` no parâmetro; `limitesDoMes` calcula % usado.
- [ ] Ver falhar → implementar → ver passar → commit "Consultor: consultas de leitura da conta".

### Task 2: ferramentas no núcleo, prompt e Telegram
**Files:** Modify `api/src/assistente/nucleo.js` (FERRAMENTAS + instrucoes), `api/src/telegram/robo.js` (limite 3000 sem cartão); Test `api/test/assistente.test.js`, `api/test/robo.test.js`.
- [ ] Testes: Grok falso responde 1º com `tool_calls` de `resumo_periodo` e `contas_pendentes`, 2º com texto → 2 chamadas ao Grok, o 2º pedido traz as duas mensagens `role: 'tool'`, a resposta final é o texto, e as linhas `ferramenta` são gravadas; o prompt não contém "só ajuda a lançar"; robô: resposta sem proposta de 3500 chars chega com ≤ 3001 chars de texto da IA.
- [ ] Ver falhar → implementar → ver passar → commit "Consultor: ferramentas de leitura no assistente".

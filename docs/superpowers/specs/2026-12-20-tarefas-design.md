# Tarefas (quadros estilo Trello): design

Data: 2026-12-20 · Situação: aguardando aprovação

## Intenção

Um lugar no app para organizar tarefas gerais, de trabalho e do dia a dia, sem ligação com o dinheiro. São quadros no estilo Trello: colunas com cartões que a pessoa cria, edita, apaga e arrasta entre colunas. Cada conta tem os seus quadros.

## Objetivos

1. Item **"Tarefas"** no menu lateral (desktop e gaveta), página `#/tarefas`.
2. **Vários quadros** por conta. No topo da página fica a lista de quadros (abas no desktop, seletor no celular) e o botão "+ Novo quadro". Dá para criar, renomear e apagar quadros. Apagar pede confirmação e leva junto colunas e cartões. Um quadro novo começa com as colunas "A fazer", "Fazendo" e "Feito". O último quadro aberto é lembrado (`localStorage`). A primeira visita cria o quadro "Minhas tarefas".
3. **Colunas:** criar ("+ Nova coluna"), renomear (clicando no nome), apagar (pede confirmação se tiver cartões) e **reordenar arrastando** na horizontal.
4. **Cartões:**
   - Criar pelo "+ Adicionar cartão" no pé da coluna: digita o título e aperta Enter, e o campo continua aberto para o próximo.
   - Abrir um cartão mostra uma janela com título, descrição, prazo (data opcional) e etiqueta de cor (8 cores ou nenhuma). Ali também se apaga.
   - No quadro, o cartão mostra o título, a faixa de cor da etiqueta, o prazo ("15/01", em vermelho se vencido e não estiver na última coluna) e um ícone quando há descrição.
5. **Arrastar cartões** dentro da coluna e entre colunas, com mouse, dedo e teclado.
   - **Celular:** segurar cerca de 250 ms para começar a arrastar, para não atrapalhar a rolagem. As colunas rolam na horizontal, com encaixe, e há rolagem automática ao chegar na borda.
   - **Ao soltar:** a tela muda na hora e o servidor grava em seguida. Se a gravação falhar, a tela volta ao estado do servidor e avisa.
6. **Tempo real:** mudanças aparecem nas outras abas e aparelhos da mesma conta, como nas transações.
7. **Modo demonstração:** funciona em memória, como o resto do app.

## Fora desta versão

- Compartilhar quadros com outras pessoas.
- Comentários, checklists, anexos e membros no cartão.
- Arquivar.
- Busca.
- Histórico de atividades.
- Lembretes.
- Integração com a Agenda ou com o assistente: criar tarefa pelo Telegram fica para depois.
- Mover cartão entre quadros. Pode entrar depois, pela janela do cartão.

## O que não pode acontecer

- Uma conta ver ou mexer no quadro de outra. Isso é garantido no banco com chave estrangeira composta `(id, user_id)`, como nas outras tabelas.
- Um cartão "sumir" depois de um arrasto que falhou. A tela tem de voltar ao estado do servidor.
- O arrastar travar a rolagem da página no celular.

## Restrições

- **Stack atual.** Dependência nova no front, com versões exatas: `@dnd-kit/core`, `@dnd-kit/sortable` e `@dnd-kit/utilities`, as últimas estáveis compatíveis com React 19. Nenhuma outra dependência nova.
- **Migração** `api/migracoes/009_tarefas.sql`. As três tabelas ganham o gatilho `avisar_mudanca`, como as transações. Cada mudança faz as outras abas recarregarem os dados, o que é aceito.
- **Ordem:** coluna `ordem double precision`.
  - Item novo vai para o fim: maior ordem + 1.
  - Ao mover, a ordem nova fica no meio das vizinhas, `(a + b) / 2`, ou vizinha ± 1 nas pontas.
  - Se as duas vizinhas do ponto de soltura estiverem a menos de `1e-6` (ou empatadas), o destino é renumerado (1, 2, 3…) antes, no servidor (um comando só) e na tela. Item novo sem ordem vai para o fim, calculado no servidor com o pai travado.
- **Cores das etiquetas:** as 8 da paleta (`P`, de `api/src/compartilhado/categorias-prontas.js`).
- **Limites por conta:** 30 quadros, 20 colunas por quadro, 500 cartões por coluna. Título do quadro e da coluna com até 60 caracteres, do cartão até 200, descrição até 2.000.
- **Front:** lógica em `src/lib/tarefas.js`, página em `src/paginas/tarefas/` (um componente por arquivo), registro em `App.jsx` e `moldura/Lateral.jsx`, janelas em `src/modais/`.

## Abordagens consideradas

| | Como funciona | A favor | Contra |
|---|---|---|---|
| **A. @dnd-kit** (escolhida) | Biblioteca de arrastar para React. | Toque, rolagem automática e teclado bem resolvidos; menos defeitos. | Dependência nova (~15 KB). |
| B. Feito à mão (Pointer Events) | Eventos de toque e mouse do navegador. | Nenhuma dependência. | A parte mais traiçoeira: segurar para arrastar sem atrapalhar a rolagem, rolagem automática, espaço reservado e teclado. |
| C. Arrastar nativo do navegador | HTML5 Drag and Drop. | Simples. | Não funciona com o dedo. Descartada. |

**Escolha do dono: A.**

## Como funciona

### Banco: `009_tarefas.sql`

```sql
create table quadros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references usuarios(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 60),
  ordem double precision not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, user_id)
);
create table colunas (
  id uuid primary key default gen_random_uuid(),
  quadro_id uuid not null,
  user_id uuid not null references usuarios(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 60),
  ordem double precision not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, user_id),
  foreign key (quadro_id, user_id) references quadros(id, user_id) on delete cascade
);
create table cartoes (
  id uuid primary key default gen_random_uuid(),
  coluna_id uuid not null,
  user_id uuid not null references usuarios(id) on delete cascade,
  titulo text not null check (length(trim(titulo)) between 1 and 200),
  descricao text check (descricao is null or length(descricao) <= 2000),
  prazo date,
  etiqueta text check (etiqueta is null or etiqueta ~ '^#[0-9a-f]{6}$'),
  ordem double precision not null default 0,
  criado_em timestamptz not null default now(),
  foreign key (coluna_id, user_id) references colunas(id, user_id) on delete cascade
);
create index idx_quadros_user on quadros (user_id, ordem);
create index idx_colunas_quadro on colunas (quadro_id, ordem);
create index idx_cartoes_coluna on cartoes (coluna_id, ordem);
-- + gatilhos avisar_mudanca nas três
```

Mover um cartão para a coluna de outra conta falha na chave estrangeira.

### API: `api/src/rotas/tarefas.js` (autenticada; tudo filtrado por `user_id`)

| Rota | O que faz |
|---|---|
| `GET /quadros`, `GET /colunas`, `GET /cartoes` | Todas as linhas da conta (sem `user_id`). |
| `POST /quadros` `{ nome }` | Cria o quadro com as 3 colunas padrão numa transação. Devolve `{ quadro, colunas }`. Recusa acima de 30 quadros (400, `limite_quadros`). |
| `PATCH /quadros/:id` `{ nome?, ordem? }` · `DELETE /quadros/:id` | Renomeia ou reordena · apaga, com tudo dentro por cascata. |
| `POST /colunas` `{ quadro_id, nome, ordem }` · `PATCH /colunas/:id` `{ nome?, ordem? }` · `DELETE /colunas/:id` | Limite de 20 por quadro (`limite_colunas`). |
| `POST /cartoes` `{ coluna_id, titulo, descricao?, prazo?, etiqueta?, ordem }` · `PATCH /cartoes/:id` `{ coluna_id?, titulo?, descricao?, prazo?, etiqueta?, ordem? }` · `DELETE /cartoes/:id` | Limite de 500 por coluna (`limite_cartoes`). |
| `POST /quadros/:id/renumerar-colunas`, `POST /colunas/:id/renumerar-cartoes` | Renumeração (1, 2, 3…) feita no servidor, na ordem atual, com o pai travado. |

Esquemas no padrão das rotas atuais (`util.js`: `montarInsert`, `montarUpdate`, `PARAM_ID`, `TEXTO`).

### Front

- **`src/lib/tarefas.js`:**
  - Seletores: `quadrosDaConta()`, `colunasDe(quadroId)` e `cartoesDe(colunaId)`, ordenados.
  - Ordem: `ordemEntre(antes, depois)` e `precisaRenumerar(lista)`.
  - Ações com tela otimista: `criarQuadro`, `renomearQuadro`, `apagarQuadro`, `criarColuna`, `renomearColuna`, `apagarColuna`, `moverColuna`, `criarCartao`, `salvarCartao`, `apagarCartao` e `moverCartao(cartaoId, colunaDestinoId, indiceDestino)`.
  - Para gravar, usa o `backend()` de `armazenamento.js`, que já tem inserir, atualizar e remover genéricos, nos dois modos. A rota de criar quadro, que já cria as colunas, e a renumeração ganham funções próprias nos dois modos.
- **Estado:** `estado.quadros`, `estado.colunas` e `estado.cartoes`, carregados em `carga.js` com o resto.
- **Página `src/paginas/tarefas/`:**
  - `Tarefas.jsx`: seletor de quadros, quadro aberto e "Novo quadro".
  - `Quadro.jsx`: `DndContext` com sensores de ponteiro (arrasta depois de 5 px), toque (atraso de 250 ms, tolerância de 5 px) e teclado. Colunas lado a lado com rolagem horizontal, mais o "+ Nova coluna". `DragOverlay` mostra o cartão arrastado.
  - `Coluna.jsx`: cabeçalho com nome editável e menu (renomear, apagar), `SortableContext` vertical e "Adicionar cartão".
  - `CartaoTarefa.jsx`: o cartão no quadro.
- **Janela `src/modais/ModalCartaoTarefa.jsx`:** título, descrição, prazo e etiqueta (8 bolinhas + "Nenhuma"). Salvar e Apagar.
- **Visual:** o do app (cards brancos, bordas suaves, tokens de `app.css`), colunas com largura fixa (~280 px) e cartão arrastado levemente girado e com sombra.

## Decisões tomadas por mim (dá para mudar)

- A primeira visita cria "Minhas tarefas" com as 3 colunas.
- O prazo fica em vermelho se vencido, exceto na última coluna (que costuma ser "Feito").
- O último quadro aberto é lembrado no navegador.
- Os limites (30 quadros, 20 colunas, 500 cartões por coluna).
- Mover cartão entre quadros fica para depois.

## Fica para quem constrói

- Textos e microinterações (foco ao criar, Esc para cancelar).
- A renumeração no servidor (por coluna ou quadro).
- Testes com `node --test`: `ordemEntre`/`precisaRenumerar`, `moverCartao` no modo demonstração (mudar de coluna e de posição), rotas (limites, criação de quadro com colunas numa transação, filtro por conta), prévia visual headless do quadro.

# Categorias personalizadas: design

Data: 2026-12-19 · Situação: aguardando aprovação

## Intenção

Hoje as categorias são fixas no código ([src/lib/categorias.js](../../../src/lib/categorias.js)): 9 de saída e 5 de entrada por espaço, cada uma com id, nome, cor, ícone e palavras-chave da sugestão automática. O dono do app quer **criar, editar, esconder e remover categorias** para que o app se ajuste à vida dele. O que puxou o assunto: no espaço Pessoal não existe "Vendas", e uma venda feita pelo assistente cai em "Outros".

## Objetivos

1. **Criar** categorias de saída ou de entrada, com nome, cor, ícone e palavras opcionais para a sugestão automática.
2. **Editar todas as categorias**, prontas ou criadas: nome, cor, ícone e palavras.
3. **Esconder** as prontas que não usa. Uma categoria escondida some dos seletores e da sugestão automática, mas os lançamentos antigos continuam com o nome e a cor dela (lista, relatórios, gráficos, CSV). Dá para mostrar de novo.
4. **Apagar** as criadas. Se houver lançamentos, a pessoa **escolhe para onde eles vão** (outra categoria ou "Sem categoria"). O limite de gastos da categoria apagada é removido.
5. "Outros" pode ser editada, mas **não pode ser escondida nem apagada**: é para onde vai o que não tem lugar.
6. Renomear ou mudar a cor **não muda o histórico**: lançamentos e limites continuam ligados à categoria (pelo id).
7. As mudanças aparecem na hora nas outras abas e aparelhos (tempo real, como as transações).
8. O Assistente IA e a importação de extrato passam a usar as categorias visíveis da conta sem nenhuma mudança neles, porque já leem a lista de `categoriasDe`.

## Fora desta versão

- Reordenar categorias (arrastar). A ordem é fixa: prontas na ordem atual, depois as criadas por ordem de criação, e "Outros" sempre por último.
- Subcategorias.
- Juntar duas categorias além do "apagar e mover".
- Desfazer uma exclusão.
- Registrar as mudanças de categoria no histórico de atividades. Esse histórico é por mês e as categorias não pertencem a um mês.
- Levar categorias de uma conta para outra (pessoal ⇄ empresa).

## O que não pode acontecer

- Apagar uma categoria e perder ou "órfãos" lançamentos. Mover os lançamentos e apagar a categoria é **tudo ou nada**, numa transação do banco.
- Renomear uma categoria e quebrar limites, relatórios ou filtros.
- Uma categoria escondida sumir dos relatórios ou de lançamentos antigos.
- Mudança de uma conta afetar outra conta.
- Mexer nas 14 telas que usam categorias. A troca é feita dentro de `lib/categorias.js`, mantendo as funções.

## Restrições

- Stack atual, sem biblioteca nova. Migração nova `api/migracoes/007_categorias.sql`.
- **Todo acesso às categorias passa por 3 funções** de `lib/categorias.js`: `categoriasDe(contexto, tipo)`, `infoCategoria(id, contexto, tipo)` e `sugerirCategoria(descricao, contexto, tipo)`. Elas continuam com a mesma assinatura e o mesmo formato de retorno (`{ id, rotulo, cor, icone, palavras }`).
- Lançamentos (`transacoes.categoria`) e limites (`limites.categoria`) guardam só o **id** da categoria, que segue o padrão `^[a-z0-9_-]{1,40}$` (do `check` de `limites`).
- A identidade de uma categoria é **(tipo, id)**: `outros` existe nas duas listas, e no espaço Empresa `servicos` é "Serviços terceirizados" (saída) e "Serviços prestados" (entrada).
- Cada conta tem um espaço só (`usuarios.tipo`): as categorias são da conta.
- Cores: a paleta `P` de 8 tons testada para daltonismo, mais o cinza neutro (`COR_NEUTRA`). Com mais de 8 categorias, cores se repetem: aceito.
- Ícones: desenhos de `componentes/icones.js` (traço 1.8, 24×24).
- Modo demonstração: tudo funciona em memória (`armazenamento.js`, objeto `memoria`).
- Tabela nova com o gatilho `avisar_mudanca` (tempo real).

## Abordagens consideradas

| | Como funciona | A favor | Contra |
|---|---|---|---|
| **A. Banco guarda só o que mudou** (escolhida) | Prontas continuam no código; a tabela `categorias` guarda as criadas e os ajustes nas prontas. O front junta as duas listas. | Palavras-chave das prontas seguem no código; melhorias futuras nelas chegam a todas as contas; tabela pequena, sem preenchimento inicial. | Lógica de junção. |
| B. Copiar todas para o banco | Migração copia as prontas para cada conta; o banco vira a única fonte. | Modelo simples. | Melhorias futuras nas prontas não chegam às contas existentes; palavras duplicadas. |
| C. Um campo JSON na conta | Tudo num `jsonb` em `usuarios`. | Mais rápido de fazer. | Duas abas editando ao mesmo tempo apagam a mudança uma da outra. |

**Escolha do dono do app: A.**

## Como funciona

### Banco: `007_categorias.sql`

```sql
create table categorias (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  tipo      text not null check (tipo in ('entrada', 'saida')),
  codigo    text not null check (codigo ~ '^[a-z0-9_-]{1,40}$'),   -- o que lançamentos e limites guardam
  propria   boolean not null,             -- true: criada pela pessoa; false: ajuste de uma pronta
  rotulo    text check (rotulo is null or length(trim(rotulo)) between 1 and 40),
  cor       text check (cor is null or cor ~ '^#[0-9a-f]{6}$'),
  icone     text check (icone is null or icone ~ '^[a-z-]{1,30}$'),
  palavras  text[] not null default '{}',
  escondida boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (user_id, tipo, codigo),
  check (not propria or (rotulo is not null and cor is not null and icone is not null)),
  check (not (propria and escondida))     -- as criadas são apagadas, não escondidas
);
-- Código de categoria criada é único na conta, nas duas listas (limites não têm tipo).
create unique index idx_categorias_propria on categorias (user_id, codigo) where propria;
create trigger trg_categorias_avisar after insert or update or delete on categorias
  for each row execute function avisar_mudanca();
```

- **Ajuste de uma pronta** (`propria = false`): campos `null` significam "igual à pronta". Só o que mudou é preenchido.
- **Criada** (`propria = true`): tudo preenchido. O código é `c-` + o nome sem acento, em minúsculas e com hífens (até 30 letras), com `-2`, `-3`… se já existir. Exemplo: "Pet" vira `c-pet`. O prefixo evita colisão com categorias prontas futuras.

### API: `api/src/rotas/categorias.js` (autenticada)

| Rota | O que faz |
|---|---|
| `GET /categorias` | As linhas da conta (sem `user_id`). |
| `POST /categorias` | Cria uma categoria. Corpo: `{ tipo, rotulo, cor, icone, palavras? }`. O servidor gera o código (ver acima) e devolve a linha. |
| `PUT /categorias/:tipo/:codigo` | Ajusta uma pronta (cria ou atualiza a linha `propria = false`) ou edita uma criada. Corpo: qualquer um de `rotulo`, `cor`, `icone`, `palavras`, `escondida`. Para uma pronta, `rotulo: null` volta ao nome original (vale igual para `cor` e `icone`). `escondida: true` em `outros` → 400. `escondida` numa criada → 400. |
| `DELETE /categorias/:tipo/:codigo?mover_para=X` | Só para criadas (senão 404). Numa transação: `update transacoes set categoria = X` (ou `null` com `mover_para` vazio) `where user_id and tipo and categoria = codigo`; `delete from limites where user_id and categoria = codigo`; apaga a linha. Devolve `{ movidos }`. `mover_para` não pode ser o próprio código. |

`mover_para` segue o padrão de id. O servidor não confere se a categoria de destino existe, porque as prontas vivem no front. O front só oferece categorias visíveis do mesmo tipo.

### Front

**`lib/categorias.js`** (o centro da mudança):
- `CATEGORIAS` vira a lista das **prontas** (sem mudar o conteúdo).
- `estado.categorias` guarda as linhas do banco, carregadas em `carga.js` junto com o resto (`listarTudo('categorias')`).
- Uma função interna monta a lista de um (contexto, tipo): prontas com os ajustes aplicados, depois as criadas por `criado_em`, e "Outros" por último. Cada item ganha `pronta: true|false` e `escondida`. O resultado fica em cache e é recalculado quando `estado.categorias` muda (a referência do array troca a cada carga).
- `categoriasDe(contexto, tipo, { escondidas = false } = {})`: por padrão, só as visíveis (seletores, sugestão, assistente, importação). Com `escondidas: true`, todas (tela de gerenciar, filtro de Transações).
- `infoCategoria`: procura em **todas**, inclusive as escondidas, para o histórico continuar com nome e cor. O caso "id desconhecido", de uma categoria apagada fora do app, continua como hoje.
- `sugerirCategoria`: só as visíveis. As palavras são as da pronta, mais as do ajuste, mais as palavras do próprio nome (sem acento, em minúsculas, com 3 letras ou mais).
- Exporta `CORES_CATEGORIA` (a paleta P mais o neutro) e `ICONES_CATEGORIA` (lista curada de ícones).

**`lib/armazenamento.js`**: `remoto` e `memoria` ganham `criarCategoria(dados)`, `salvarCategoria(tipo, codigo, campos)` e `apagarCategoria(tipo, codigo, moverPara)`. Na demonstração, a `memoria` imita o servidor, inclusive movendo os lançamentos e apagando os limites.

**`lib/db.js`**: as três operações, cada uma seguida de `recarregar()`.

**Telas:**
- **`modais/ModalCategorias.jsx`** (gaveta lateral, `lateral`): abas Saídas e Entradas. Cada linha tem a bolinha da categoria (`IconeCategoria`), o nome, o selo "Pronta" nas prontas e os botões Editar e Esconder (prontas) ou Apagar (criadas). "Outros" só tem Editar. No fim, a seção recolhível "Escondidas (N)", com "Mostrar". Botão "+ Nova categoria" no rodapé.
- **`modais/ModalCategoria.jsx`** (janela comum): criar ou editar. Campos: nome, tipo (só ao criar), cor (8 bolinhas mais o cinza), ícone (grade) e palavras para a sugestão (separadas por vírgula). Prévia ao vivo com a bolinha e o nome. Nas prontas, o botão "Voltar ao original" limpa o ajuste.
- **Apagar:** janela de confirmação com "Pet tem 12 lançamentos. Mover para: [Seletor com as visíveis do mesmo tipo + Sem categoria]", com "Outros" já escolhida. Se houver limite: "O limite de gastos de Pet também será removido." Sem lançamentos, só a confirmação.
- **Pontos de entrada:** botão "Categorias" (ícone `etiqueta`) na barra da página Transações, ao lado de "Importar extrato". No formulário de lançamento (`ModalTransacao`), a última opção do seletor de categoria é "+ Nova categoria…": abre `ModalCategoria` com o tipo do formulário e, ao salvar, a categoria nova fica escolhida.
- **Filtro de Transações:** lista também as escondidas, marcadas "(escondida)", para achar lançamentos antigos.
- **Ajuda:** o tópico "Categorias" do `ModalAjuda` passa a explicar criar, esconder e apagar.

## Decisões tomadas por mim (dá para mudar)

- Ordem fixa, sem arrastar: prontas, criadas e "Outros" por último.
- O código das criadas é gerado pelo servidor com o prefixo `c-`.
- Na exclusão, o destino padrão é "Outros".
- O filtro de Transações mostra as escondidas.
- O nome da categoria conta como palavra para a sugestão automática.
- Mudanças de categoria não entram no histórico de atividades.
- **Nomes repetidos:** o front bloqueia dois nomes iguais no mesmo tipo, sem diferenciar maiúsculas nem acentos, contando também as escondidas.
- **No máximo 40 categorias criadas por conta.** A API do assistente aceita até 60 por lista (`ia.js`), e 40 criadas mais as prontas ficam abaixo disso. A 41ª devolve 400 com uma mensagem clara.
- **Nome sem letras** (só emoji, por exemplo): o código vira `c-categoria`, `c-categoria-2`…
- **"Voltar ao original"** numa pronta = `PUT` com `rotulo`, `cor` e `icone` em `null` e `palavras` vazia. A linha vazia que sobra é inofensiva.
- **Palavras de um ajuste se somam** às da pronta: não dá para tirar uma palavra original.
- **Cartão do assistente com categoria que não existe mais** (apagada depois da proposta): ao abrir o cartão, o item fica "Sem categoria", para não gravar um código morto.

## Fica para quem constrói

- A lista curada de ícones. Usar os de categoria que já existem e acrescentar uns 8 a 12 novos úteis (presente, pet, avião, café, celular, ferramenta, bebê, coração, porquinho, gráfico…), no traço dos atuais.
- O visual das janelas dentro do tema atual.
- Mensagens de erro e textos de interface.
- Verificação: testar à mão criar, editar (prontas e criadas), esconder e mostrar, apagar com e sem lançamentos (e com limite), "+ Nova categoria…" no formulário, tempo real em duas abas, modo demonstração e uma categoria criada aparecendo para o assistente e na importação.

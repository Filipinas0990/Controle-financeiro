# Assistente IA: design

Data: 2026-12-18 · Situação: aprovado e implementado (2026-12-19). Diferenças do plano no fim do documento.

## Intenção

Hoje, para lançar algo no app, é preciso preencher o formulário de **Nova transação** ou passar pela janela **Importar extrato**. O dono do app quer uma tela de chat, a **Assistente IA**, aberta por um item novo no menu lateral. Nela, ele escreve ("gastei 45 no mercado", "recebi 1.200 do cliente"), manda foto (nota, comprovante de pix, recibo) ou PDF (extrato, fatura), e o assistente transforma isso em entradas e saídas.

**Por quê:** lançar fica mais rápido e natural, do jeito que se manda mensagem para alguém. **No futuro**, o mesmo assistente vira um **consultor financeiro**: lê os dados do usuário (lançamentos, limites, agenda), entende a situação e responde perguntas. Essa parte não entra agora, mas a arquitetura precisa recebê-la sem que o chat seja refeito.

## Objetivos (esta versão)

1. Item **"Assistente IA"** no menu lateral (desktop e gaveta do celular), com selo "Novo", abrindo a página `#/assistente`.
2. Chat que aceita **texto**, **fotos** (JPG, PNG, WebP; até 8 por mensagem), **PDF** (um por mensagem, inclusive com senha) e **CSV/TXT**.
3. O assistente responde com **cartões de lançamento** (data, descrição, valor, tipo, categoria, pago/pendente) para conferir. **Nada é gravado sem o usuário tocar em "Lançar".**
4. Correção **pelo chat** ("foi 200, não 150"): o assistente propõe de novo e o cartão anterior fica marcado como substituído. Correção **no cartão**: dá para editar descrição, valor, data, tipo, categoria e pago/pendente.
5. Vários lançamentos (um extrato, por exemplo) aparecem numa lista de marcar e desmarcar, com o aviso "Já lançado?" para possíveis duplicados, igual à tela de importar.
6. Data futura entra como **pendente**. O assistente também pode marcar como pendente algo de hoje que ainda não foi pago ("a luz vence hoje, ainda não paguei").
7. **Conversas guardadas no banco** (só o texto). O usuário abre no celular o que mandou no computador. O botão "Nova conversa" começa outra.
8. Os lançamentos entram no espaço da conta (pessoal ou empresa) pela mesma rota da importação. Assim o histórico de atividades e o tempo real continuam funcionando.

## Fora desta versão

- **Consultor** (o assistente lendo os dados para responder perguntas). Só a estrutura fica pronta (ver "Ferramentas"). Se o usuário perguntar algo sobre o dinheiro dele, o assistente explica que, por enquanto, só lança.
- Criar compromissos na agenda. Editar ou apagar lançamentos que já existem.
- Criar e remover categorias: é o projeto seguinte, com design próprio. Até lá, uma "venda" no espaço pessoal entra como **Outros** (ou na categoria que o usuário escolher no cartão).
- Lista de conversas antigas para navegar. As antigas ficam guardadas, mas sem tela nesta versão.
- Resposta aparecendo aos poucos (streaming). Enquanto a IA trabalha, aparece um balão "Pensando…".
- Áudio e voz.
- Sincronizar o chat entre abas abertas ao mesmo tempo: a conversa é lida quando a página abre.
- Modo demonstração: o chat aparece desligado, com o aviso "Entre na sua conta para usar o assistente", como a importação faz hoje.

## O que não pode acontecer (mesmo que "funcione")

- A IA gravar lançamentos sozinha, ou dizer que gravou algo que o usuário não confirmou.
- Mandar todos os dados do usuário para a IA em cada mensagem.
- Guardar fotos ou PDFs no servidor.
- Conteúdo das conversas (texto, valores, nomes) aparecer nos logs da API.
- Cada mensagem do chat fazer as outras abas recarregarem todos os dados. Por isso as tabelas novas **não** ganham o gatilho `avisar_mudanca`.
- Mandar o nome ou o e-mail do usuário para a xAI.

## Restrições

- **Stack atual, sem biblioteca nova:** Fastify 5, PostgreSQL 17, React 19, Tailwind 4 e o estado global de `src/lib/estado.js`. O projeto não tem framework de testes.
- **xAI:** API compatível com a da OpenAI em `https://api.x.ai/v1/chat/completions`, com chamada de ferramentas (`tools` / `tool_calls`). Modelo em `config.xaiModelo` (padrão `grok-4.3`) e chave em `XAI_API_KEY`. Sem chave, responde 503 `ia_desligada`, como `rotas/extratos.js`. O custo vem em `usage.cost_in_usd_ticks` (10^10 por dólar).
- **nginx** ([deploy/nginx.conf](../../../deploy/nginx.conf)): o limite geral é de 1 MB por pedido. A rota de envio de mensagens precisa de um `location` próprio, igual ao de `/api/extratos/ler`: `client_max_body_size 12m` e `proxy_read_timeout 3m`.
- **Espaço:** cada conta tem um tipo só (`usuarios.tipo`), e os meses ficam presos a ele no banco. O contexto do prompt vem de `usuarios.tipo`, lido no servidor.
- **Categorias** vivem no front ([src/lib/categorias.js](../../../src/lib/categorias.js)). O front manda as do espaço junto com cada mensagem, como a importação já faz. **O projeto seguinte é criar e remover categorias**, então nenhum id de categoria pode ficar fixo no prompt ou no servidor: o assistente usa só a lista recebida. A validação de id em `ia.js` deve aceitar `^[a-z0-9_-]{1,40}$` (o mesmo padrão da tabela `limites`; hoje `extratos.js` não aceita números), para que categorias novas passem sem mudança.
- **API sem estado em memória** (várias réplicas): tudo da conversa fica no banco.
- **Segurança:** toda consulta é filtrada por `user_id` da sessão, com chave estrangeira composta `(id, user_id)`, no padrão das outras tabelas.
- **Banco:** migração nova `api/migracoes/006_assistente.sql`. Não editar as antigas.
- **Organização do front:** lógica sem React em `src/lib/`, página em `src/paginas/assistente/` (um componente por arquivo), registro da página em `App.jsx` e item em `moldura/Lateral.jsx`.

## Abordagens consideradas

| | Como funciona | A favor | Contra |
|---|---|---|---|
| **A. Chat com ferramentas** (escolhida) | O servidor guarda a conversa e manda o histórico ao Grok com uma lista de ferramentas, que são ações que a IA pode pedir. Agora há uma só: `propor_lancamentos`. Depois entram as de leitura. | O consultor vira questão de **acrescentar ferramentas**. A IA busca só os dados de que precisa, o que é mais barato e mais seguro. | Um pouco mais de código agora: o servidor precisa repassar as respostas das ferramentas ao Grok. |
| B. Resposta em formato fixo | Cada mensagem volta num JSON fechado (texto + lançamentos), como `extratos.js` faz hoje. | Mais rápido de fazer. | A IA não consegue ir atrás dos dados. Para virar consultor, seria preciso mandar um resumo de tudo a cada mensagem ou refazer o chat. |
| C. Mandar todos os dados no prompt | | | Descartada: cara, pesada e expõe dados sem necessidade. |

**Escolha do dono do app: A**, porque o consultor já está nos planos e o custo extra agora é pequeno.

## Como funciona

### Banco: `006_assistente.sql`

```sql
create table conversas (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references usuarios(id) on delete cascade,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  encerrada_em  timestamptz,                -- null = a conversa aberta
  unique (id, user_id)
);
-- No máximo uma conversa aberta por usuário.
create unique index idx_conversas_aberta on conversas (user_id) where encerrada_em is null;

create table mensagens (
  id            uuid primary key default gen_random_uuid(),
  conversa_id   uuid not null,
  user_id       uuid not null references usuarios(id) on delete cascade,
  papel         text not null check (papel in ('usuario', 'assistente', 'ferramenta')),
  texto         text not null default '',
  anexos        jsonb not null default '[]',  -- só metadados: [{ tipo: 'imagem'|'pdf'|'texto', nome, paginas? }]
  chamadas      jsonb,                        -- tool_calls do Grok (para remontar o histórico)
  ferramenta_id text,                         -- tool_call_id, quando papel = 'ferramenta'
  proposta      jsonb,                        -- ver abaixo
  custo_usd     numeric(10,6),
  criado_em     timestamptz not null default now(),
  foreign key (conversa_id, user_id) references conversas(id, user_id) on delete cascade
);
create index idx_mensagens_conversa on mensagens (conversa_id, criado_em);
```

Sem gatilho `avisar_mudanca` nas duas tabelas.

`proposta` (na mensagem do assistente que pediu `propor_lancamentos`):

```json
{
  "estado": "aberta | lancada | descartada | substituida",
  "aviso": "",
  "itens": [{ "chave": 0, "data": "2026-12-18", "descricao": "Mercado Extra", "valor": 45.9,
              "tipo": "saida", "categoria": "alimentacao", "status": "pago", "marcado": true }],
  "lancados": 0
}
```

Ao lançar, `itens` passa a guardar os valores finais (já editados) e `lancados` guarda quantos foram lançados.

Nesta versão, só são gravadas linhas com papel `usuario` e `assistente`. O papel `ferramenta` fica reservado para o resultado das ferramentas de leitura do consultor, e já entra no `check` para não exigir migração depois.

### Ferramentas (o ponto de extensão para o consultor)

Um registro no servidor:

```js
const FERRAMENTAS = {
  propor_lancamentos: { definicao, terminal: true,  executar(ctx, args) { … } },
  // depois: buscar_lancamentos, resumo_do_mes, limites… (terminal: false, leem do banco com ctx.userId)
};
```

- **Terminal** (`propor_lancamentos`): o servidor valida, guarda a proposta e encerra a vez sem chamar o Grok de novo. Isso economiza uma chamada por proposta. O texto que acompanha a chamada vira o balão da resposta. Se vier vazio, usa "Confere antes de lançar:".
- **Não terminal** (as futuras de leitura): o servidor executa, grava o resultado como `papel = 'ferramenta'` e chama o Grok de novo com ele. O laço termina numa resposta de texto ou numa ferramenta terminal, com limite de 4 voltas por mensagem.
- Se o Grok pedir `propor_lancamentos` mais de uma vez na mesma resposta, os itens viram **uma** proposta só.

**`propor_lancamentos`** tem parâmetros com `strict: true`:
- `lancamentos`: lista de `{ data (AAAA-MM-DD), descricao, valor (> 0), tipo ('entrada'|'saida'), categoria (id da lista ou ''), status ('pago'|'pendente') }`
- `aviso`: string, vazia se nada atrapalhou
- `substitui`: id da proposta que esta corrige, ou `null`

Se `substitui` apontar para uma proposta **aberta** da mesma conversa, ela passa a `substituida`. Os itens passam pela mesma limpeza de `extratos.js` (`limpar`): datas válidas, valor positivo, categoria existente. Item com data posterior a hoje sempre vira `pendente`.

**Histórico enviado ao Grok:** para cada mensagem do assistente com `chamadas`, o servidor monta na hora a resposta da ferramenta a partir do estado atual da proposta. Por exemplo: `{"proposta_id":"…","estado":"lancada","lancados":3,"itens":[…]}`. Assim a IA sabe o que foi lançado, descartado ou corrigido, e consegue usar o id em `substitui`.

### Código de IA compartilhado

Sai de `extratos.js` para um módulo novo, `api/src/ia.js`, usado pelas duas rotas:
- `chamarGrok(corpo, { log })`: faz o `fetch` com tempo limite, traduz os erros (401/403 → `ia_chave`, 429 → `ia_ocupada`, 400/413/422 → `ia_recusou`, tempo esgotado → `ia_indisponivel`), devolve a resposta e o custo em USD, e nunca registra conteúdo no log.
- `regrasDeLancamento(categorias, hoje)`: as regras de leitura que hoje estão em `instrucoes()`.
- `limparLancamentos(itens, categorias, hoje)`: o `limpar()` atual, mais o campo `status`.
- `hojeNoBrasil()`.

`extratos.js` passa a usar esse módulo, sem mudar o comportamento.

### Prompt do sistema (resumo)

- Você é o assistente financeiro do app, para o espaço **pessoal** ou **empresa** (de `usuarios.tipo`). Responda em português do Brasil, curto e direto.
- Hoje é `AAAA-MM-DD` (fuso America/Sao_Paulo). Datas relativas ("ontem", "sexta") são calculadas a partir daí.
- Para lançar algo, **sempre** use `propor_lancamentos`. Nunca diga que gravou: o usuário confirma no cartão.
- Faltou um dado essencial (o valor, por exemplo)? Pergunte em vez de inventar.
- "Venda", "recebi", "entrou" → entrada. "Paguei", "gastei", "comprei" → saída. Seguem as regras de extrato e fatura de `regrasDeLancamento`.
- A lista de categorias de entrada e de saída do espaço.
- Pergunta sobre os dados do usuário (saldo, gastos, análises): explique que, por enquanto, você só ajuda a lançar e que essa função está chegando.

### API: `api/src/rotas/assistente.js` (prefixo `/api`, autenticada)

| Rota | O que faz |
|---|---|
| `GET /assistente/conversa` | Devolve a conversa aberta com as mensagens de papel `usuario` e `assistente` (com `anexos`, `proposta` e `custo_usd`). Sem conversa aberta: `{ conversa: null, mensagens: [] }`. |
| `POST /assistente/mensagens` | Corpo: `{ texto?, imagens?, textoAnexo?, anexos, categorias }`. Precisa de pelo menos `texto`, `imagens` ou `textoAnexo`. Limites: `texto` até 4.000 caracteres, `textoAnexo` (PDF ou CSV já convertido em texto) até 150 mil, `imagens` até 8 data URLs (mesmo padrão de `extratos.js`), `bodyLimit` de 12 MB. Primeiro chama o Grok. **Só se der certo**, grava numa transação a conversa (se ainda não existir), a mensagem do usuário e a(s) do assistente. Devolve as mensagens novas. Se der erro, nada é gravado e o texto continua na caixa para reenviar. |
| `PATCH /assistente/propostas/:id` | `:id` é o id da mensagem. Corpo: `{ estado: 'lancada' \| 'descartada', itens?, lancados? }`. Só muda proposta `aberta` (se não, 409). |
| `POST /assistente/conversa/nova` | Encerra a conversa aberta (`encerrada_em = now()`). A próxima mensagem cria outra. |

- Limite de uso: 60 mensagens por hora por usuário no `POST /assistente/mensagens`.
- **Histórico enviado:** as últimas 40 mensagens da conversa. Imagens e o texto de PDF/CSV vão **só na vez em que foram enviados**. No histórico, a mensagem aparece como o texto mais `[anexo: nota.jpg]` ou `[PDF: extrato.pdf, 3 páginas]`. O que foi lido continua disponível pela proposta, remontada como resposta da ferramenta.
- **Propostas grandes no histórico:** uma proposta com mais de 30 itens (um extrato inteiro, por exemplo) volta ao Grok resumida: quantidade, totais de entradas e saídas, estado e os 30 primeiros itens. Assim o histórico não estoura.
- **Duas abas criando a conversa ao mesmo tempo:** o índice único de conversa aberta barra a segunda. A rota cria com `on conflict do nothing` e depois lê a conversa aberta.
- O log registra só modelo, tokens, custo, número de itens e duração.

### Front

**Novos:**
- `src/lib/assistente.js`: `carregarConversa()`, `enviarMensagem({ texto, arquivos, senhaPdf })`, `lancarProposta(mensagem, itens)`, `descartarProposta(mensagem)` e `novaConversa()`. A preparação dos arquivos reaproveita `extrato.js`: exportar dali `reduzirImagem`, `lerTexto` e `tipoDoArquivo`, e usar `extrairPdf` de `pdf.js` com a mesma senha (`SenhaPdf`). OFX não passa pela IA: o chat responde, sem chamar a API, que esse formato é importado de graça em **Importar extrato**, e oferece um botão que abre essa janela.
- `src/paginas/assistente/Assistente.jsx`: a página, com cabeçalho "Assistente IA" e o botão "Nova conversa", a lista de mensagens e a caixa de envio presa embaixo. No celular, a caixa fica acima da barra inferior.
- `Mensagem.jsx`: balões do usuário (à direita, com os anexos como fichas) e do assistente (à esquerda). Se houver custo, aparece em letra pequena, como na importação.
- `CartaoProposta.jsx`: um item vira um cartão simples. Vários itens viram uma lista de marcar e desmarcar com totais de entradas e saídas. O botão **Editar** transforma a linha em campos (descrição, valor, data, tipo, categoria, pago/pendente). Botões **Descartar** e **Lançar** (ou "Lançar N"). Itens que já parecem estar no app vêm desmarcados, com o selo "Já lançado?" (via `jaLancado`). Os estados `lancada`, `descartada` e `substituida` aparecem como cartão travado e esmaecido, com "✓ Lançado", "Descartado" ou "Corrigido abaixo".
- `CaixaEnvio.jsx`: campo de texto que cresce sozinho (Enter envia, Shift+Enter quebra a linha), botão de anexar, arrastar e soltar arquivo, colar print com Ctrl+V e fichas dos anexos escolhidos. Pede a senha quando o PDF tiver.
- Estado vazio: boas-vindas e três exemplos clicáveis ("Gastei 45 no mercado hoje", "Recebi 1.200 de um cliente", "Mande a foto de uma nota ou um PDF").

**Mudanças:**
- `App.jsx`: `assistente: { rotulo: 'Assistente IA', Pagina: Assistente }`.
- `moldura/Lateral.jsx`: item `{ id: 'assistente', rotulo: 'Assistente IA', icone: 'ia', novo: true }`, depois de "Transações".
- `componentes/icones.js`: ícone `ia` (brilho de IA), no traço dos outros.
- `ModalImportar.jsx`: a linha `ItemRevisao` sai para `componentes/ItemLancamento.jsx` e passa a ser usada pela importação e pelo cartão.
- `lib/db.js` → `importarTransacoes`: aceitar `l.status` quando vier (`status: l.data > hoje ? 'pendente' : (l.status || 'pago')`).
- `deploy/nginx.conf`: `location = /api/assistente/mensagens` com 12 MB e 3 min.
- `api/src/app.js`: registrar `rotasAssistente` com `{ config }`.
- `README.md`: a funcionalidade nova na lista e as rotas novas na estrutura.

**Lançar:** `db.importarTransacoes(itensMarcados)`, que reaproveita meses, atividade e tempo real, depois `recarregar()` e então `PATCH` da proposta para `lancada` com os itens finais. São dois pedidos, não um só. Se o `PATCH` falhar, o aviso diz "Lançado, mas não consegui marcar o cartão", e o selo "Já lançado?" evita lançar em dobro.

**Nova conversa:** se houver proposta aberta, pede confirmação antes ("Há lançamentos não confirmados nesta conversa. Começar outra mesmo assim?").

## Decisões tomadas por mim (dá para mudar)

- As conversas antigas ficam guardadas no banco, sem tela para navegar nesta versão (servem de memória ao consultor).
- Sem streaming. Balão "Pensando…" enquanto espera.
- O custo de cada resposta aparece em letra pequena.
- OFX no chat manda para Importar extrato (é de graça).
- Se o Grok falhar, nada é gravado e o texto fica na caixa.
- Números: 40 mensagens de histórico, 60 mensagens por hora, 4 voltas de ferramenta, 4.000 caracteres por mensagem e propostas resumidas a partir de 30 itens.
- Edições feitas no cartão só são salvas ao tocar em "Lançar". Se a página recarregar antes, o cartão volta como a IA propôs.
- Pedido de compromisso ("dentista sexta 14h"): o assistente indica o "Adicionar rápido" da Agenda.
- O nome e o e-mail do usuário não vão para a IA.

## Fica para quem constrói

- Visual exato dentro do tema atual (`estilos/classes.js`, `app.css`): cores, espaçamentos, desenho do ícone e textos de interface.
- Como encaixar a página de chat em altura cheia dentro de `Moldura` sem quebrar a rolagem das outras páginas.
- Uma seção curta sobre o assistente em `ModalAjuda`.
- Como verificar: o projeto não tem testes automáticos. No mínimo, testar à mão os fluxos (texto, foto, PDF com e sem senha, correção pelo chat, edição no cartão, descartar, nova conversa, demonstração, erro da IA) e conferir que `extratos.js` continua igual depois de usar o `ia.js`.

## Diferenças na implementação

- `propor_lancamentos` vai **sem `strict: true`**. Não está claro se a xAI aceita esse campo na definição de ferramenta, e um 400 derrubaria o chat. A validação é feita no servidor (`limparLancamentos`), como já era na importação.
- O limite de 60 mensagens por hora é **por IP**, como o da importação. Por usuário exigiria rodar o limitador depois da autenticação.
- O ícone do menu reaproveita o `brilho`, que já existia. Ícones novos: `clipe`, `enviar`, `documento` e `imagem`.
- O histórico de atividades registra "Lançado pelo assistente" (a importação continua com "Extrato importado").
- `mensagens.ordem` (identidade) dá a ordem das mensagens: as de uma mesma resposta entram na mesma transação e teriam o mesmo `criado_em`.
- As chamadas de ferramenta ficam guardadas de forma compacta (nome e quantidade de itens). O conteúdo volta ao Grok pelo resultado da ferramenta, montado a partir da proposta.

# Assistente no Telegram: design

Data: 2026-12-19 · Situação: aguardando aprovação

## Intenção

O dono do app não quer entrar no sistema toda vez para lançar uma fatura ou um gasto. Ele quer mandar uma mensagem pelo celular (foto, PDF, áudio ou texto) e ter os lançamentos prontos para gravar com um toque. Considerou o WhatsApp, mas o caminho oficial exige um número só para o robô e o não oficial arrisca bloquear o número pessoal, então escolheu o **Telegram**: robô oficial, grátis e sem número. Ele nunca criou um robô no Telegram, então o passo a passo de criação faz parte da entrega.

O Telegram é **uma segunda porta para o mesmo Assistente IA** que já existe no app (`#/assistente`): o mesmo "cérebro" (Grok com a ferramenta `propor_lancamentos`), a mesma conversa guardada no banco e as mesmas regras.

## Objetivos

1. Um robô do Telegram, criado pelo dono no @BotFather, que recebe **texto, foto, PDF e áudio** (mensagem de voz ou arquivo de áudio).
2. **Conectar uma vez:** no app, "Conectar Telegram" gera um link de uso único (`t.me/<robo>?start=<código>`, válido por 10 minutos). Ao abrir o link, o robô vincula aquela conversa do Telegram à conta. A partir daí ele só atende essa conversa; qualquer outra recebe "Conecte pelo app".
3. O robô responde com um **resumo da proposta**: quantidade, total, período e os primeiros itens (até 5, com "… e mais N"). Os itens que parecem já lançados (mesmo dia, valor e tipo) ficam de fora, e o resumo diz quantos. Botões: **✅ Lançar N**, **❌ Descartar** e **✏️ Revisar no app** (abre `https://<domínio>/#/assistente`).
4. **Um toque para gravar.** Nada entra no banco sem ✅. Depois do toque, a mensagem do robô é editada para "✅ Lançado: N lançamentos" (ou "Descartado") e os botões somem.
5. **Mesma conversa do app.** O que se manda pelo Telegram aparece na tela do Assistente IA, com um selo "Telegram", e os cartões podem ser revisados, editados e lançados lá. Um cartão lançado ou descartado numa porta fica fechado na outra; tocar num botão velho no Telegram responde "Este cartão já foi lançado/descartado/corrigido".
6. **Correções pelo chat** ("o segundo foi 50"): funcionam como no app. A proposta antiga vira "corrigida" e chega uma nova mensagem com botões.
7. **Áudio:** transcrito pela xAI (`POST https://api.x.ai/v1/stt`, com a mesma `XAI_API_KEY`). O texto transcrito segue como mensagem escrita. O robô mostra o que entendeu, em itálico, no começo da resposta.
8. **PDF com senha** (comum em faturas): o robô pede "Este PDF tem senha. Mande a senha numa mensagem." A próxima mensagem de texto é usada como senha. O robô **apaga a mensagem com a senha** e lê o PDF. Errou: pede de novo. A espera vale por 10 minutos.
9. **Gravar no servidor:** o servidor passa a gravar os lançamentos de uma proposta numa transação só. Ele cria o mês quando falta, registra no histórico de atividades e define o status pela data. O botão **Lançar do app** passa a usar essa mesma rota, que substitui o "importarTransacoes + PATCH" de hoje. Assim, os dois caminhos ficam iguais, e o app deixa de fazer dois pedidos separados.
10. Comandos: `/start <código>` (conectar), `/start` sem código (explica como conectar), `/ajuda`, `/espaco` (mostra e troca o espaço, ver 11) e `/desconectar` (desconecta a conta ativa). No app, o mesmo botão mostra "Telegram conectado" com "Desconectar".
11. **Várias pessoas, várias contas.** O app tem vários usuários, e um robô atende todos: cada pessoa conecta o próprio Telegram à própria conta. Quem tem **duas contas** (pessoal e empresa) conecta as duas no mesmo Telegram, gerando um link em cada conta.
    - Com mais de uma conta na conversa, o robô guarda a **conta ativa** (a última usada) e cada resumo diz "Lançar em: Pessoal", com um botão "↔️ Trocar para Empresa".
    - Trocar descarta o cartão na conta atual, torna a outra ativa e **refaz a mesma mensagem nela**, com as categorias dela. Para isso, guarda-se a referência do Telegram (o `file_id` do arquivo, que continua válido para o robô, e o texto). Nenhum arquivo é guardado.
    - Com uma conta só, nada disso aparece.
    - Uma conversa do Telegram aceita até 5 contas conectadas, e cada conta tem uma conversa só.
12. **Limite mensal de custo de IA por conta.** Todos usam a mesma chave da xAI do dono. Cada chamada (assistente no app e no Telegram, leitura de extrato e transcrição de áudio) registra o custo na tabela `uso_ia`.
    - Antes de cada chamada, a conta é conferida contra `XAI_LIMITE_MENSAL_USD`, no `api/.env`, com padrão de 3 e 0 = sem limite. O mês é o calendário de Brasília.
    - Passou do limite → "O limite de uso da IA deste mês acabou. Ele renova no dia 1º.", no app e no robô.
    - O app mostra o uso do mês no cabeçalho do Assistente ("US$ 0,42 de US$ 3,00 este mês").
    - O limite de 60 mensagens por hora por conta continua.

## Fora desta versão

- Grupos e canais: só a conversa privada vinculada.
- Mais de uma conversa do Telegram por conta. O contrário, várias contas numa conversa, entra (objetivo 11).
- Tela de administração do uso por pessoa. Os dados ficam em `uso_ia` para uma tela futura.
- Editar item por item dentro do Telegram (usa-se o chat ou o app).
- Avisos do app para o Telegram (contas vencendo, limites). É uma boa ideia para depois.
- O consultor (perguntas sobre os dados): continua como no app, "por enquanto só lanço".
- WhatsApp.
- PDF escaneado (sem texto) mandado pelo Telegram: o robô pede "manda como foto". No app continua funcionando, porque o navegador desenha as páginas.

## O que não pode acontecer

- Alguém além do dono gravar na conta pelo robô: só a conversa vinculada é atendida, e o webhook só aceita pedidos com a senha do Telegram.
- Gravar sem o toque em ✅.
- Guardar foto, PDF ou áudio no servidor: são lidos na memória e descartados. Fica só o nome no histórico da conversa.
- A senha do PDF ficar visível no histórico do Telegram: o robô apaga a mensagem.
- Token do robô, conteúdo das mensagens ou senha em log.
- Lançar duas vezes o mesmo cartão: dois toques, ou um no app e outro no Telegram. A gravação só acontece se a proposta ainda estiver `aberta`, conferida dentro da transação.

## Restrições

- **Servidor:** AWS com 1 GB de RAM, `nginx` → balanceador (nginx no Docker) → API (Fastify 5, réplicas sem estado) → PostgreSQL 17. Tudo o que a conversa precisa fica no banco.
- **Telegram Bot API:** a mensagem chega por webhook (`setWebhook` com `secret_token`; o Telegram manda o cabeçalho `X-Telegram-Bot-Api-Secret-Token`). Arquivos são baixados por `getFile` (limite de 20 MB para robôs). Os botões são `inline_keyboard`; o `callback_data` aceita até 64 bytes. O payload do `/start` aceita até 64 caracteres `[A-Za-z0-9_-]`. O Telegram **reenvia** o aviso se a resposta demorar, então a API responde 200 na hora e processa depois, ignorando `update_id` repetido.
- **IA:** o mesmo `src/ia.js` (chamada ao Grok, com tempo limite e erros em português) e a mesma ferramenta `propor_lancamentos` com a junção de chamadas repetidas. A transcrição usa `grok-voice-transcribe-2.0`: `POST https://api.x.ai/v1/stt`, multipart com `model`, `language=pt` e `file` (que precisa ser o **último** campo). A resposta traz `{ text, language, duration, words }`. **Confirmado em 2026-12-19:** a documentação aceita OGG/Opus, que é o formato da voz do Telegram, e um teste real com áudio em português voltou exato. A resposta não informa custo, então o custo é estimado pela duração: `duration / 3600 × XAI_STT_USD_HORA` (padrão de 0,10, o preço de lote divulgado pela xAI).
- **Categorias no servidor:** hoje as prontas vivem só na tela (`src/lib/categorias.js`). Elas passam para um módulo de dados puro dentro da API, que **a tela também importa**, para continuar havendo uma fonte só. O servidor junta as prontas com a tabela `categorias`, como a tela faz, para dar à IA as categorias visíveis da conta.
- **Meses no servidor:** a linha da tabela `meses` é achada pelo nome ("Dezembro 2026", com o parser tolerante `chaveDoNome`). O parser e o `nomeContainer` passam para o mesmo módulo compartilhado; o `src/lib/datas.js` reexporta.
- **PDF no servidor:** extração de texto com `pdfjs-dist` (versão legacy, sem canvas), já usado pela tela; entra como dependência da API. Página sem texto não é desenhada como imagem (ver "Fora desta versão"). **No máximo 2 PDFs lidos ao mesmo tempo por réplica** (fila em memória), para várias pessoas mandando faturas juntas não esgotarem 1 GB de RAM.
- **Várias pessoas:** toda consulta e gravação é filtrada pelo `user_id` da conta ligada à conversa (vínculo ativo), nunca por algo vindo da mensagem. Um botão só age numa proposta cuja dona esteja conectada àquela conversa.
- **Sem outro container.** Configuração no `api/.env`: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_SEGREDO` (gerado por `npm run criar-env`) e o `DOMINIO` já existente, que passa a ir para o container da API. Sem token, nada de Telegram liga: a rota responde 404 e o botão do app explica.

## Abordagens consideradas

| | Como funciona | A favor | Contra |
|---|---|---|---|
| **A. Webhook na API** (escolhida) | O Telegram chama `POST /api/telegram/webhook`; a API responde 200 na hora, processa em seguida e responde pelo robô. | Nenhum serviço novo; usa o HTTPS/nginx atuais; funciona com réplicas. | Um deploy no meio de uma leitura perde aquela resposta (a pessoa reenvia); é preciso ignorar avisos repetidos. |
| B. Robô separado (long polling) | Um container próprio pergunta ao Telegram em laço. | Isolado da API; não precisa de endereço público. | Mais um container em 1 GB de RAM; mais uma peça no deploy; só uma cópia por vez. |
| C. Ferramenta de automação de terceiros | n8n, Make etc. | Sem código. | As faturas passam por mais uma empresa; custo mensal. Descartada. |

**Escolha do dono do app: A.**

## Como funciona

### Banco: `008_telegram.sql`

```sql
-- Conta ↔ conversa do Telegram. Cada conta tem uma conversa; uma conversa pode ter até 5 contas
-- (pessoal e empresa da mesma pessoa), uma delas ativa.
create table telegram_vinculos (
  user_id     uuid primary key references usuarios(id) on delete cascade,
  chat_id     bigint not null,
  nome        text,                      -- @usuario ou primeiro nome, para mostrar no app
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);
create unique index idx_telegram_ativo on telegram_vinculos (chat_id) where ativo;
-- Custo de cada chamada de IA, por conta (limite mensal e, no futuro, relatório de uso).
create table uso_ia (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references usuarios(id) on delete cascade,
  origem      text not null check (origem in ('assistente', 'telegram', 'extrato', 'voz')),
  custo_usd   numeric(12,6),
  criado_em   timestamptz not null default now()
);
create index idx_uso_ia_user on uso_ia (user_id, criado_em);
-- Códigos de uso único do link de conexão.
create table telegram_codigos (
  codigo      text primary key check (codigo ~ '^[A-Za-z0-9_-]{16,64}$'),
  user_id     uuid not null references usuarios(id) on delete cascade,
  expira_em   timestamptz not null
);
-- update_id já processados (o Telegram reenvia). Limpeza dos com mais de 2 dias, a cada aviso.
create table telegram_avisos (
  update_id   bigint primary key,
  criado_em   timestamptz not null default now()
);
-- PDF esperando senha (um por conversa).
create table telegram_pendencias (
  chat_id     bigint primary key,
  file_id     text not null,
  nome        text not null,
  texto       text not null default '',  -- legenda da mensagem original
  expira_em   timestamptz not null
);
-- De onde veio cada mensagem do assistente e, do Telegram, como refazê-la noutra conta
-- ({ texto, arquivo: { file_id, tipo, nome } }; nunca o conteúdo do arquivo).
alter table mensagens add column origem text not null default 'app' check (origem in ('app', 'telegram'));
alter table mensagens add column telegram jsonb;
```

Gatilho `avisar_mudanca` só em `telegram_vinculos`, para a tela de conexão atualizar sozinha. Nas outras tabelas não há gatilho. As mensagens do assistente continuam sem ele (decisão do design do assistente). **Ressalva:** a tela do Assistente só vê as mensagens que chegaram pelo Telegram quando relê a conversa (ao abrir a página ou ao voltar o foco para a aba).

### Módulos do servidor

- **`api/src/compartilhado/categorias-prontas.js`:** os dados das prontas (id, rótulo, cor, ícone e palavras, por espaço e tipo). O `src/lib/categorias.js` passa a importar daqui, sem mudar o comportamento (os testes atuais de `categorias.test.js` têm de continuar passando).
- **`api/src/compartilhado/meses.js`:** `MESES`, `nomeContainer(chave)`, `chaveDoNome(nome)` e `chaveDoIso(iso)`, movidos de `src/lib/datas.js`, que reexporta.
- **`api/src/categorias-conta.js`:** `categoriasParaIa(pool, userId)` → `{ saida: [{id, rotulo}], entrada: [...] }`, com as visíveis da conta (prontas com ajustes, menos as escondidas, mais as criadas), no espaço de `usuarios.tipo`.
- **`api/src/assistente/nucleo.js`** (sai de `rotas/assistente.js`): `responder({ pool, config, log, userId, texto, imagens, textoAnexo, anexos, origem })` → `{ conversaId, mensagens, substituida }`. É o que a rota `POST /api/assistente/mensagens` faz hoje: histórico, laço de ferramentas, gravação. As categorias passam a vir de `categoriasParaIa`, e o campo `categorias` do pedido do app passa a ser ignorado (aceito por compatibilidade).
- **`api/src/assistente/lancar.js`:** `lancarProposta({ pool, userId, mensagemId, itens? })` → `{ lancados, meses }`. Numa transação, com `select … for update` na mensagem: confere que a proposta está `aberta`. Usa os `itens` enviados (app) ou os da proposta, só os `marcado`. Acha ou cria o mês de cada item pelo nome, no espaço da conta, e insere as transações (status: data futura → `pendente`, senão o do item). Registra uma linha de atividade por mês ("Lançado pelo assistente" e, se veio do Telegram, "pelo Telegram"). Marca a proposta `lancada` com os itens finais e `lancados`. Proposta não aberta → erro `proposta_fechada`.
- **`api/src/assistente/repetidos.js`:** `marcarRepetidos(pool, userId, itens)` desmarca itens com lançamento igual (mesmo tipo, data e valor, diferença < 0,005) no espaço da conta. Usado quando a proposta nasce, nas duas portas. O cartão do app continua conferindo de novo ao abrir, como hoje.
- **`api/src/telegram/api.js`:** cliente mínimo do Bot API: `enviar`, `editar`, `responderBotao`, `apagarMensagem`, `digitando`, `baixarArquivo(file_id)` → `Buffer` e `definirWebhook`. Usa `fetch`, com tempo limite e sem logar o token.
- **`api/src/telegram/robo.js`:** trata cada aviso: comando, texto, foto, documento, voz/áudio e botão. Monta o resumo e os botões, e faz a ponte com `nucleo.responder` e `lancarProposta`.
- **`api/src/telegram/pdf.js`:** `textoDoPdf(buffer, senha?)` → `{ texto, paginas }` com `pdfjs-dist/legacy`. Erros: `SenhaPdf` (com `errada`) e `PdfSemTexto`.
- **`api/src/voz.js`:** `transcrever(config, buffer, nomeArquivo)` → texto, via `POST /v1/stt` (multipart com `FormData`/`Blob` nativos do Node). O áudio é limitado a 5 minutos (`voice.duration`).

### Rotas

| Rota | O que faz |
|---|---|
| `POST /api/telegram/webhook` | Sem sessão. Compara `X-Telegram-Bot-Api-Secret-Token` com `TELEGRAM_SEGREDO` em tempo constante (senão 401). Registra o `update_id`; se já existia, responde 200 e para. Responde `200 {}` **antes** de processar e só então chama `robo.tratar(aviso)` em segundo plano (`setImmediate`). Qualquer erro vira log (sem conteúdo) e, quando possível, "Não consegui agora, tente de novo" no Telegram. Limite: 60 mensagens por hora por conversa, contado no banco. |
| `POST /api/telegram/vinculo` | Autenticada. Gera um código (24 caracteres aleatórios, 10 minutos) e devolve `{ link }`. Apaga os códigos vencidos da conta. |
| `GET /api/telegram/vinculo` | Autenticada. `{ ligado: bool, conectado: { nome } \| null, robo }`. `ligado` = há token no servidor. |
| `DELETE /api/telegram/vinculo` | Autenticada. Desvincula e avisa no Telegram ("Desconectado"). |
| `POST /api/assistente/propostas/:id/lancar` | Autenticada. Corpo `{ itens }` (os do cartão, editados). Chama `lancarProposta`. Substitui o `importarTransacoes + PATCH lancada` do app. O `PATCH` continua só para `descartada`. |

O webhook é registrado na subida da API (`definirWebhook` com `https://<DOMINIO>/api/telegram/webhook`, o segredo e `allowed_updates: ["message", "callback_query"]`), se houver token. Várias réplicas registrando o mesmo endereço não é problema.

### O robô

- **Vinculação:** `/start <código>` válido → grava o vínculo (substitui um vínculo anterior da conta ou da conversa), apaga o código e responde "Pronto, <nome>! Mande uma foto, PDF, áudio ou texto e eu preparo os lançamentos." Código inválido ou vencido → "Link vencido. Gere outro no app: Assistente IA → Conectar Telegram."
- **Conversa não vinculada:** qualquer mensagem → "Conecte pelo app: Assistente IA → Conectar Telegram."
- **Texto:** se há PDF esperando senha, a mensagem é a senha (ver acima). Senão, vai para `responder({ texto, origem: 'telegram' })`.
- **Foto:** baixa o maior tamanho e manda como `data:image/jpeg;base64,…`, com a legenda como texto. Várias fotos juntas (álbum) chegam como avisos separados e viram mensagens separadas, o que é aceito.
- **Documento:** PDF → `textoDoPdf`; imagem → como foto; CSV/TXT → texto; OFX → "OFX se importa de graça no app em Transações → Importar extrato"; outro tipo → "Mande foto, PDF, CSV ou áudio."
- **Voz ou áudio:** `transcrever` → texto → `responder`. A resposta começa com a transcrição em itálico: "🎤 *gastei 45 no mercado*".
- **Enquanto processa:** `digitando` a cada 4 segundos.
- **Resposta sem proposta:** o texto da IA.
- **Resposta com proposta:** o texto da IA, uma linha em branco e o resumo (HTML do Telegram, com o texto escapado):
  `<b>32 lançamentos</b> · − R$ 3.245,10 · + R$ 0,00` · `18/11 a 17/12` · até 5 linhas `Descrição · R$ valor · Categoria` · `… e mais 27` · `3 parecem já lançados e ficaram de fora.` Os botões são `✅ Lançar 29` (ou `✅ Lançar`, com 1 item), `❌ Descartar` e `✏️ Revisar no app`. Sem item marcado, não há botão ✅, e a mensagem explica.
- **Botões:** `callback_data` = `l:<id da mensagem>` ou `d:<id>`. A conversa precisa ser a vinculada à dona da mensagem. ✅ → `lancarProposta`, edita a mensagem para "✅ Lançado: N lançamentos" e tira os botões. ❌ → marca `descartada` e edita para "Descartado". Cartão já fechado → `responderBotao` com "Este cartão já foi lançado/descartado/corrigido" e tira os botões.

### App

- **Assistente IA:** botão "Conectar Telegram" no cabeçalho, ao lado de "Nova conversa".
  - Ao tocar, abre uma janela com o link (abre o Telegram) e "Esperando você abrir o link…". A janela consulta `GET /api/telegram/vinculo` a cada 3 segundos, até conectar ou vencer.
  - Conectado, mostra "Telegram: @nome" e "Desconectar".
  - Sem token no servidor, a janela mostra "O Telegram não está ligado no servidor" e o passo a passo de configuração.
- **Mensagens que vieram do Telegram** ganham um selo pequeno "Telegram". A página relê a conversa ao ganhar foco (`visibilitychange`/`focus`), além de ao abrir.
- **"Lançar" do cartão:** passa a chamar `POST /api/assistente/propostas/:id/lancar` e, em seguida, `recarregar()`. Sai o caminho `importarTransacoes + PATCH`. A demonstração não é afetada, porque o assistente fica desligado nela.
- **Ajuda:** um tópico "Telegram".

### Passo a passo

**Uma vez, pelo dono do servidor** (vai para o README):
1. No Telegram, abrir **@BotFather** → `/newbot` → escolher um nome ("Kelmor Finanças") e um usuário terminado em `bot` (ex.: `kelmorfinancas_bot`). O BotFather responde com o **token**.
2. No servidor: pôr `TELEGRAM_BOT_TOKEN=<token>` no `api/.env` (o `TELEGRAM_SEGREDO` é gerado por `npm run criar-env` ou com `openssl rand -hex 32`; opcional: `XAI_LIMITE_MENSAL_USD`) e publicar.

**Cada pessoa** (vai para a janela de conexão e para a Ajuda, em linguagem simples):
1. No app: Assistente IA → Conectar Telegram → "Abrir o Telegram" → tocar em **Começar**.
2. Pronto: mande foto, PDF, áudio ou texto para o robô. Quem tem conta pessoal e de empresa repete o passo 1 na outra conta.

## Decisões tomadas por mim (dá para mudar)

- O app e o Telegram usam a mesma conversa.
- O botão Lançar do app passa a usar a nova rota do servidor (um caminho só, e atômico).
- O servidor calcula as categorias para a IA também no app; o campo `categorias` do app é ignorado.
- O resumo mostra até 5 itens.
- Repetidos ficam desmarcados já ao nascer a proposta, nas duas portas.
- PDF com senha é aceito, e a mensagem com a senha é apagada; PDF escaneado pelo Telegram pede foto.
- Áudio de até 5 minutos.
- 60 mensagens por hora por conversa.
- O link de conexão vale 10 minutos.
- O webhook é registrado na subida da API.
- A tela do Assistente vê mensagens do Telegram ao abrir ou ao voltar o foco, não em tempo real.
- **Limite mensal de IA por conta:** padrão de US$ 3, configurável e contando app + Telegram + extrato + voz. Fila de no máximo 2 PDFs por réplica.
- **Duas contas no mesmo Telegram:** conta ativa = a última usada, com botão "Trocar" que refaz a mensagem na outra conta; até 5 contas por conversa.
- **Álbum de fotos** (várias páginas de uma fatura): cada foto vira uma mensagem e um cartão. Juntar fotos exigiria segurar avisos entre réplicas. Para fatura longa, o robô sugere mandar o PDF.
- **Imagem mandada como arquivo, acima de 4 MB:** o servidor não reduz imagens (sem canvas), então o robô pede para mandar como foto, que o Telegram já comprime.
- **Se o robô não conseguir apagar a mensagem com a senha**, ele avisa "Apague a mensagem com a senha" e segue lendo o PDF.

## Fica para quem constrói

- Textos exatos do robô e da janela de conexão, no tom do app.
- Formato dos números no resumo (`R$ 1.234,56`, com `Intl.NumberFormat('pt-BR')`).
- Limpeza das tabelas auxiliares (avisos com mais de 2 dias, códigos e pendências vencidos): pode ser feita a cada aviso.
- **Testes** (`node --test`, padrão do projeto):
  - `categoriasParaIa`, `chaveDoNome` e `nomeContainer` (mesmos casos da tela);
  - `lancarProposta`: mês novo e existente, proposta fechada, status pela data, só os marcados;
  - `marcarRepetidos`;
  - o resumo do robô (formatação, "e mais N", repetidos, escape de HTML);
  - o webhook: segredo errado → 401, `update_id` repetido ignorado, conversa não vinculada, botão de cartão fechado;
  - `textoDoPdf`: com e sem senha (um PDF pequeno gerado no teste ou guardado em `api/test/fixtures`).
  - Fazer cedo um teste real do STT com um áudio OGG/Opus.

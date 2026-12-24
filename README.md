# 💰 Controle Financeiro

Aplicação web para acompanhar receitas, despesas e contas a pagar, com contas separadas para a **vida pessoal** e para a **empresa**. Roda num servidor próprio: o back-end (PostgreSQL + API em Node) em Docker e o front (React) entregue pelo nginx, com HTTPS. Cada `git push` na `main` publica sozinho.

## 🚀 Funcionalidades

- **Conta pessoal ou de empresa:** cada conta tem um tipo, e o login já abre o espaço dela, com categorias e relatórios próprios. Para cuidar dos dois, use uma conta de cada tipo.
- **Visão geral do mês:** saldo disponível, receitas, despesas e contas a pagar; fluxo de caixa acumulado; gráfico "Para onde vai seu dinheiro?" por categoria; projeção do fim do mês; equilíbrio pela regra 50-30-20; últimos lançamentos.
- **Transações:** lista agrupada por dia, com filtros por tipo, categoria e busca. Cada lançamento tem data, categoria (sugerida pela descrição) e situação: pago ou pendente.
- **Assistente IA:** um chat com o Grok (xAI). Escreva ("gastei 45 no mercado", "vendi 150 no pix"), mande foto de nota ou comprovante, PDF ou CSV de extrato, e ele propõe os lançamentos num cartão para conferir: dá para editar, corrigir pelo chat e marcar/desmarcar. Nada é gravado antes de tocar em "Lançar". As conversas ficam no banco (só o texto; fotos e PDFs não são guardados). Pronto para, no futuro, virar consultor: novas ferramentas de leitura entram em `backend/src/rotas/assistente.js`.
- **Contas pendentes:** contam no "A pagar" e no saldo previsto, mas não no saldo. O sino avisa o que vence nos próximos dias.
- **Repetir nos próximos meses:** lança aluguel, salário ou assinaturas de uma vez. As cópias futuras entram como pendentes.
- **Abatimentos e histórico** de atividades de cada mês.
- **Assistente no Telegram:** um robô para todos os usuários. Cada pessoa conecta o próprio Telegram à própria conta (quem tem conta pessoal e de empresa conecta as duas e troca pelo robô) e manda foto, PDF da fatura (até com senha), áudio ou texto; o robô responde com um resumo e os botões ✅ Lançar / ❌ Descartar / ✏️ Revisar no app. Usa o mesmo assistente e a mesma conversa do app. Há um limite mensal de custo de IA por conta (`XAI_LIMITE_MENSAL_USD`, padrão US$ 3), porque todos usam a chave da xAI do servidor.
- **Tarefas:** quadros no estilo Trello, por conta: vários quadros, colunas (criar, renomear, apagar e reordenar arrastando) e cartões com título, descrição, prazo e etiqueta de cor, arrastáveis entre colunas no mouse, no dedo (segurando) e no teclado ([@dnd-kit](https://dndkit.com)).
- **Agenda:** calendário do mês com compromissos (hora, local, repetir toda semana/mês/ano e lembrete 15 min, 1 hora ou 1 dia antes) e, sozinhos, os lançamentos com data: contas a pagar, receitas previstas e o que já foi pago. "Adicionar rápido" entende frases como "Dentista sexta 14h".
- **Limite de gastos:** quanto gastar em cada categoria, valendo de um mês em diante (ou só nele). As barras somam as despesas conforme entram, com o previsto (pendente) à parte, a marca de hoje e o ritmo do mês contra o limite. Avisa quando uma categoria chega a 80% e quando passa do limite.
- **Projeções:** ritmo de gastos do mês e estimativa dos próximos 6 meses.
- **Relatórios:** 6 meses, 12 meses ou tudo; entradas e saídas, resultado mensal, saldo acumulado, categorias, maiores despesas e exportação em CSV.
- **Módulos da empresa** (só na conta de empresa):
  - **Lojas:** lucro ou prejuízo por loja, cidade e mês, despesas próprias ou divididas, lojas no vermelho com o que pesa e o que fazer, fechamento do mês em PDF (pela impressão).
  - **DRE e ponto de equilíbrio:** saem das categorias já usadas, da empresa toda ou de cada loja.
  - **Fluxo de caixa:** o que entrou e saiu e a previsão dos próximos 6 meses, com o ajuste necessário ou a sobra.
  - **Vendas:** à mão, por planilha CSV ou direto de qualquer PDV que chame uma API ([guia](docs/integrar-pdv.md)).
  - **Equipe e clientes:** comissões, metas, bônus, ranking, 13º e folha para imprimir; histórico de compras.
- **Tema escuro e claro**, no menu da conta. Busca de páginas e lançamentos com Ctrl K.
- Atualização em tempo real entre abas e aparelhos.

## 🛠️ Tecnologias

- **Front:** [React](https://react.dev) 19 + [Vite](https://vite.dev) + [Tailwind CSS](https://tailwindcss.com) 4
- **API:** [Fastify](https://fastify.dev) 5 (Node 24), sessão em cookie `httpOnly` guardada no banco, senhas com bcrypt
- **Banco:** [PostgreSQL](https://www.postgresql.org) 17
- **Tempo real:** Server-Sent Events + `LISTEN/NOTIFY` do Postgres
- **Servidor:** Ubuntu com [nginx](https://nginx.org) (front + proxy da API), [certbot](https://certbot.eff.org) (HTTPS grátis da Let's Encrypt) e Docker Compose (banco + API)
- **Publicação:** GitHub Actions → `deploy/atualizar.sh` no servidor
- Gráficos em SVG feitos à mão, como componentes React (sem biblioteca)

## 🧭 Como as peças se ligam

```
navegador ──HTTPS──► nginx ──┬── front (arquivos do build, em /var/www)
                             └── /api ──► API ──► PostgreSQL
                                          └─ Docker ─┘
```

Tudo fica no mesmo endereço: o nginx entrega o site e repassa o que começa com `/api` para os containers da API. Por isso o cookie de sessão funciona em qualquer navegador, inclusive no Safari e no iPhone, sem CORS. O front **não** roda em Docker: ele é só um punhado de arquivos que o nginx entrega.

> Todas as rotas da API: [`API.md`](API.md).

## ▶️ Como rodar no seu computador

Precisa do [Docker](https://docs.docker.com/get-docker/) com Compose e do [Node.js](https://nodejs.org) 22 ou mais novo.

O projeto tem duas pastas:

- **`frontend/`**: a tela (React). Deu erro na tela, no botão, no visual? É aqui.
- **`backend/`**: a API, o banco, o Docker, o `.env` e os comandos de conta. Deu erro ao salvar, no login, na IA, no Telegram? É aqui.

**Back-end** (num terminal):

```bash
cd backend
npm run criar-env                               # 1. gera o backend/.env com senhas aleatórias
docker compose up -d --build                    # 2. sobe banco + API
docker compose exec api npm run criar-usuario   # 3. cria a sua conta
```

**Front** (em outro terminal):

```bash
cd frontend
npm install     # só na primeira vez
npm run dev
```

Depois abra **http://localhost:5173** e entre com o e-mail e a senha que você cadastrou. O Vite repassa `/api` para a API em `localhost:3000`.

Os comandos `docker compose` abaixo rodam todos de dentro da pasta `backend/`:

- O app **não tem tela de cadastro**. As contas são criadas só pelo comando do passo 3, que pergunta e-mail, nome, tipo e senha (mínimo de 8 caracteres). Também aceita `--email`, `--nome` e `--tipo` direto na linha.
- **Tipo da conta:** toda conta é `pessoal` ou `empresa` (o banco não aceita conta sem tipo), e o login abre direto o espaço dela. Para ter os dois, crie uma conta de cada tipo, com e-mails diferentes.
- **Trocar a senha:** `docker compose exec api npm run criar-usuario -- --email voce@exemplo.com --trocar-senha`
- **Trocar o tipo** (os lançamentos vão junto): `docker compose exec api npm run criar-usuario -- --email voce@exemplo.com --trocar-tipo --tipo empresa`
- **Ver os logs da API:** `docker compose logs -f api`
- **Parar:** `docker compose down`. Os dados ficam no volume `dados` e voltam na próxima subida. `docker compose down -v` **apaga o banco**.
- **Editar a API com recarga automática:** `docker compose up -d db`, depois `npm install` (só na primeira vez) e `npm run dev`, no lugar do passo 2.

O banco (porta 5433) e a API (porta 3000) ficam abertos só no seu computador (`127.0.0.1`), nunca na rede.

## 🌐 Publicar

> Passo a passo do deploy na mão: [`DEPLOY.md`](DEPLOY.md).

### No dia a dia

```bash
git push            # na main: o GitHub Actions publica sozinho (veja a aba Actions)
ssh financeiro /srv/controle-financeiro/deploy/atualizar.sh    # ou, do seu computador, na hora
```

Os dois rodam o [`deploy/atualizar.sh`](deploy/atualizar.sh) no servidor, que:
1. baixa a `main` do GitHub (`git pull`);
2. gera o front (`npm run build`) com a memória do Node limitada a `BUILD_MEMORIA_MB` (padrão 384 MB, no `backend/.env`), para o build não tomar a memória do banco e da API. Se o build falhar, nada do que está no ar muda;
3. sobe o back-end (`docker compose up -d --build`, com as migrações do banco);
4. publica o front em `/var/www/controle-financeiro`;
5. confere o certificado HTTPS (na primeira vez, pede um);
6. monta a configuração do nginx a partir do [`deploy/nginx.conf`](deploy/nginx.conf) e recarrega o nginx;
7. confere se `https://SEU-DOMINIO/api/saude` responde.

O banco e os certificados não são apagados em nenhuma publicação.

### Preparar um servidor novo (uma vez)

1. **Servidor:** Ubuntu, de preferência com **IP fixo** (na AWS, um *Elastic IP*: sem ele o IP muda se a máquina for desligada).
2. **Firewall** (na AWS, o Security Group): portas **80** e **443** para todos; **22** só para o seu IP.
3. **DNS:** no site onde você comprou o domínio, crie um registro **A** apontando para o IP do servidor (e outro para o `www`, se quiser).
4. **Programas:**
   ```bash
   sudo apt install docker.io docker-compose-v2 docker-buildx nginx certbot git
   sudo usermod -aG docker $USER      # depois saia e entre de novo no SSH
   ```
   E o [Node.js](https://nodejs.org) 22 ou mais novo, só para gerar o build do front. Em máquinas com 1 GB de RAM, crie também uma swap de 1 GB.
5. **Código e configuração:**
   ```bash
   sudo mkdir -p /srv/controle-financeiro && sudo chown $USER: /srv/controle-financeiro
   git clone https://github.com/Filipinas0990/Controle-financeiro.git /srv/controle-financeiro
   cd /srv/controle-financeiro/api && cp .env.example .env && nano .env
   ```
   No `.env`, preencha as senhas (`openssl rand -hex 24` e `openssl rand -hex 32`) e as linhas do servidor:
   ```
   DOMINIO=financeiro.seudominio.com.br
   DOMINIOS_EXTRAS=                 # ex.: www.seudominio.com.br (opcional)
   API_REPLICAS=1
   LETSENCRYPT_ACEITO=sim           # aceita os termos da Let's Encrypt para o certificado grátis
   ```
6. **Primeira publicação e sua conta:**
   ```bash
   /srv/controle-financeiro/deploy/atualizar.sh
   cd /srv/controle-financeiro/backend && docker compose exec api npm run criar-usuario
   ```

### Publicação automática (GitHub Actions)

O [`publicar.yml`](.github/workflows/publicar.yml) entra no servidor com uma chave SSH própria, que só tem permissão para rodar o `atualizar.sh`. Sem o segredo `SERVIDOR_CHAVE_SSH` no GitHub, ele não faz nada.

Para ligar (uma vez):

1. Crie a chave: `ssh-keygen -t ed25519 -N "" -f ~/.ssh/financeiro-publicar`
2. No servidor, autorize a chave **só** para publicar. Acrescente ao `~/.ssh/authorized_keys` a linha:
   ```
   restrict,command="/srv/controle-financeiro/deploy/atualizar.sh" <conteúdo do financeiro-publicar.pub>
   ```
3. Cadastre a chave privada no GitHub e apague a cópia local:
   ```bash
   gh secret set SERVIDOR_CHAVE_SSH -R Filipinas0990/Controle-financeiro < ~/.ssh/financeiro-publicar
   rm ~/.ssh/financeiro-publicar
   ```
4. Se o servidor mudar de domínio ou de máquina, ajuste `SERVIDOR` e `SERVIDOR_HOST_KEY` no `publicar.yml`. A host key sai de `cat /etc/ssh/ssh_host_ed25519_key.pub` no servidor.

### Ligar o robô do Telegram (uma vez, pelo dono do servidor)

1. No Telegram, abra **@BotFather** → `/newbot` → escolha um nome (ex.: "Kelmor Finanças") e um usuário terminado em `bot` (ex.: `kelmorfinancas_bot`). O BotFather responde com o **token**.
2. No servidor, no `backend/.env`: `TELEGRAM_BOT_TOKEN=<token>` e `TELEGRAM_SEGREDO=<openssl rand -hex 32>` (o `DOMINIO` já existe). Opcional: `XAI_LIMITE_MENSAL_USD` (padrão 3; 0 = sem limite).
3. Publique. Na subida, a API registra o webhook (`https://DOMINIO/api/telegram/webhook`) no Telegram.

Depois, **cada pessoa** conecta a própria conta pelo app: **Assistente IA → Telegram → Abrir o Telegram → Começar**.

### Mais capacidade

Mude `API_REPLICAS` no `backend/.env` do servidor (ex.: `3`) e publique. O balanceador do Docker (porta fixa `API_PORTA`, padrão 3000) divide os pedidos entre elas, e o nginx do servidor só conversa com ele. A API não guarda estado em memória (a sessão vai no cookie e o tempo real passa pelo Postgres). Cada réplica abre até `PG_POOL_MAX` conexões (padrão 10): mantenha `réplicas × PG_POOL_MAX` abaixo do limite do Postgres (100).

## 🗂️ Estrutura

```
deploy/
├── atualizar.sh          publica a main no servidor (git, Docker, build, certbot, nginx)
└── nginx.conf            modelo do nginx: front, /api, HTTPS e cabeçalhos de segurança
.github/workflows/
└── publicar.yml          roda o atualizar.sh no servidor a cada push na main
backend/                  todo o back-end: API, banco e Docker
├── Dockerfile            imagem da API (Node 24, usuário sem privilégios)
├── docker-compose.yml    banco + API + balanceador entre réplicas (portas só no 127.0.0.1)
├── .env.example          modelo de configuração (npm run criar-env gera o backend/.env)
├── scripts/criar-env.js  gera o .env com senhas aleatórias
├── migracoes/            SQL versionado: tabelas, índices e gatilhos de aviso
└── src/
    ├── servidor.js         sobe, migra, escuta e desliga com calma (SIGTERM)
    ├── app.js              Fastify: cookie, sessão, limite de tentativas, erros
    ├── rotas/              auth, meses, transacoes (+ abater), limites, compromissos, logs, eventos (SSE), saude, extratos, assistente
    ├── ia.js               pedido ao Grok (xAI) e regras de leitura, usados por extratos e assistente
    ├── assistente/         núcleo do assistente (app e Telegram), lançar proposta, repetidos
    ├── telegram/           cliente do Bot API, robô, resumo com botões, PDF no servidor
    ├── compartilhado/      categorias prontas, nomes de mês e contas da empresa (a tela também importa)
    ├── uso-ia.js · voz.js  limite mensal de IA por conta · transcrição de áudio
    ├── eventos.js          LISTEN no Postgres → SSE para as abas de cada usuário
    ├── migrar.js           aplica as migrações (com trava, seguro com várias cópias)
    └── cli/                criar-usuario e migrar
frontend/                 toda a tela (React + Vite)
├── index.html          página única; o React monta tudo dentro dela
├── vite.config.js      build, @compartilhado (vem do backend/) e /api → API local
└── src/
    ├── main.jsx            ponto de entrada: carrega o CSS e monta o <App />
    ├── App.jsx             sessão, rotas (#/visao-geral, #/transacoes…), carregando e erro
    ├── estilos/
    │   ├── app.css           Tailwind + tema (cores, fontes, espaçamentos, sombras)
    │   └── classes.js        receitas de classes reutilizadas (botões, cards, campos…)
    ├── lib/                lógica sem React
    │   ├── api.js            fetch para /api, erros e sessão expirada
    │   ├── armazenamento.js  API ou memória (modo demonstração), mesma interface
    │   ├── carga.js · db.js  leitura e escrita dos dados
    │   ├── sessao.js         login (abre o espaço do tipo da conta), logout e demonstração
    │   ├── tempo-real.js     EventSource em /api/eventos
    │   ├── estado.js         estado global + avisos de mudança
    │   ├── calculos.js       saldo, resumos, pendentes, regra 50-30-20
    │   ├── assistente.js     chat do Assistente IA: conversa, preparo dos anexos, lançar proposta
    │   └── datas.js · categorias.js · formato.js · acoes.js · modais.js · toasts.js · demo.js · erros.js · loja.js
    ├── hooks/              useEstado, useRota, useLargura, useLoja, useEntrada
    ├── componentes/        peças comuns: Icone, Kpi, LinhaTransacao, BarraContexto…
    ├── moldura/            menu lateral, topo, sino e menu do usuário
    ├── graficos/           Grafico, GraficoLinhas, Rosca, BarrasHorizontais, Dica…
    ├── modais/             uma janela por arquivo + CamadaModais
    └── paginas/            Login e uma pasta por página (um card por arquivo)
```

O estado fica num objeto simples (`frontend/src/lib/estado.js`). Quem muda chama `avisarMudanca()`, e os componentes leem com o hook `useEstado()`, que usa o `useSyncExternalStore` do React para redesenhar a tela.

## 🔒 Segurança

- Senhas com bcrypt. O login tem limite de 10 tentativas a cada 15 minutos e demora o mesmo tempo com ou sem conta existente.
- A sessão fica num cookie `httpOnly`, `Secure` e `SameSite=Lax`, que o JavaScript da página não lê. Cai após 7 dias sem uso ou 30 no total, e dá para derrubar em Ajustes → Segurança ([como funciona](docs/seguranca/SESSAO.md)).
- A API responde com `Cache-Control: no-store`, para que nenhum cache no caminho guarde dados de uma conta.
- Cada registro pertence a um usuário. As chaves estrangeiras compostas `(id, user_id)` impedem, no próprio banco, ligar dados de contas diferentes, e a `(user_id, contexto)` mantém cada mês no espaço do tipo da conta.
- No servidor, o banco e a API não ficam expostos: só o nginx abre porta (80 e 443). Banco e API escutam apenas no `127.0.0.1`.

## 📚 Aprendizados

- Migração de JavaScript puro para React, mantendo a lógica separada da interface
- Estado global com `useSyncExternalStore`, sem biblioteca
- Do Firebase para o Supabase, e do Supabase para uma API própria com PostgreSQL
- Tempo real com SSE + `LISTEN/NOTIFY`, funcionando com várias cópias da API
- Publicação automática a cada `git push`, com nginx, certbot e Docker no mesmo servidor
- Tailwind com tema próprio no lugar do CSS escrito à mão
- Gráficos acessíveis em SVG
- Organização do código em módulos

## 📌 Melhorias futuras

- 🎯 Orçamento por categoria
- 📥 Importar extrato bancário (OFX/CSV)
- 🌙 Tema escuro
- 💾 Backup automático do banco (`pg_dump` agendado)

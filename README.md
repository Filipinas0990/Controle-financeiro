# 💰 Controle Financeiro

Aplicação web para acompanhar receitas, despesas e contas a pagar, com espaços separados para a **vida pessoal** e para a **empresa**. O back-end (PostgreSQL + API em Node) roda em Docker; o front (React) fica na Vercel.

## 🚀 Funcionalidades

- **Pessoal ou Empresa já no login:** você escolhe o espaço antes de entrar. Dá para trocar depois pelo menu lateral.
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

- **Front:** [React](https://react.dev) 19 + [Vite](https://vite.dev) + [Tailwind CSS](https://tailwindcss.com) 4, hospedado na [Vercel](https://vercel.com)
- **API:** [Fastify](https://fastify.dev) 5 (Node 24), sessão em cookie JWT `httpOnly`, senhas com bcrypt
- **Banco:** [PostgreSQL](https://www.postgresql.org) 17
- **Tempo real:** Server-Sent Events + `LISTEN/NOTIFY` do Postgres
- **Infra do back-end:** Docker Compose, com o [Caddy](https://caddyserver.com) na frente da API em produção (HTTPS automático)
- Gráficos em SVG feitos à mão, como componentes React (sem biblioteca)

## 🧭 Como as peças se ligam

```
navegador ──► Vercel (front) ──/api──► servidor: Caddy (HTTPS) ──► API ──► PostgreSQL
                                                 └─────────── Docker ───────────┘
```

O navegador só conversa com a Vercel. O `vercel.json` repassa tudo o que começa com `/api` para o servidor. Para o navegador, front e API ficam no mesmo endereço, por isso o cookie de sessão funciona em qualquer navegador, inclusive no Safari e no iPhone, sem CORS.

## ▶️ Como rodar no seu computador

Precisa do [Docker](https://docs.docker.com/get-docker/) com Compose e do [Node.js](https://nodejs.org) 22 ou mais novo.

O projeto tem duas partes. Tudo o que é do back-end (Docker, `.env`, comandos de conta) fica **dentro da pasta `api/`**. Na raiz fica só o front.

**Back-end** (num terminal, na pasta `api/`):

```bash
cd api
npm run criar-env                               # 1. gera o api/.env com senhas aleatórias
docker compose up -d --build                    # 2. sobe banco + API
docker compose exec api npm run criar-usuario   # 3. cria a sua conta
```

**Front** (em outro terminal, na raiz do projeto):

```bash
npm install     # só na primeira vez
npm run dev
```

Depois abra **http://localhost:5173** e entre com o e-mail e a senha que você cadastrou. O Vite repassa `/api` para a API em `localhost:3000`.

Os comandos `docker compose` abaixo rodam todos de dentro da pasta `api/`:

- O app **não tem tela de cadastro**. As contas são criadas só pelo comando do passo 3, que pergunta e-mail, nome e senha (mínimo de 8 caracteres). Também aceita `--email` e `--nome` direto na linha.
- **Trocar a senha:** `docker compose exec api npm run criar-usuario -- --email voce@exemplo.com --trocar-senha`
- **Ver os logs da API:** `docker compose logs -f api`
- **Parar:** `docker compose down`. Os dados ficam no volume `dados` e voltam na próxima subida. `docker compose down -v` **apaga o banco**.
- **Editar a API com recarga automática:** `docker compose up -d db`, depois `npm install` (só na primeira vez) e `npm run dev`, no lugar do passo 2.

O banco (porta 5433) e a API (porta 3000) ficam abertos só no seu computador (`127.0.0.1`), nunca na rede.

## 🌐 Publicar

### 1. Back-end no servidor (Docker)

No servidor, o mesmo `api/docker-compose.yml` liga também o Caddy. Ele pede e renova sozinho um certificado HTTPS gratuito, e só ele fica exposto para a internet. O servidor recebe **só a pasta `api/`**: o front não vai para lá.

1. No servidor (Ubuntu): `sudo apt install docker.io docker-compose-v2 docker-buildx` e `sudo usermod -aG docker $USER`. Entre de novo no SSH para valer.
2. Libere as portas **80** e **443** no firewall (na AWS, o Security Group). Deixe a **22** só para o seu IP.
3. Envie a pasta `api/`, sem `node_modules` e sem o seu `.env` local:
   ```bash
   rsync -az --delete --exclude node_modules --exclude .env \
     -e "ssh -i ~/.ssh/SUA-CHAVE.pem" api/ ubuntu@IP-DO-SERVIDOR:controle-financeiro/
   ```
4. No servidor, crie o `.env` a partir do `.env.example`, com senhas novas (`openssl rand -hex 24` e `openssl rand -hex 32`) e as linhas do servidor:
   ```
   COMPOSE_PROFILES=producao
   DOMINIO=api.seudominio.com.br
   API_PORTA=3000-3009
   ```
   Sem domínio próprio, use o endereço gratuito do [sslip.io](https://sslip.io), trocando os pontos do IP por traços: o IP `3.21.40.248` vira `3-21-40-248.sslip.io`.
5. `docker compose up -d --build` e depois `docker compose exec api npm run criar-usuario`.

Para conferir: `https://SEU-DOMINIO/api/saude` deve responder `{"ok":true,...}`.

**Atualizar depois de mudar a API:** repita o `rsync` do passo 3 e rode `docker compose up -d --build` no servidor. O banco e os certificados ficam em volumes e não são apagados. Para liberar disco depois do build: `docker builder prune -af`.

**Mais capacidade:** `docker compose up -d --scale api=3`. A API não guarda estado em memória (a sessão vai no cookie e o tempo real passa pelo Postgres), e o Caddy divide os pedidos entre as cópias. Cada cópia abre até `PG_POOL_MAX` conexões (padrão 10): mantenha `cópias × PG_POOL_MAX` abaixo do limite do Postgres (100).

Em máquinas com 1 GB de RAM, crie uma swap de 1 GB antes do primeiro build.

### 2. Front na Vercel

1. Se o servidor mudou, troque o endereço em `destination` no [`vercel.json`](vercel.json).
2. Na Vercel, importe o repositório (**Add New → Project**). O `vercel.json` já diz tudo: Vite, `npm run build` e a pasta `dist`. Não precisa de variável de ambiente.
   Sem GitHub, dá para publicar pelo terminal: `npx vercel` (prévia) e `npx vercel --prod` (produção).
3. Abra o endereço que a Vercel der (`https://seu-projeto.vercel.app`) e entre.

Cada `git push` publica uma versão nova do front sozinho.

## 🗂️ Estrutura

```
vercel.json               build do front, repasse de /api e cabeçalhos de segurança
api/                      todo o back-end (é a única pasta que vai para o servidor)
├── Dockerfile            imagem da API (Node 24, usuário sem privilégios)
├── docker-compose.yml    banco + API; no servidor, também o Caddy (HTTPS, rodízio, só /api)
├── .env.example          modelo de configuração (npm run criar-env gera o api/.env)
├── scripts/criar-env.js  gera o .env com senhas aleatórias
├── migracoes/            SQL versionado: tabelas, índices e gatilhos de aviso
└── src/
    ├── servidor.js         sobe, migra, escuta e desliga com calma (SIGTERM)
    ├── app.js              Fastify: cookie, JWT, limite de tentativas, erros
    ├── rotas/              auth, meses, transacoes (+ abater), logs, eventos (SSE), saude
    ├── eventos.js          LISTEN no Postgres → SSE para as abas de cada usuário
    ├── migrar.js           aplica as migrações (com trava, seguro com várias cópias)
    └── cli/                criar-usuario e migrar
src/
├── main.jsx            ponto de entrada: carrega o CSS e monta o <App />
├── App.jsx             sessão, rotas (#/visao-geral, #/transacoes…), carregando e erro
├── estilos/
│   ├── app.css           Tailwind + tema (cores, fontes, espaçamentos, sombras)
│   └── classes.js        receitas de classes reutilizadas (botões, cards, campos…)
├── lib/                lógica sem React
│   ├── api.js            fetch para /api, erros e sessão expirada
│   ├── armazenamento.js  API ou memória (modo demonstração), mesma interface
│   ├── carga.js · db.js  leitura e escrita dos dados
│   ├── sessao.js         login (com a escolha do espaço), logout e demonstração
│   ├── tempo-real.js     EventSource em /api/eventos
│   ├── estado.js         estado global + avisos de mudança
│   ├── calculos.js       saldo, resumos, pendentes, regra 50-30-20
│   └── datas.js · categorias.js · formato.js · acoes.js · modais.js · toasts.js · demo.js · erros.js · loja.js
├── hooks/              useEstado, useRota, useLargura, useLoja, useEntrada
├── componentes/        peças comuns: Icone, Kpi, LinhaTransacao, BarraContexto…
├── moldura/            menu lateral, topo, sino e menu do usuário
├── graficos/           Grafico, GraficoLinhas, Rosca, BarrasHorizontais, Dica…
├── modais/             uma janela por arquivo + CamadaModais
└── paginas/            Login e uma pasta por página (um card por arquivo)
```

O estado fica num objeto simples (`src/lib/estado.js`). Quem muda chama `avisarMudanca()`, e os componentes leem com o hook `useEstado()`, que usa o `useSyncExternalStore` do React para redesenhar a tela.

## 🔒 Segurança

- Senhas com bcrypt. O login tem limite de 10 tentativas a cada 15 minutos e demora o mesmo tempo com ou sem conta existente.
- A sessão fica num cookie `httpOnly`, `Secure` e `SameSite=Lax`, que o JavaScript da página não lê. Vale 7 dias e é renovada com o uso.
- A API responde com `Cache-Control: no-store`, para que nenhum cache no caminho (como o da Vercel) guarde dados de uma conta.
- Cada registro pertence a um usuário. As chaves estrangeiras compostas `(id, user_id)` impedem, no próprio banco, ligar dados de contas diferentes.
- No servidor, o banco e a API não ficam expostos: só o Caddy abre porta, e só para `/api`.

## 📚 Aprendizados

- Migração de JavaScript puro para React, mantendo a lógica separada da interface
- Estado global com `useSyncExternalStore`, sem biblioteca
- Do Firebase para o Supabase, e do Supabase para uma API própria com PostgreSQL
- Tempo real com SSE + `LISTEN/NOTIFY`, funcionando com várias cópias da API
- Front e back-end hospedados separados, sem CORS, com o repasse de `/api` da Vercel
- Tailwind com tema próprio no lugar do CSS escrito à mão
- Gráficos acessíveis em SVG
- Organização do código em módulos

## 📌 Melhorias futuras

- 🎯 Orçamento por categoria
- 📥 Importar extrato bancário (OFX/CSV)
- 🌙 Tema escuro
- 💾 Backup automático do banco (`pg_dump` agendado)

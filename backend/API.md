# 🔌 API

Todas as rotas ficam em `/api/v1` e pedem a sessão (o cookie do login). Só quatro não pedem: `/pdv` (pede o token da integração), `/saude`, `/usuarios` (pede o token de cadastro) e `/telegram/webhook` (pede o segredo do Telegram).
O método diz a ação: `GET` lê, `POST` cria, `PATCH` muda só os campos enviados, `PUT` grava inteiro e `DELETE` apaga. A resposta é `201` (criou), `200` (com resultado) ou `204` (sem corpo).

| Área | Rotas |
|---|---|
| Sessão | `POST /sessao` entra · `GET /sessao` quem sou · `DELETE /sessao` sai · `GET DELETE /sessoes` aparelhos conectados e sair dos outros · `DELETE /sessoes/:id` derruba um · `POST /usuarios` cria conta (token) |
| Conta | `GET PATCH /conta` · `PUT /conta/senha` (derruba os outros aparelhos) · `PUT /conta/menu` áreas escondidas do menu · `PUT DELETE /conta/ia` (chave nova pede `senha_atual`) · `POST /conta/ia/verificacao` confere a chave da IA |
| Meses | `GET POST /meses` (um ou vários) · `PATCH /meses/:id` |
| Lançamentos | `GET POST /transacoes` (um ou vários) · `PATCH DELETE /transacoes/:id` · `POST /transacoes/:id/abatimentos` paga uma parte · `GET /abatimentos?transacao_id=` |
| Histórico | `GET /logs?mes_id=` · `POST /logs` |
| Limites | `GET /limites` · `PUT DELETE /limites/:categoria` a partir de um mês (ou só nele) |
| Categorias | `GET POST /categorias` · `PATCH DELETE /categorias/:tipo/:codigo` (apagar aceita `?mover_para=`) |
| Metas | `GET /metas?contexto=` · `POST /metas` · `PATCH DELETE /metas/:id` |
| Agenda | `GET POST /compromissos` · `PATCH DELETE /compromissos/:id` · `PUT DELETE /compromissos/:id/conclusoes/:data` marca ou desmarca o dia |
| Tarefas | `GET POST /quadros`, `/colunas` e `/cartoes` · `PATCH DELETE` em `/:id` · `POST /quadros/:id/colunas/renumeracao` e `/colunas/:id/cartoes/renumeracao` |
| Assistente | `GET DELETE /assistente/conversa` · `POST /assistente/mensagens` · `PATCH /assistente/propostas/:id` · `POST /assistente/propostas/:id/lancamentos` · `GET /assistente/uso` |
| Extratos | `POST /extratos/leitura` lê o extrato com a IA e devolve os lançamentos (não grava nada) |
| Telegram | `GET POST DELETE /telegram/vinculo` situação, link de conexão (pede `senha_atual`) e desconectar · `POST /telegram/webhook` (quem chama é o Telegram) |
| Treinos | `GET POST /exercicios`, `/fichas`, `/treinos`, `/treinos-planejados` e `/programas` (com as sessões) · `PATCH DELETE` em `/:id` · `GET /checkins-treino` · `PUT /checkins-treino/:data` (o primeiro pede `autorizo`) · `DELETE /checkins-treino` apaga e tira a autorização · `GET PUT PATCH /preferencias/treinos` · `DELETE /modulos/treinos?confirmar=excluir-tudo` |
| Estudos | `GET POST /materias`, `/sessoes-estudo` e `/baralhos` · `PATCH DELETE` em `/:id` · `GET POST /baralhos/:id/cartoes` · `GET /cartoes-revisao?hoje=` · `PATCH DELETE /cartoes-revisao/:id` · `POST /cartoes-revisao/:id/respostas` · `GET /revisoes` · `GET PUT /preferencias/estudos` |
| Empresa (só contas de empresa) | `GET /empresa` perfil, lojas, equipe e PDVs · `PUT /empresa/perfil` · `GET POST /clientes` · `POST /lojas` e `/equipe` · `PATCH DELETE` em `/:id` |
| Vendas (só contas de empresa) | `GET /vendas?de=&ate=` · `POST /vendas` · `PATCH DELETE /vendas/:id` · `POST /vendas/importacao` linhas da planilha · `GET /vendas/resumo?de=&ate=` por mês, loja e vendedor · `POST /integracoes-pdv` · `POST /integracoes-pdv/:id/token` troca · `DELETE /integracoes-pdv/:id` |
| PDV (token no `Authorization: Bearer`) | `GET /pdv/situacao` · `POST /pdv/vendas` uma venda, lista ou `{ vendas }` ([guia](../docs/integrar-pdv.md)) |
| Outros | `GET /eventos` avisos em tempo real (SSE) · `GET /saude` API e banco no ar |

## Erros

Todo erro vem como `{ erro, codigo }`: `erro` é a mensagem em português e `codigo` é fixo, para o front decidir o que fazer.
`400 dados_invalidos` · `401 sem_sessao` · `404 <recurso>_inexistente` (ex.: `transacao_inexistente`) · `409 limite_<recursos>` (ex.: `limite_quadros`) · `410 versao_antiga` (aba com o app antigo: recarregar) · `429 muitas_tentativas` · `429 ip_bloqueado` (o IP passou de 10 tentativas de entrar, trocar a senha ou criar conta e fica bloqueado na API inteira por 1 h; criar conta, por 24 h)

A regra completa, para criar rotas novas, fica no topo de [`backend/src/app.js`](backend/src/app.js).

# 🚀 Deploy e servidor: guia rápido

Como publicar e cuidar do Controle Financeiro em produção: **https://kelmorfinacas.online**

## Como funciona

```
navegador ──HTTPS──▶ nginx (no servidor)
                      ├── /      → front: arquivos em /var/www/controle-financeiro
                      └── /api/  → Docker: balanceador → API → PostgreSQL
```

| O quê | Onde |
|---|---|
| Servidor | AWS EC2, Ubuntu, usuário `ubuntu` |
| Código (git, branch `main`) | `/srv/controle-financeiro` |
| Senhas e configuração | `/srv/controle-financeiro/api/.env` (só no servidor, fora do git) |
| Back-end (Docker: banco, API, balanceador) | `/srv/controle-financeiro/api` |
| Front publicado (o nginx entrega daqui) | `/var/www/controle-financeiro` |
| Dados do banco | volume Docker `controle-financeiro_dados` |

## Entrar no servidor

```bash
ssh financeiro
```

É um atalho do seu `~/.ssh/config`, que usa a chave `~/.ssh/kelmor-financeiro.pem`. Em outro computador: `ssh -i caminho/da/chave.pem ubuntu@kelmorfinacas.online`.

## Publicar uma versão nova

O código precisa estar na `main` do GitHub (`git push`) antes.

### Jeito fácil: um comando

No seu computador, na pasta do projeto:

```bash
npm run publicar
```

Ele entra no servidor e roda o [`deploy/atualizar.sh`](deploy/atualizar.sh), que faz os passos abaixo e ainda confere o certificado, o nginx e se a API responde. Termina com `✓ Publicado`.

> A publicação automática a cada `git push` (GitHub Actions) só funciona depois de cadastrar o segredo `SERVIDOR_CHAVE_SSH`: veja o README.

### Na mão, no servidor

```bash
cd /srv/controle-financeiro
git pull --ff-only                                          # 1. baixa o código novo
NODE_OPTIONS=--max-old-space-size=384 npm ci                # 2. instala as dependências do front
NODE_OPTIONS=--max-old-space-size=384 npm run build         # 3. gera o front (pasta dist/)
cd /srv/controle-financeiro/api && docker compose up -d --build --wait   # 4. back-end + migrações
sudo rsync -a --delete /srv/controle-financeiro/dist/ /var/www/controle-financeiro/ && rm -rf /srv/controle-financeiro/dist   # 5. põe o front no ar
curl https://kelmorfinacas.online/api/saude                 # 6. confere: {"ok":true,...}
```

- **`NODE_OPTIONS`** limita a memória do build. O servidor tem só 908 MB, e um build sem limite pode fazer o Linux derrubar o banco para liberar memória.
- **Passo 4:** a API é recriada e fica fora do ar por alguns segundos.
- **Passo 5:** copia o build para a pasta do nginx. O `sudo` é porque a pasta é do sistema; o `--delete` apaga os arquivos da versão anterior.

## Contas

O app não tem cadastro: as contas são criadas pelo terminal. Cada conta é `pessoal` ou `empresa`, e o login abre o espaço dela (para ter as duas, use e-mails diferentes). A senha aparece como `*` enquanto você digita.

```bash
cd /srv/controle-financeiro/api
docker compose exec api npm run criar-usuario      # criar: pergunta e-mail, nome, tipo e senha
docker compose exec api npm run criar-usuario -- --email voce@exemplo.com --trocar-senha
docker compose exec api npm run criar-usuario -- --email voce@exemplo.com --trocar-tipo --tipo empresa
```

## Ver se está tudo bem

```bash
cd /srv/controle-financeiro/api
docker compose ps                       # os 3 containers devem estar "healthy"
docker compose logs -f api              # logs da API (Ctrl+C para sair)
sudo tail -f /var/log/nginx/error.log   # erros do nginx
free -m                                 # memória
df -h /                                 # disco
```

## Backup do banco

**Não há backup automático.** Para fazer um (gera um `.sql` na pasta do usuário no servidor):

```bash
cd /srv/controle-financeiro/api
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > ~/backup-$(date +%F).sql
```

Para trazer o arquivo para o seu computador, rode lá: `scp financeiro:backup-AAAA-MM-DD.sql .`

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| `rsync: change_dir ... dist failed` | Você estava na pasta errada. Use o passo 5 com os caminhos completos. |
| Build para com `heap out of memory` | Veja a memória livre (`free -m`). Se houver folga, aumente o limite: `BUILD_MEMORIA_MB=512` no `api/.env` (no jeito fácil) ou `--max-old-space-size=512` (na mão). |
| `git pull` recusa por mudanças locais | Algum arquivo foi editado direto no servidor (`git status` mostra qual). Faça a mudança no seu computador, dê push e publique. |
| API não sobe depois do deploy | `docker compose logs api`. Se for erro de migração, o banco não fica pela metade: corrija ou reverta o commit e publique de novo. |
| Site fora do ar depois de desligar e ligar a máquina na AWS | O IP mudou (não há IP fixo). Pegue o IP novo no console da AWS e atualize o registro **A** do domínio na Hostinger. |
| Certificado HTTPS | Renova sozinho. Para conferir a validade: `sudo certbot certificates`. |

## Nunca faça

- **`docker compose down -v`**: o `-v` apaga o banco.
- **Editar arquivos direto no servidor**: o próximo `git pull` recusa. Edite no seu computador e publique.
- **Pôr o `api/.env` no git**: ele tem as senhas.

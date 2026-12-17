# 🚀 Deploy

Publica a `main` do GitHub em https://kelmorfinacas.online. O front fica em `/var/www/controle-financeiro` (entregue pelo nginx) e o back-end roda no Docker, em `/srv/controle-financeiro/api`.

## Passo a passo

Entre no servidor com `ssh financeiro` e rode:

```bash
cd /srv/controle-financeiro
git pull --ff-only                                     # baixa o código novo
NODE_OPTIONS=--max-old-space-size=384 npm ci           # dependências do front
NODE_OPTIONS=--max-old-space-size=384 npm run build    # gera o front (dist/)
cd /srv/controle-financeiro/api && docker compose up -d --build --wait     # API + migrações
sudo rsync -a --delete /srv/controle-financeiro/dist/ /var/www/controle-financeiro/ && rm -rf /srv/controle-financeiro/dist
curl https://kelmorfinacas.online/api/saude            # deve responder {"ok":true,...}
```

## Bom saber

- **`NODE_OPTIONS`** limita a memória do build: o servidor tem só 908 MB, e sem limite o build pode derrubar o banco.
- **`docker compose up --build`** recria a API (fica alguns segundos fora do ar) e aplica as migrações do banco.
- **`rsync`** põe o front no ar: copia o `dist/` para a pasta do nginx e apaga os arquivos da versão anterior (`sudo` porque a pasta é do sistema).
- **Atalho:** `npm run publicar`, no seu computador, faz tudo isso sozinho.
- **Nunca** rode `docker compose down -v`: o `-v` apaga o banco.

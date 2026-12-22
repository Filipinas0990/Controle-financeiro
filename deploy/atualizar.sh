#!/usr/bin/env bash
# ==========================================================================
#  Publica neste servidor a versão mais nova da branch main do GitHub.
#
#    No servidor:         /srv/controle-financeiro/deploy/atualizar.sh
#    Do seu computador:   ssh financeiro /srv/controle-financeiro/deploy/atualizar.sh
#    Automático:          a cada push na main (.github/workflows/publicar.yml)
#
#  Nesta ordem: baixa o código (git pull), gera o front (frontend/: npm run build, com
#  limite de memória), sobe o back-end (backend/: docker compose up --build), publica o
#  front, confere o certificado HTTPS (certbot) e recarrega o nginx.
#  Pode rodar quantas vezes quiser: o que já está certo fica como está.
#
#  Lê do backend/.env:  DOMINIO, DOMINIOS_EXTRAS, API_REPLICAS, LETSENCRYPT_ACEITO,
#                   BUILD_MEMORIA_MB (opcional, padrão 384)
# ==========================================================================
set -euo pipefail

RAIZ="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
SITE=/var/www/controle-financeiro
ACME=/var/www/certbot
NGINX_CONF=/etc/nginx/sites-available/controle-financeiro

passo() { printf '\n==> %s\n' "$*"; }
falha() { printf '\n✗ %s\n' "$*" >&2; exit 1; }

# Lê uma variável do backend/.env sem executar o arquivo (ignora "  # comentário").
ler_env() {
  local valor
  valor=$(grep -E "^$1=" "$RAIZ/backend/.env" | tail -1 | cut -d= -f2- \
          | sed -E 's/[[:space:]]+#.*$//; s/^[[:space:]]+//; s/[[:space:]]+$//' || true)
  printf '%s' "${valor:-${2:-}}"
}

ativar_nginx() {
  sudo ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/controle-financeiro
  sudo rm -f /etc/nginx/sites-enabled/default
  if systemctl is-active --quiet nginx; then sudo systemctl reload nginx; else sudo systemctl enable --now nginx; fi
}

# Troca a configuração do nginx só se a nova passar no teste.
instalar_nginx() {
  local novo=$1 antigo
  antigo=$(mktemp)
  sudo cp -f "$NGINX_CONF" "$antigo" 2>/dev/null || : > "$antigo"
  sudo install -m 644 "$novo" "$NGINX_CONF"
  sudo ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/controle-financeiro
  if ! sudo nginx -t -q; then
    sudo install -m 644 "$antigo" "$NGINX_CONF"
    rm -f "$antigo"
    falha "A configuração nova do nginx tem erro (veja acima). A anterior foi mantida."
  fi
  rm -f "$antigo"
  ativar_nginx
}

principal() {
  cd "$RAIZ"
  [ -f backend/.env ] || falha "Falta o arquivo backend/.env (veja backend/.env.example)."

  # 1. Código novo. Depois de baixar, roda de novo com o script recém-baixado.
  if [ -z "${CF_CODIGO_NOVO:-}" ]; then
    exec 9>/tmp/controle-financeiro-publicar.lock
    flock 9    # uma publicação por vez (a trava segue para a nova execução)
    passo "Baixando a versão nova do GitHub"
    git fetch --quiet origin main
    git merge --ff-only --quiet origin/main \
      || falha "O código do servidor tem mudanças locais. Veja com: cd $RAIZ && git status"
    git log -1 --format='    %h %s (%cr)'
    CF_CODIGO_NOVO=1 exec "$RAIZ/deploy/atualizar.sh" "$@"
  fi

  local DOMINIO EXTRAS REPLICAS PORTA MEMORIA
  DOMINIO=$(ler_env DOMINIO)
  EXTRAS=$(ler_env DOMINIOS_EXTRAS)
  REPLICAS=$(ler_env API_REPLICAS 1)
  PORTA=$(ler_env API_PORTA 3000)
  MEMORIA=$(ler_env BUILD_MEMORIA_MB 384)
  [[ $DOMINIO =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || falha "Defina DOMINIO no backend/.env (ex.: financeiro.seudominio.com.br)."
  [[ $EXTRAS =~ ^[a-z0-9.\ -]*$ ]] || falha "DOMINIOS_EXTRAS inválido no backend/.env."
  [[ $REPLICAS =~ ^[1-9][0-9]?$ ]] || falha "API_REPLICAS precisa ser um número (ex.: 1)."
  [[ $PORTA =~ ^[0-9]{2,5}$ ]] || falha "API_PORTA precisa ser uma porta só (ex.: 3000)."
  [[ $MEMORIA =~ ^[1-9][0-9]{2,3}$ ]] || falha "BUILD_MEMORIA_MB precisa ser um número em MB (ex.: 384)."

  # 2. Build do front, antes de mexer em qualquer coisa que está no ar: se ele
  #    falhar, o site continua como estava. A memória do Node fica limitada:
  #    num servidor com pouca RAM, um build que cresce demais faz o Linux matar
  #    outro processo para liberar memória (pode ser o banco). Com o limite,
  #    quem para é o build, com um erro claro ("heap out of memory").
  passo "Front: build do Vite (memória do Node limitada a $MEMORIA MB)"
  local limite="--max-old-space-size=$MEMORIA"
  (cd frontend && NODE_OPTIONS="$limite" npm ci --no-audit --no-fund --no-update-notifier --loglevel=error)
  (cd frontend && NODE_OPTIONS="$limite" npm run build --silent)

  # 3. Back-end (as migrações do banco rodam quando a API nova sobe)
  passo "Back-end: banco + API ($REPLICAS réplica(s))"
  (cd backend && docker compose up -d --build --remove-orphans --quiet-pull --wait --scale "api=$REPLICAS")

  # 4. Front no ar, já com o back-end novo respondendo
  passo "Front: publicando"
  sudo mkdir -p "$SITE" "$ACME"
  sudo rsync -a --delete frontend/dist/ "$SITE/"
  rm -rf frontend/dist

  # 5. Certificado HTTPS (o certbot renova sozinho depois; aqui só o primeiro
  #    pedido ou quando entram nomes novos em DOMINIOS_EXTRAS).
  local nomes="$DOMINIO $EXTRAS" args=() d
  for d in $nomes; do args+=(-d "$d"); done
  if [ "$(ler_env LETSENCRYPT_ACEITO)" = sim ]; then
    if ! sudo test -f "/etc/letsencrypt/live/$DOMINIO/fullchain.pem"; then
      passo "Primeiro certificado HTTPS para: $nomes"
      local provisorio
      provisorio=$(mktemp)
      printf 'server {\n  listen 80;\n  listen [::]:80;\n  server_name %s;\n  location /.well-known/acme-challenge/ { root %s; }\n  location / { return 503; }\n}\n' "$nomes" "$ACME" > "$provisorio"
      instalar_nginx "$provisorio"
      rm -f "$provisorio"
    else
      passo "Certificado HTTPS"
    fi
    sudo certbot certonly --webroot -w "$ACME" --cert-name "$DOMINIO" "${args[@]}" \
      --non-interactive --agree-tos --register-unsafely-without-email \
      --keep-until-expiring --expand --deploy-hook "systemctl reload nginx" 2>&1 \
      | { grep -vE '^(Saving debug log|Requesting|Certificate not yet due|Keeping the existing)' || true; }
  fi
  sudo test -f "/etc/letsencrypt/live/$DOMINIO/fullchain.pem" || falha "Ainda não há certificado HTTPS para $DOMINIO.
  Para o certbot pedir um (grátis, da Let's Encrypt), aceite os termos em
  https://letsencrypt.org/repository/ pondo LETSENCRYPT_ACEITO=sim no backend/.env
  e confira se o DNS de $DOMINIO aponta para este servidor."

  # 6. nginx: front + /api (para o balanceador, que reparte entre as réplicas)
  passo "nginx"
  local modelo
  modelo=$(mktemp)
  if [ -z "${EXTRAS// /}" ]; then
    sed '/^#>>> outros-nomes/,/^#<<< outros-nomes/d' deploy/nginx.conf
  else
    cat deploy/nginx.conf
  fi | sed -e "s/__DOMINIO__/$DOMINIO/g" -e "s/__OUTROS_NOMES__/$EXTRAS/g" -e "s/__API_PORTA__/$PORTA/g" > "$modelo"
  instalar_nginx "$modelo"
  rm -f "$modelo"

  # 7. Faxina e conferência
  docker image prune -f >/dev/null
  docker builder prune -af >/dev/null
  passo "Conferindo https://$DOMINIO"
  curl -fsS --max-time 15 --resolve "$DOMINIO:443:127.0.0.1" "https://$DOMINIO/api/v1/saude" \
    || falha "A API não respondeu pelo nginx."
  printf '\n\n✓ Publicado: https://%s\n' "$DOMINIO"
}

principal "$@"; exit

# API do Controle Financeiro (Fastify + PostgreSQL)
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production

# Dependências primeiro: a camada fica em cache enquanto o package.json não muda.
COPY package.json package-lock.json ./
# O Alpine usa musl: a cópia "gnu" do canvas (leitura de PDF) nunca é carregada.
RUN npm ci --omit=dev && npm cache clean --force \
 && rm -rf node_modules/@napi-rs/canvas-linux-x64-gnu

# Opcional: instala o binário oficial do Claude Code CLI (provedor claude_cli).
ARG INSTALAR_CLAUDE_CLI=false
RUN if [ "$INSTALAR_CLAUDE_CLI" = "true" ]; then npm install -g @anthropic-ai/claude-code && npm cache clean --force; fi

COPY src ./src
COPY migracoes ./migracoes

# Nada de root dentro do container.
USER node
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/saude').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/servidor.js"]

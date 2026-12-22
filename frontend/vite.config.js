import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// As rotas usam #/pagina, então o servidor só precisa entregar o index.html.
// Em desenvolvimento, /api vai para a API local (em ../backend: docker compose up ou npm run dev).
// Em produção, quem repassa /api para a API é o nginx do servidor (deploy/nginx.conf).
const API = process.env.API_URL || 'http://localhost:3000';

// Regras que a tela e a API usam iguais (categorias, meses, treinos…).
// Ficam no back-end; aqui são importadas como '@compartilhado/arquivo.js'.
const COMPARTILHADO = fileURLToPath(new URL('../backend/src/compartilhado', import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  resolve: {
    alias: { '@compartilhado': COMPARTILHADO },
  },
  build: {
    rollupOptions: {
      output: {
        // O worker do pdf.js vem como .mjs, extensão que nem todo servidor entrega
        // como JavaScript (e aí o navegador recusa). Publicado como .js, sempre funciona.
        assetFileNames: asset => ((asset.names?.[0] ?? asset.name ?? '').endsWith('.mjs')
          ? 'assets/[name]-[hash].js'
          : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  server: {
    // O Vite só entrega arquivos de dentro do frontend/; libera também a pasta compartilhada.
    fs: { allow: ['.', COMPARTILHADO] },
    proxy: {
      '/api': { target: API, changeOrigin: false },
    },
  },
});

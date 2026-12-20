import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// As rotas usam #/pagina, então o servidor só precisa entregar o index.html.
// Em desenvolvimento, /api vai para a API local (em api/: docker compose up ou npm run dev).
// Em produção, quem repassa /api para a API é o nginx do servidor (deploy/nginx.conf).
const API = process.env.API_URL || 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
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
    proxy: {
      // Menos /api/src/: são módulos compartilhados (api/src/compartilhado) que o próprio Vite serve.
      '^/api/(?!src/)': { target: API, changeOrigin: false },
    },
  },
});

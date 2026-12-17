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
  server: {
    proxy: {
      '/api': { target: API, changeOrigin: false },
    },
  },
});

/* ------------------------------------------------------------------ *
 *  Service Worker leve do Kelmor (PWA offline)
 *
 *  Guarda apenas os arquivos estáticos do app no navegador do aparelho
 *  (zero espaço extra no servidor). Nunca faz cache de /api/* para não
 *  misturar dados sensíveis nem travar atualizações.
 * ------------------------------------------------------------------ */

const CACHE = 'kelmor-shell-v2';
const BASE = ['./', './index.html', './manifest.webmanifest', './icone.svg', './tema.js'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(BASE))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(chaves.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Navegação (index.html): tenta rede primeiro para pegar versão nova; sem internet, abre do cache.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(resp => {
          if (resp.ok) {
            const copia = resp.clone();
            caches.open(CACHE).then(c => c.put('./index.html', copia)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./'))),
    );
    return;
  }

  // Assets estáticos (/assets/* têm hash no nome): cache-first com gravação na primeira visita.
  event.respondWith(
    caches.match(request).then(salvo => {
      if (salvo) return salvo;
      return fetch(request).then(resp => {
        if (resp.ok && resp.type === 'basic') {
          const copia = resp.clone();
          caches.open(CACHE).then(c => c.put(request, copia)).catch(() => {});
        }
        return resp;
      });
    }),
  );
});

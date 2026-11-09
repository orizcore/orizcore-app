const CACHE_NAME = 'orizcore-v6';

// Ressources locales uniquement (même origine) — les libs externes sont gérées par le navigateur
const STATIC_ASSETS = [
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(STATIC_ASSETS.map(url => cache.add(url).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // 1. On n'intercepte JAMAIS : requêtes non-GET (login, inscription, écritures Supabase),
  //    ni les requêtes vers d'autres domaines (Supabase, CDN, polices, Resend…).
  //    Le navigateur les gère normalement → plus d'erreur "respondWith / Load failed".
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // 2. Navigation (la page de l'app) : réseau en priorité, cache en secours hors-ligne
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(response => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put('/', copy)).catch(() => {});
        }
        return response;
      }).catch(() => caches.match('/').then(r => r || Response.error()))
    );
    return;
  }

  // 3. Fichiers locaux (icônes, manifest) : cache d'abord, réseau sinon
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(response => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return response;
      });
    })
  );
});

/*
 * Service worker di GuitarWork.
 *
 * Regole:
 * - l'HTML (navigazioni) passa sempre dalla rete quando c'è: dopo un deploy si
 *   vede subito la versione nuova, e la copia in cache serve solo offline;
 * - gli asset di Vite hanno l'hash nel nome, quindi si servono subito dalla
 *   cache e si aggiornano in sottofondo (stale-while-revalidate);
 * - le richieste verso altre origini non vengono toccate.
 */

const CACHE = 'guitarwork-v2';

const scopeUrl = (path) => new URL(path, self.registration.scope).toString();
const SHELL_URL = scopeUrl('./');
const INDEX_URL = scopeUrl('./index.html');

const PRECACHE = [
  SHELL_URL,
  INDEX_URL,
  scopeUrl('./manifest.webmanifest'),
  scopeUrl('./icons/icon-192.png'),
  scopeUrl('./icons/icon-512.png'),
  scopeUrl('./og-card.png'),
];

/**
 * Gli asset di build hanno l'hash nel nome e cambiano a ogni deploy: si leggono
 * dall'HTML appena costruito, così anche la prima visita resta disponibile offline.
 */
async function buildAssets() {
  try {
    const response = await fetch(INDEX_URL, { cache: 'no-store' });
    if (!response.ok) return [];
    const html = await response.text();
    const paths = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
    return [...new Set(paths)].map((path) => new URL(path, self.location.origin).toString());
  } catch {
    return [];
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const assets = await buildAssets();
      // Un file mancante non deve impedire l'installazione del service worker.
      await Promise.all(
        [...PRECACHE, ...assets].map((url) => cache.add(url).catch(() => undefined)),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(CACHE);
            await cache.put(INDEX_URL, response.clone());
          }
          return response;
        } catch {
          const cache = await caches.open(CACHE);
          return (await cache.match(INDEX_URL)) ?? (await cache.match(SHELL_URL)) ?? Response.error();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);

      const network = fetch(request)
        .then(async (response) => {
          if (response.ok) await cache.put(request, response.clone());
          return response;
        })
        .catch(() => null);

      if (cached) return cached;

      const fresh = await network;
      return fresh ?? new Response('', { status: 504, statusText: 'Non disponibile offline' });
    })(),
  );
});

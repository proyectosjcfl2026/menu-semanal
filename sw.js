// Menú Semanal — service worker (fase 2, punto 9).
// Cachea solo la app (HTML, manifest e icono) del mismo origen.
// Nunca cachea peticiones POST, respuestas de Google Sheets /
// Apps Script ni nada con token o Config: esas peticiones ni
// siquiera pasan por la caché.
const CACHE_VERSION = 'menu-semanal-v1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(nombres => Promise.all(
        nombres
          .filter(nombre => nombre !== CACHE_VERSION)
          .map(nombre => caches.delete(nombre))
      ))
      .then(() => self.clients.claim())
  );
});

function esPeticionCacheable(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  // Defensa extra: aunque algo del mismo origen llevara token o
  // credenciales en la URL, no se cachea.
  if (/token|api[_-]?key|config/i.test(url.search)) return false;
  return true;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (!esPeticionCacheable(request)) return;

  // Navegación: red primero para no quedarse en una versión
  // vieja; sin conexión, la app cacheada.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(respuesta => {
          const copia = respuesta.clone();
          caches.open(CACHE_VERSION)
            .then(cache => cache.put('./index.html', copia));
          return respuesta;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  // Resto de la app: caché primero y revalidación en segundo
  // plano (stale-while-revalidate).
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(cacheada => {
      const red = fetch(request).then(respuesta => {
        if (respuesta && respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(CACHE_VERSION)
            .then(cache => cache.put(request, copia));
        }
        return respuesta;
      }).catch(() => cacheada);
      return cacheada || red;
    })
  );
});

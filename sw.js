const APP_VERSION = 'ms-89f7a28c2848';
const ASSET_VERSION = 'sw-2';
const PRECACHE_PATHS = [
  './index.html',
  './favicon.png',
  './style.css?v=sw-2',
  './lib/qr/qrcodegen.js?v=sw-2',
  './lib/qr/jsQR.js?v=sw-2',
  './lib/nostr.bundle.mjs?v=sw-2',
  './app.js?v=sw-2',
  './src/deck/export-html.mjs',
  './src/deck/highlight.mjs',
  './src/deck/markdown.mjs',
  './src/deck/parser.mjs',
  './src/deck/sample-deck.mjs',
  './src/deck/themes.mjs',
  './src/p2p/qr.mjs?v=sw-2',
  './src/p2p/session.mjs?v=sw-2',
  './src/p2p/share.mjs',
  './src/ui/authoring.mjs',
  './src/ui/constants.mjs',
  './src/ui/dom.mjs',
  './src/ui/files.mjs',
  './src/ui/modal.mjs',
  './src/ui/presenter.mjs',
  './src/ui/remote-ui.mjs',
  './src/ui/storage.mjs',
  './src/ui/studio.mjs',
  './src/ui/sw-updates.mjs',
  './src/ui/template.mjs',
  './src/ui/toasts.mjs'
];

((scope) => {
  if (typeof ServiceWorkerGlobalScope === 'undefined' || !(scope instanceof ServiceWorkerGlobalScope)) return;

  const baseUrl = new URL('./', scope.registration?.scope || scope.location.href);
  const cachePrefix = 'md-slides:' + encodeURIComponent(baseUrl.pathname) + ':';
  const cacheName = cachePrefix + APP_VERSION;
  const indexUrl = new URL('./index.html', baseUrl);
  const swPath = new URL(scope.location.href).pathname;
  const precacheUrls = PRECACHE_PATHS.map(path => new URL(path, baseUrl).href);
  const precacheSet = new Set(precacheUrls);

  async function fetchFresh(url) {
    const response = await fetch(new Request(url, { cache: 'reload' }));
    if (!response.ok || response.type === 'opaque') {
      throw new Error(`Precache failed for ${url}: HTTP ${response.status}`);
    }
    if (!response.redirected) return response;
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(response.headers)
    });
  }

  async function precacheAll() {
    const cache = await caches.open(cacheName);
    const queue = [...precacheUrls];
    const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
      while (queue.length) {
        const url = queue.shift();
        const response = await fetchFresh(url);
        await cache.put(url, response);
      }
    });
    const results = await Promise.allSettled(workers);
    const failed = results.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
  }

  scope.addEventListener('install', event => {
    event.waitUntil(precacheAll().catch(async error => {
      await caches.delete(cacheName).catch(() => {});
      throw error;
    }));
  });

  scope.addEventListener('activate', event => {
    event.waitUntil((async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(key => key.startsWith(cachePrefix) && key !== cacheName)
          .map(key => caches.delete(key))
      );
      await scope.clients.claim();
    })());
  });

  scope.addEventListener('message', event => {
    const type = event.data?.type;
    if (type === 'SKIP_WAITING') {
      void scope.skipWaiting();
      return;
    }
    if (type === 'GET_VERSION') {
      const payload = { type: 'VERSION', version: APP_VERSION };
      if (event.ports?.[0]) event.ports[0].postMessage(payload);
      else event.source?.postMessage(payload);
    }
  });

  scope.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    url.hash = '';
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    if (url.origin !== baseUrl.origin || url.pathname === swPath) return;

    if (request.mode === 'navigate') {
      if (url.pathname === baseUrl.pathname || url.pathname === indexUrl.pathname) {
        event.respondWith((async () => {
          const cache = await caches.open(cacheName);
          return (await cache.match(indexUrl.href)) || fetch(request);
        })());
      }
      return;
    }

    if (!precacheSet.has(url.href)) return;
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(url.href)) || fetch(request);
    })());
  });

})(self);

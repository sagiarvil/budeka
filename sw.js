const SHELL_CACHE = 'budeka-shell-v2';
const ASSET_CACHE = 'budeka-assets-v1';
const CORE_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './src/ui/styles.css?v=studio-v3',
  './src/ui/studio-shell.css?v=studio-v33',
  './vendor/three-bundle.js?v=studio-v9',
  './src/core/studio-help-chat.js?v=studio-v10'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((c) => c.addAll(CORE_FILES).catch(() => null)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 3D GLB varliklari ve katalog icin Cache-First (offline calisma)
  if (url.pathname.startsWith('/api/assets/model/') || url.pathname === '/api/assets/catalog') {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const net = await fetch(req);
          if (net && net.ok) cache.put(req, net.clone());
          return net;
        } catch (_e) {
          return hit || new Response(JSON.stringify({ error: 'Çevrimdışı önbellekte yok' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
        }
      })
    );
    return;
  }

  // Diger API isteklerini (auth, projects, health) agdan gecir
  if (url.pathname.startsWith('/api/')) return;

  // Uygulama dosyalari icin Network-First + Offline Cache Fallback
  event.respondWith(
    fetch(req).then((net) => {
      if (net && net.ok && (url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('.html') || url.pathname === '/')) {
        caches.open(SHELL_CACHE).then((c) => c.put(req, net.clone())).catch(() => null);
      }
      return net;
    }).catch(async () => {
      const hit = await caches.match(req, { ignoreSearch: true });
      return hit || caches.match('./index.html');
    })
  );
});

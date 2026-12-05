// Offline support for the home-screen app: hashed bundles and assets are cached forever,
// the page itself is fetched fresh when online and served from cache when offline.
const CACHE = 'arise-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const isPage = req.mode === 'navigate';
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (isPage) {
        try {
          const res = await fetch(req);
          cache.put('page', res.clone());
          return res;
        } catch {
          return (await cache.match('page')) || Response.error();
        }
      }
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    })(),
  );
});

// Reminders sent by the push server (server/). Each one carries { title, body, tag, url }.
self.addEventListener('push', (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { body: e.data && e.data.text() };
  }
  e.waitUntil(
    self.registration.showNotification(data.title || 'ARISE', {
      body: data.body || '',
      tag: data.tag || 'arise',
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      data: { url: data.url || './' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const app = open.find((c) => c.url.startsWith(self.registration.scope));
      if (app) {
        // Already open: show the wake-up scene in it, otherwise just bring it forward.
        if (url.includes('awaken=1') && 'navigate' in app) return app.navigate(url).then((c) => (c || app).focus());
        return app.focus();
      }
      return self.clients.openWindow(url);
    })(),
  );
});

// Keeps only the page itself, so the app still opens and can say the server is
// unreachable. Status and logs are never cached here.
const CACHE = 'argus-server-1';
const SHELL = ['/', '/monitor.css', '/monitor.js', '/manifest.webmanifest', '/icon-192.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !SHELL.includes(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request, { signal: AbortSignal.timeout(4000) });
      if (response.ok) { await cache.put(url.pathname, response.clone()); return response; }
      // Tailscale answers with an error page when the monitor itself is stopped.
      return await cache.match(url.pathname) || response;
    } catch { return await cache.match(url.pathname) || Response.error(); }
  })());
});

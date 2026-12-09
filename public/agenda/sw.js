const C = 'agenda-v2';
const ARQ = ['/agenda/', '/agenda/agenda.js', '/estilo.css', '/poc.css', '/lia.svg', '/fonts/onest.woff2', '/fonts/gloock.woff2'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(ARQ)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.pathname.startsWith('/api/')) return; // dados sempre da rede
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});

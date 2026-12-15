const C = 'acervo-livros-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url), own = u.origin === location.origin;
  if (r.method !== 'GET' || u.pathname.startsWith('/api/') || (!own && r.destination !== 'image')) return;
  const net = () => fetch(r).then(res => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(C).then(c => c.put(r, copy)); }
    return res;
  });
  e.respondWith(own
    ? net().catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('/') : Response.error())))
    : caches.match(r).then(m => m || net()));
});

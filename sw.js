// 9.0 service worker voor offline spelen met geïnstalleerde wereldpakketten (Cache Storage 'rw-packs-v1').
// Code en interface: eerst netwerk (altijd de nieuwste versie), offline uit de cache. Zware data (routes, landgebruik, modellen): eerst cache.
const CACHE = 'rw-packs-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return; const u = new URL(req.url); if (u.origin !== location.origin || u.pathname.includes('/api/')) return; // 9.1: live API nooit uit de cache
  const key = u.origin + u.pathname; const heavy = /\/(data\/(routes|timetables|world\/lc)|assets\/trains)\//.test(u.pathname) && !/index\.json$/.test(u.pathname);
  e.respondWith((async () => { const c = await caches.open(CACHE);
    if (heavy) { const hit = await c.match(key); if (hit) return hit; return fetch(req); }
    try { return await fetch(req); } catch (err) { const hit = await c.match(key) || (u.pathname.endsWith('/') ? await c.match(key + 'index.html') : null); if (hit) return hit; throw err; } })());
});

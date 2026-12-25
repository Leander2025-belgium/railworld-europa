// 9.0 service worker voor offline spelen met geïnstalleerde wereldpakketten (Cache Storage 'rw-packs-v1').
// Code en interface: eerst netwerk (altijd de nieuwste versie), offline uit de cache. Zware data (routes, landgebruik, modellen): eerst cache.
const CACHE = 'rw-packs-v1';
const SCOPE = new URL(self.registration?.scope || self.location.href).pathname.replace(/[^/]*$/, '');
const rel = (p) => p.startsWith(SCOPE) ? p.slice(SCOPE.length) : p.replace(/^\//, '');
let SHA = null, SHA_AT = 0; // pad → sha256 uit het manifest van de geïnstalleerde versie (5 min geldig)
async function shaMap() { if (SHA && Date.now() - SHA_AT < 300000) return SHA; try { const m = await (await fetch(SCOPE + 'data/packs/manifest.json', { cache: 'no-cache' })).json(); const map = new Map(); for (const p of m.packs || []) for (const f of p.files || []) map.set(f.p, f.h); SHA = map; SHA_AT = Date.now(); } catch (e) { /* offline: bestaande cache gebruiken */ } return SHA; }
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return; const u = new URL(req.url); if (u.origin !== location.origin || u.pathname.includes('/api/')) return; // 9.1: live API nooit uit de cache
  const key = u.origin + u.pathname; const heavy = /\/(data\/(routes|timetables|network|world\/lc)|assets\/trains)\//.test(u.pathname) && !/index\.json$/.test(u.pathname);
  e.respondWith((async () => { const c = await caches.open(CACHE);
    // 9.7.1 geen cachemenging: een opgeslagen zwaar bestand wordt alleen gebruikt als zijn SHA-256 gelijk is aan het manifest van
    // deze versie; anders (na een update) eerst het netwerk en het nieuwe bestand in de cache. Offline: de bestaande kopie.
    if (heavy) { const hit = await c.match(key); if (hit) { const want = (await shaMap())?.get(rel(u.pathname)); if (!want || hit.headers.get('x-sha256') === want) return hit;
        try { const r = await fetch(req); if (r.ok) { const b = await r.clone().arrayBuffer(); const got = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join(''); if (got === want) { await c.put(key, new Response(b, { status: 200, headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'x-sha256': got } })); } } return r; } catch (err) { return hit; } }
      return fetch(req); }
    try { return await fetch(req); } catch (err) { const hit = await c.match(key) || (u.pathname.endsWith('/') ? await c.match(key + 'index.html') : null); if (hit) return hit; throw err; } })());
});

// Zelfde toegangsregels als de server (platform-server/src/routes/licenses.mjs: createContentIndex + allowed).
// tests/desktop95.test.mjs controleert op alle gamebestanden dat beide implementaties hetzelfde beslissen.
'use strict';
function createContentIndex(manifest, routesIndex) {
  const routeCountry = new Map(), packOf = new Map(), trains = new Set();
  for (const p of (manifest && manifest.packs) || []) { for (const r of p.routes || []) routeCountry.set(r, p.country || p.id); for (const f of p.files) packOf.set(f.p, p.id); if (p.id === 'trains') for (const f of p.files) { const m = /^assets\/trains\/([^/]+)\//.exec(f.p); if (m) trains.add(m[1]); } }
  for (const r of (routesIndex && routesIndex.routes) || []) if (!routeCountry.has(r.id)) routeCountry.set(r.id, r.country || (r.countries || [])[0] || 'XX');
  const countries = new Set([...routeCountry.values()]);
  function resource(p) {
    let m;
    if ((m = /^data\/(?:routes|timetables)\/([a-z0-9-]+)(?:\.[a-z0-9.]+)$/.exec(p)) && m[1] !== 'index' && routeCountry.has(m[1])) return { kind: 'route', id: m[1], country: routeCountry.get(m[1]) };
    if ((m = /^data\/world\/lc\/([a-z0-9-]+)\./.exec(p)) && routeCountry.has(m[1])) return { kind: 'route', id: m[1], country: routeCountry.get(m[1]) };
    if ((m = /^assets\/trains\/([^/]+)\//.exec(p))) return { kind: 'train', id: m[1] };
    const pk = packOf.get(p); if (pk && countries.has(pk)) return { kind: 'pack', id: pk };
    return { kind: 'core' };
  }
  return { resource, routeCountry, trains, countries };
}
function allowed(ent, res, flags, index) {
  if (!ent.has('play')) return false;
  const flag = flags && flags.get(`${res.kind}:${res.id}`); if (flag && !flag.enabled) return false; if (flag && flag.entitlement && !ent.has(flag.entitlement)) return false;
  if (ent.has('pack:*')) return true;
  switch (res.kind) {
    case 'core': return true;
    case 'route': return ent.has('route:' + res.id) || ent.has('pack:' + res.country);
    case 'train': return ent.has('train:*') || ent.has('train:' + res.id) || ent.has('pack:trains');
    case 'pack': if (ent.has('pack:' + res.id)) return true; for (const e of ent) if (e.startsWith('route:') && index && index.routeCountry.get(e.slice(6)) === res.id) return true; return false;
  }
  return false;
}
// bestanden die in het installatieprogramma zitten: alles buiten de betaalde pakketten (landen + treinen)
function isStreamed(manifest, p) { for (const pk of (manifest && manifest.packs) || []) if (pk.id !== 'core') for (const f of pk.files) if (f.p === p) return true; return false; }
module.exports = { createContentIndex, allowed, isStreamed };

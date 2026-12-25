#!/usr/bin/env node
// Overstapgraaf: stations die in meerdere speelbare routes voorkomen (zelfde UIC-code, Wikidata-id of OSM-naam).
// Uitvoer: data/routes/connections.json  { stations: { key: [{ route, station, name, pos: 'start'|'end'|'mid', dirs: [1,-1] }] } }
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes/index.json'), 'utf8')); const routes = idx.routes || idx;
const map = new Map(); const all = [];
for (const r of routes) {
  const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes', r.id + '.json'), 'utf8')); const S = R.stations; if (!S || !S.length) continue;
  S.forEach((s, i) => { const key = s.uic ? 'uic:' + s.uic : s.wikidata ? 'wd:' + s.wikidata : 'osm:' + (s.osm || s.name);
    const pos = i === 0 ? 'start' : i === S.length - 1 ? 'end' : 'mid'; const dirs = pos === 'start' ? [1] : pos === 'end' ? [-1] : [1, -1];
    all.push({ key, lat: s.lat, lon: s.lon, e: { route: r.id, routeName: r.name, station: s.id, name: s.name, pos, dirs, first: S[0].name, last: S[S.length - 1].name } }); });
}
// 9.0: zelfde station met verschillende sleutels (UIC op de ene route, Wikidata op de andere, 'Zürich HB' vs 'Zürich Hauptbahnhof')
// samenvoegen: genormaliseerde naam gelijk en < 1 km, of gewoon < 120 m van elkaar.
const nm = (n) => (n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/hauptbahnhof/g, 'hbf').replace(/ hb$/, ' hbf').replace(/[^a-z0-9]/g, '');
const dist = (a, b) => Math.hypot((a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180), (a.lat - b.lat) * 110540);
const par = all.map((_, i) => i); const f = (x) => par[x] === x ? x : (par[x] = f(par[x]));
// 10.0: een UIC-/Wikidata-code verbindt alleen stations die echt bij elkaar liggen (< 3 km). Enkele routebestanden hebben een
// foute code (bv. 8001427 bij zowel Dettingen (Main) als Flensburg) – zonder deze controle ontstonden onmogelijke overstappen.
const byKey = new Map(); all.forEach((a, i) => { const L = byKey.get(a.key) || []; const j = L.find(j => dist(a, all[j]) < 3000);
  if (j != null) par[f(i)] = f(j); else { if (L.length) { console.warn('codeconflict', a.key, a.e.route + '/' + a.e.station, 'ligt', Math.round(dist(a, all[L[0]]) / 1000), 'km van', all[L[0]].e.route + '/' + all[L[0]].e.station); a.key = a.key + '@' + a.e.route + ':' + a.e.station; } L.push(i); byKey.set(a.key.split('@')[0], L); } });
const cell = new Map(); all.forEach((a, i) => { const c = Math.round(a.lat * 50) + ':' + Math.round(a.lon * 50); (cell.get(c) || cell.set(c, []).get(c)).push(i); });
all.forEach((a, i) => { const cy = Math.round(a.lat * 50), cx = Math.round(a.lon * 50); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const j of cell.get((cy + dy) + ':' + (cx + dx)) || []) { if (j <= i || all[j].e.route === a.e.route) continue; const d = dist(a, all[j]); if (d < 120 || (d < 1000 && nm(a.e.name) === nm(all[j].e.name))) par[f(j)] = f(i); } });
all.forEach((a, i) => { const k = all[f(i)].key; if (!map.has(k)) map.set(k, []); map.get(k).push(a.e); });
const out = {}; let n = 0; for (const [k, v] of map) if (new Set(v.map(x => x.route)).size > 1) { out[k] = v; n++; }
fs.writeFileSync(path.join(ROOT, 'data/routes/connections.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), note: 'Overstapstations tussen speelbare routes (automatisch uit de routebestanden).', stations: out }, null, 1));
console.log(n + ' overstapstations'); for (const [k, v] of Object.entries(out)) console.log(' ', v[0].name, '->', v.map(x => x.route + '(' + x.pos + ')').join(', '));

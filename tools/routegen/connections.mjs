#!/usr/bin/env node
// Overstapgraaf: stations die in meerdere speelbare routes voorkomen (zelfde UIC-code, Wikidata-id of OSM-naam).
// Uitvoer: data/routes/connections.json  { stations: { key: [{ route, station, name, pos: 'start'|'end'|'mid', dirs: [1,-1] }] } }
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes/index.json'), 'utf8')); const routes = idx.routes || idx;
const map = new Map();
for (const r of routes) {
  const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes', r.id + '.json'), 'utf8')); const S = R.stations; if (!S || !S.length) continue;
  S.forEach((s, i) => { if ((s.cat || 0) < 2 && !(i === 0 || i === S.length - 1)) return; const key = s.uic ? 'uic:' + s.uic : s.wikidata ? 'wd:' + s.wikidata : 'osm:' + (s.osm || s.name);
    const pos = i === 0 ? 'start' : i === S.length - 1 ? 'end' : 'mid'; const dirs = pos === 'start' ? [1] : pos === 'end' ? [-1] : [1, -1];
    if (!map.has(key)) map.set(key, []); map.get(key).push({ route: r.id, routeName: r.name, station: s.id, name: s.name, pos, dirs, first: S[0].name, last: S[S.length - 1].name }); });
}
const out = {}; let n = 0; for (const [k, v] of map) if (new Set(v.map(x => x.route)).size > 1) { out[k] = v; n++; }
fs.writeFileSync(path.join(ROOT, 'data/routes/connections.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), note: 'Overstapstations tussen speelbare routes (automatisch uit de routebestanden).', stations: out }, null, 1));
console.log(n + ' overstapstations'); for (const [k, v] of Object.entries(out)) console.log(' ', v[0].name, '->', v.map(x => x.route + '(' + x.pos + ')').join(', '));

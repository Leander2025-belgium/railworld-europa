#!/usr/bin/env node
// 10.2 Instant Loading: per (route, showcasestad) de stadsgrenzen (bounds) en de bodemrechthoek (groundRect) vooraf berekenen,
// exact met dezelfde code als het spel (CityData + Route.project). Daarmee kan een stad die ver van het startpunt ligt meteen
// "slapen" (RC2 Memory Engine 2.0) zonder haar 10–28 MB stadsdata bij de start te laden en te verwerken: het terrein krijgt de
// juiste vlakke bodem en de OSM-dekking blijft gelden; de stad laadt pas bij nadering (CityLayer.manage).
// Gebruik: node tools/world/cityRects.mjs            (schrijft data/world/city/rects.json)
//          node tools/world/cityRects.mjs --check    (controleert of het bestand actueel is; exit 1 als niet)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { CityData, citiesForRoute } from '../../src/city/cityData.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); const OUT = path.join(ROOT, 'data/world/city/rects.json');
const project = (data) => { const cosLat = Math.cos(data.refLat * Math.PI / 180); return (lat, lon) => [(lon - data.refLon) * cosLat * 111320, -(lat - data.refLat) * 110540]; }; // = Route.project (routeCore.js)
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes/index.json'), 'utf8')).routes;
const cityHash = new Map(), raws = new Map(); const hashOf = (id) => { if (!cityHash.has(id)) { const b = fs.readFileSync(path.join(ROOT, 'data/world/city', id + '.json')); cityHash.set(id, crypto.createHash('sha256').update(b).digest('hex').slice(0, 16)); } return cityHash.get(id); };
const rawOf = (id) => { if (!raws.has(id)) raws.set(id, JSON.parse(fs.readFileSync(path.join(ROOT, 'data/world/city', id + '.json'), 'utf8'))); return raws.get(id); };
const out = { note: 'gegenereerd door tools/world/cityRects.mjs – niet met de hand wijzigen', cities: {}, routes: {} };
for (const r of idx) {
  if (r.journey) continue; const f = path.join(ROOT, 'data/routes', r.id + '.json'); if (!fs.existsSync(f)) continue;
  const data = JSON.parse(fs.readFileSync(f, 'utf8')); const ids = citiesForRoute(data); if (!ids.length) continue;
  const e = out.routes[r.id] = { ref: [data.refLat, data.refLon] }; // projectiereferentie: klopt die niet meer, dan laadt het spel alles meteen (oud gedrag)
  for (const id of ids) { out.cities[id] = hashOf(id); const C = new CityData(id, rawOf(id), { id: r.id, project: project(data) }); e[id] = { b: C.bounds, r: C.groundRect() }; }
}
const txt = JSON.stringify(out);
if (process.argv.includes('--check')) { const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : ''; if (cur !== txt) { console.error('data/world/city/rects.json is niet actueel: node tools/world/cityRects.mjs'); process.exit(1); } console.log('rects.json actueel:', Object.keys(out.routes).length, 'routes'); }
else { fs.writeFileSync(OUT, txt); console.log('rects.json:', Object.keys(out.routes).length, 'routes,', Object.keys(out.cities).length, 'steden'); }

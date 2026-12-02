// Compacte kaartdata voor de Europakaart in het spel: speelbare routelijnen + grote stations (uit OSM-stationslijst).
// Uitvoer: data/world/map.json. Gebruik: node tools/routegen/mapdata.mjs
import fs from 'node:fs';
const J = p => JSON.parse(fs.readFileSync(new URL('../../' + p, import.meta.url)));
const idx = J('data/routes/index.json').routes; const routes = [];
for (const r of idx) { const d = J(`data/routes/${r.id}.json`); const pts = []; let last = null;
  const byId = Object.fromEntries(d.stations.map(s => [s.id, s]));
  for (const w0 of d.waypoints) { const w = w0.station ? byId[w0.station] : w0; if (!w || w.lon == null) continue; if (last && Math.hypot(w.lon - last.lon, w.lat - last.lat) < 0.004) continue; pts.push([+w.lon.toFixed(4), +w.lat.toFixed(4)]); last = w; }
  routes.push({ id: r.id, name: r.name, km: r.km, countries: r.countries, line: pts, stations: d.stations.filter(s => s.passenger !== false).map(s => ({ id: s.id, n: s.name, lon: +s.lon.toFixed(4), lat: +s.lat.toFixed(4), cat: s.cat })) }); }
const st = J('data/world/stations.json').stations.filter(s => s.k === 'station').map(s => [s.n, +s.lon.toFixed(4), +s.lat.toFixed(4), s.cc]);
const out = { generated: new Date().toISOString().slice(0, 10), source: 'OSM via Overture Maps (ODbL)', routes, stations: st, stats: J('data/world/stats.json') };
fs.writeFileSync(new URL('../../data/world/map.json', import.meta.url), JSON.stringify(out)); console.log('routes', routes.length, 'stations', st.length, 'KB', Math.round(JSON.stringify(out).length / 1024));

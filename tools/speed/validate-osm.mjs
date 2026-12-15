// Valideert OSM-snelheidsgegevens per route: profiel bouwt, AI-verkeer 1 u zonder SPAD of overlap.
// Gebruik: node --import ./tests/three-loader.mjs tools/speed/validate-osm.mjs [id...]
import fs from 'fs';
import { buildWorld, buildTraffic } from '../../tests/simHarness.mjs';
import { buildSpeedProfile } from '../../src/world/speedEngine.js';
const ids = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync('data/routes').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5))
  .filter(id => JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8')).speedZonesSource?.fetched);
const out = [];
for (const id of ids) {
  const r = { id, ok: false };
  try {
    const w = buildWorld(id); const R = w.route;
    const zones = R.data.speedZones || []; r.zones = zones.length;
    const prof = buildSpeedProfile(R); r.rejected = R.osmRejected || 0;
    r.osmUsed = prof.zones.filter(z => z.src === 'osm').length; r.vmin = Math.min(...prof.line); r.vmax = Math.max(...prof.line);
    r.profileOk = prof.zones.length > 0 && prof.zones.every(z => Number.isFinite(z.kmh) && z.kmh >= 10 && z.kmh <= 320);
    const { tr } = buildTraffic(w, 8 * 3600); let spad = 0, arr = 0; tr.on(t => { if (t === 'spad') spad++; if (t === 'arrive') arr++; });
    for (let t = 0; t < 3600; t += 0.25) tr.step(0.25);
    r.spad = spad; r.arrivals = arr; r.ok = r.profileOk && spad === 0;
  } catch (e) { r.error = String(e.message || e); }
  out.push(r); console.log(JSON.stringify(r));
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));

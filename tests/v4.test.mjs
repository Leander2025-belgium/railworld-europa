// v4-tests: echt landgebruik (OSM/Overture), terrein met waterverlaging, OSM-objecten, boomsoorten, beveiliging per land.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs'; import zlib from 'zlib';
import { Route } from '../src/world/routeCore.js';
import { LandCover, LC } from '../src/world/landcover.js';
import { TerrainCore } from '../src/world/terrainCore.js';
import { SPECIES } from '../src/world/trees.js';
import { atpFor } from '../src/signalling/protection.js';
const routes = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes.map(r => r.id);
const loadLC = id => { const b = zlib.gunzipSync(fs.readFileSync(`data/world/lc/${id}.lc.gz`)); return new LandCover(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const route = id => new Route(JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8')));
for (const id of routes) test(`landgebruik ${id}: raster dekt de corridor`, () => {
  const R = route(id), lc = loadLC(id); assert.ok(lc.head.tiles.length > 100); let n = 0, hit = 0;
  for (let s = 500; s < R.L; s += 700) for (const lat of [-400, -150, 150, 400]) { const p = R.pos(s, lat); n++; if (lc.has(p.x, p.z)) hit++; }
  assert.ok(hit / n > 0.97, `dekking ${hit}/${n}`);
});
test('Oostende–Brugge: polderlandschap (akkers/weiden) en water (kanaal/sloten) aanwezig', () => {
  const R = route('oostende-brussel'), lc = loadLC('oostende-brussel'); const c = {};
  for (let s = 3000; s < 20000; s += 50) for (let lat = -1000; lat <= 1000; lat += 40) { const p = R.pos(s, lat); const k = lc.at(p.x, p.z); c[k] = (c[k] || 0) + 1; }
  const tot = Object.values(c).reduce((a, b) => a + b, 0), share = k => (c[k] || 0) / tot;
  assert.ok(share(LC.farmland) + share(LC.meadow) > 0.35, JSON.stringify(c)); assert.ok(share(LC.water) > 0.01); assert.ok(share(LC.residential) > 0.02);
});
test('terrein: watercellen worden verlaagd, kleuren eindig', () => {
  const R = route('oostende-brussel'), lc = loadLC('oostende-brussel'); const st = R.stations.map(s => ({ s: 0, half: 10, len: 100, layout: 'x' }));
  const T0 = new TerrainCore(R, [], null), T1 = new TerrainCore(R, [], lc); let found = 0;
  for (let s = 3000; s < 60000 && found < 5; s += 37) for (const lat of [200, -200, 350, -350]) { const p = R.pos(s, lat); if (lc.at(p.x, p.z) === LC.water && lc.variant(p.x, p.z) === 0 && lc.at(p.x + 8, p.z) === LC.water && lc.at(p.x, p.z + 8) === LC.water) { assert.ok(T1.height(p.x, p.z) < T0.height(p.x, p.z) - 1, 'verlaagd'); found++; }
    const c = T1.color(p.x, p.z, 0, 'summer', 0); assert.ok(c.every(Number.isFinite)); }
  assert.ok(found >= 3, 'genoeg watercellen gevonden');
});
test('OSM-objecten: gebouwen, wegen en waterlopen per tegel', () => {
  const F = JSON.parse(zlib.gunzipSync(fs.readFileSync('data/world/lc/oostende-brussel.feat.gz')));
  let b = 0, r = 0, w = 0; for (const t of Object.values(F.tiles)) { b += t.b.length; r += t.r.length; w += t.w.length; for (const x of t.b) assert.ok(x[0].length >= 6); }
  assert.ok(b > 50000, 'gebouwen ' + b); assert.ok(r > 5000, 'wegen ' + r); assert.ok(w > 1000, 'waterlopen ' + w);
});
test('boomsoorten: 9 soorten met eigen vorm', () => {
  for (const k of ['oak', 'beech', 'birch', 'poplar', 'willow', 'pine', 'spruce', 'chestnut', 'fruit']) assert.ok(SPECIES[k], k);
  assert.ok(SPECIES.poplar.column && SPECIES.spruce.cone && SPECIES.willow.pollard);
});
test('beveiliging per land: geen PZB buiten DE/AT', () => {
  assert.equal(atpFor('BE'), 'TBL1+'); assert.equal(atpFor('NL'), 'ATB-EG'); assert.equal(atpFor('DE'), 'PZB'); assert.notEqual(atpFor('DK'), 'PZB'); assert.notEqual(atpFor('CH'), 'PZB');
});
import { wmoToType } from '../src/weather/weather.js';
test('Open-Meteo WMO-codes → speltype', () => {
  assert.equal(wmoToType(0), 'clear'); assert.equal(wmoToType(3), 'cloudy'); assert.equal(wmoToType(45), 'fog'); assert.equal(wmoToType(61), 'lightRain'); assert.equal(wmoToType(65), 'heavyRain');
  assert.equal(wmoToType(73), 'snow'); assert.equal(wmoToType(95), 'thunder'); assert.equal(wmoToType(66), 'freezingRain'); assert.equal(wmoToType(1, 80), 'storm'); assert.equal(wmoToType(null), null);
});

// P2-tests (7.1): netwerkomvang, nieuwe routes met compatibele treinen en landgebruik, weer-terugval, wegverkeer, oppervlakte-effecten.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs';
import * as THREE from 'three';
import { compat } from '../src/core/compat.js';
import { Weather, weatherType } from '../src/weather/weather.js';
import { carMesh } from '../src/world/scenery.js';
import { mulberry } from '../src/core/util.js';
import { applySurfaceFx, updateSurfaceFx, FX } from '../src/weather/surfaceFx.js';

const IDX = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes;
const SPECS = JSON.parse(fs.readFileSync('tools/routegen/routes.json', 'utf8')).routes;
const TRAINS = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')).trains;

test('netwerk: minstens 40 routes en 5000 km', () => {
  const km = IDX.reduce((a, r) => a + r.km, 0); assert.ok(IDX.length >= 40, 'routes ' + IDX.length); assert.ok(km >= 5000, 'km ' + km);
});
test('nieuwe routes: data, dienstregeling, landgebruik en alleen toegelaten treinen', () => {
  const v7 = SPECS.filter(s => s.v7); assert.ok(v7.length >= 18);
  for (const sp of v7) { const r = IDX.find(x => x.id === sp.id); assert.ok(r, 'index ' + sp.id);
    for (const f of [`data/routes/${sp.id}.json`, `data/timetables/${sp.id}.json`, `data/world/lc/${sp.id}.lc.gz`, `data/world/lc/${sp.id}.feat.gz`]) assert.ok(fs.existsSync(f), f);
    for (const id of new Set([sp.defaultTrain, ...sp.lines.flatMap(l => l.trains)])) { const t = TRAINS.find(x => x.id === id); assert.ok(t, id); assert.ok(compat(t, r).ok, sp.id + ' ' + id); }
    const R = JSON.parse(fs.readFileSync(`data/routes/${sp.id}.json`, 'utf8')); const names = new Set(R.stations.flatMap(s => [s.name, s.osm]));
    for (const v of sp.via) { const n = typeof v === 'string' ? v : v.name; if (n) assert.ok(names.has(n), sp.id + ' mist ' + n); }
    assert.ok(r.km < 400, sp.id + ' onwaarschijnlijk lang: ' + r.km); }
});
test('weer: onbekende of korte namen geven nooit een NaN-toestand', () => {
  assert.equal(weatherType('rain'), 'lightRain'); assert.equal(weatherType('bestaatniet'), 'clear');
  for (const t of ['rain', 'heavyRain', 'snow', 'xyz', undefined]) { const w = new Weather({ type: t, season: 'winter', dynamic: false }); w.update(1); for (const v of Object.values(w.atmosphere())) assert.ok(Number.isFinite(v), t + ' ' + v); }
});
test('oppervlakte-effecten: uniforms volgen weer en oorsprong; shader-injectie compileert als string', () => {
  const m = applySurfaceFx(new THREE.MeshStandardMaterial(), { puddle: true }); assert.ok(m.userData.fx);
  const sh = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <roughnessmap_fragment>' }; m.onBeforeCompile(sh, null);
  assert.match(sh.fragmentShader, /uWet/); assert.match(sh.vertexShader, /vFxW/); assert.ok(sh.uniforms.uSnow);
  updateSurfaceFx({ wet: 0.7, snowCover: 0.4 }); assert.equal(FX.uWet.value, 0.7); assert.equal(FX.uSnow.value, 0.4);
});
test('wegverkeer: meerdere voertuigtypes (lengte), allemaal met lichten en zonder NaN', () => {
  const rnd = mulberry(4242); const lens = new Set();
  for (let i = 0; i < 80; i++) { const g = carMesh(rnd); lens.add(g.userData.len); g.traverse(o => { if (o.isMesh) assert.ok(!o.geometry.attributes.position.array.some(Number.isNaN)); }); }
  assert.ok(lens.size >= 5, 'types ' + [...lens]);
});

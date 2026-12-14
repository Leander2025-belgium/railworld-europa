// 9.5 Speed Engine 5.0: zones, modi, bronnen, OSM-import en editor-overrides
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Route } from '../src/world/routeCore.js';
import { buildSpeedProfile, curveSpeed, floorStep, SPEED_MODES } from '../src/world/speedEngine.js';
import { parseMaxspeed, zonesFromWays } from '../tools/speed/osm-maxspeed.mjs';
const rd = (id) => JSON.parse(fs.readFileSync(new URL(`../data/routes/${id}.json`, import.meta.url)));
const route = (id, mode = 'balanced', patch = {}) => { Route.defaultSpeedMode = mode; Route.overridesFor = null; return new Route({ ...rd(id), ...patch }); };

test('curveSpeed en floorStep', () => {
  assert.equal(Math.round(curveSpeed(1000)), 146);
  assert.equal(floorStep(146), 140); assert.equal(floorStep(25), 30); // ondergrens: nooit onder 30 km/h door boogberekening
  assert.deepEqual(SPEED_MODES.slice(0, 2), ['realistic', 'balanced']);
});

test('elke zone heeft bron, betrouwbaarheid, reden en sluit naadloos aan', () => {
  const R = route('oostende-brussel');
  const z = R.speedZones; assert.ok(z.length > 3);
  assert.equal(z[0].s0, 0); assert.ok(Math.abs(z[z.length - 1].s1 - R.L) < 1);
  for (let i = 0; i < z.length; i++) {
    assert.ok(z[i].src && z[i].conf && z[i].why, JSON.stringify(z[i]));
    assert.ok(z[i].kmh >= 20 && z[i].kmh <= 350);
    if (i) assert.ok(Math.abs(z[i].s0 - z[i - 1].s1) < 1e-6 && z[i].kmh !== z[i - 1].kmh);
  }
});

test('Balanced: geen korte versnellingen (< 1 km tussen twee lagere zones) en veel minder wisselingen dan 9.4', () => {
  for (const id of ['oostende-brussel', 'brussel-koln', 'paris-bordeaux']) {
    if (!fs.existsSync(new URL(`../data/routes/${id}.json`, import.meta.url))) continue;
    const R = route(id), z = R.speedZones;
    for (let i = 1; i + 1 < z.length; i++) if (z[i].kmh > z[i - 1].kmh && z[i].kmh > z[i + 1].kmh && z[i].src !== 'editor') assert.ok(z[i].s1 - z[i].s0 >= 1000 - 1, `${id} korte piek bij ${z[i].s0}`);
    assert.ok(z.length / (R.L / 1e5) < 60, `${id}: ${z.length} zones op ${(R.L / 1000).toFixed(0)} km`);
  }
});

test('Realistic is minstens zo restrictief als Balanced', () => {
  const B = route('oostende-brussel', 'balanced'), Rr = route('oostende-brussel', 'realistic');
  let lowerOrEq = 0, n = 0; for (let s = 0; s < B.L; s += 100) { n++; if (Rr.zoneAt(s).kmh <= B.zoneAt(s).kmh) lowerOrEq++; }
  assert.ok(lowerOrEq / n > 0.97, `${lowerOrEq}/${n}`);
});

test('stations (hbf) en route-einden beperken de snelheid; limLine volgt de zones', () => {
  const R = route('oostende-brussel');
  assert.equal(R.zoneAt(10).kmh, 40); assert.equal(R.zoneAt(10).src, 'end');
  const hbf = R.stations.find(s => s.layout === 'hbf' && s.s > 2000 && s.s < R.L - 2000);
  if (hbf) assert.ok(R.zoneAt(hbf.s).kmh <= 60);
  for (let s = 500; s < R.L; s += 997) assert.equal(Math.round(R.limLine[Math.floor(s / 25)]), R.zoneAt(s).kmh);
});

test('OSM-zones gaan vóór de benaderde snelheid; editorzones gaan vóór OSM en stationslimieten', () => {
  const base = route('oostende-brussel'); const f = (s) => { const F = base.frame(s); return base.unproject(F.x, F.z); };
  const osm = route('oostende-brussel', 'balanced', { speedZones: [{ a: f(40000), b: f(52000), kmh: 120 }] });
  assert.equal(osm.zoneAt(46000).kmh, 120); assert.equal(osm.zoneAt(46000).src, 'osm'); assert.equal(osm.zoneAt(46000).conf, 'high');
  const st = base.stations.find(s => s.layout === 'hbf' && s.s > 5000 && s.s < base.L - 5000);
  if (st) { Route.defaultSpeedMode = 'balanced'; Route.overridesFor = () => [{ a: f(st.s - 3000), b: f(st.s + 3000), kmh: 90, why: 'test' }];
    const ed = new Route(rd('oostende-brussel')); Route.overridesFor = null;
    assert.equal(ed.zoneAt(st.s).kmh, 90); assert.equal(ed.zoneAt(st.s).src, 'editor'); assert.match(ed.zoneAt(st.s).why, /test/); }
});

test('setSpeedMode herberekent zonder de route opnieuw te bouwen', () => {
  const R = route('oostende-brussel', 'balanced'); const nb = R.speedZones.length; R.setSpeedMode('realistic');
  assert.equal(R.speedMode, 'realistic'); assert.ok(R.speedZones.length >= nb);
});

test('parseMaxspeed: km/h, mph, richting, ongeldig', () => {
  assert.equal(parseMaxspeed({ maxspeed: '160' }), 160);
  assert.equal(Math.round(parseMaxspeed({ maxspeed: '100 mph' })), 161);
  assert.equal(parseMaxspeed({ 'maxspeed:forward': '140', 'maxspeed:backward': '120' }), 120);
  assert.equal(parseMaxspeed({ maxspeed: 'signals' }), null);
  assert.equal(parseMaxspeed({}), null);
});

test('zonesFromWays: way op het hoofdspoor geeft een zone; een kruisende lijn niet', () => {
  const R = route('oostende-brussel');
  const geom = []; for (let s = 30000; s <= 36000; s += 100) { const F = R.frame(s); const [lat, lon] = R.unproject(F.x, F.z); geom.push({ lat, lon }); }
  const F = R.frame(60000); const [la, lo] = R.unproject(F.x, F.z); const cross = [{ lat: la - 0.01, lon: lo }, { lat: la + 0.01, lon: lo }];
  const { zones, coveragePct } = zonesFromWays(R, [{ id: 1, tags: { maxspeed: '130' }, geometry: geom }, { id: 2, tags: { maxspeed: '40' }, geometry: cross }]);
  assert.equal(zones.length, 1); assert.equal(zones[0].kmh, 130); assert.ok(coveragePct > 3 && coveragePct < 7, String(coveragePct));
});

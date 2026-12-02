// Node-tests (node --test tests/): pure simulatiemodules zonder browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld, buildTraffic, readJSON } from './simHarness.mjs';
import { TrainPhysics, SteamBoiler } from '../src/physics/trainPhysics.js';
import { PZB, SIFA, LZB } from '../src/signalling/protection.js';
import { SaveStore } from '../src/save/save.js';
import { Weather } from '../src/weather/weather.js';

const W = buildWorld();
const spec = id => W.catalog.byId[id];
function accelerate(id, secs, grade = 0, adhesion = 1) { const p = new TrainPhysics(spec(id)); p.ctl.power = 1; for (let t = 0; t < secs; t += 0.1) p.step(0.1, { grade, adhesion }); return p; }
function brakeDist(id, v0, emergency = false) { const p = new TrainPhysics(spec(id)); p.v = v0; let d = 0; if (emergency) p.ctl.emergency = true; else p.ctl.brake = 1; for (let t = 0; t < 600 && p.v > 0.01; t += 0.05) d += p.step(0.05, {}); return d; }

test('route uit OSM-geometrie (~180 km incl. uitloop) met 16 stations/haltes + Maschen', () => {
  assert.ok(W.route.exact, 'exacte geometrie');
  assert.ok(W.route.L > 175000 && W.route.L < 190000, 'lengte ' + W.route.L);
  assert.equal(W.infra.stations.length, 17);
  assert.ok(W.route.bridges.length >= 5, 'OSM-bruggen ' + W.route.bridges.length);
});
test('hellingen blijven realistisch (< 1,35 % na DEM-glad)', () => { let mg = 0; for (let s = 200; s < W.route.L - 200; s += 50) mg = Math.max(mg, Math.abs(W.route.grade(s))); assert.ok(mg < 0.0135, 'max ' + mg); });
test('S-Bahn trekt sneller op dan een goederentrein', () => { const s = accelerate('br423', 30), g = accelerate('br185', 30); assert.ok(s.v > g.v * 2, `${s.v} vs ${g.v}`); });
test('ICE 3 haalt > 250 km/h op vlak spoor binnen 8 minuten', () => { const p = accelerate('ice3', 480); assert.ok(p.v * 3.6 > 250, String(p.v * 3.6)); });
test('remweg goederentrein (G) veel langer dan ICE', () => { const f = brakeDist('br185', 100 / 3.6), i = brakeDist('ice4', 100 / 3.6); assert.ok(f > i * 1.6, `${f} vs ${i}`); });
test('noodremming korter dan bedrijfsremming', () => { assert.ok(brakeDist('ice3', 200 / 3.6, true) < brakeDist('ice3', 200 / 3.6)); });
test('lage adhesie veroorzaakt wielslip bij loc zonder slipbeveiliging', () => { const p = new TrainPhysics(spec('br103')); p.ctl.power = 1; let slip = false; for (let t = 0; t < 10; t += 0.1) { p.step(0.1, { adhesion: 0.4 }); slip ||= p.slip; } assert.ok(slip); });
test('helling vertraagt een zware trein', () => { const flat = accelerate('br185', 120, 0), up = accelerate('br185', 120, 0.008); assert.ok(up.v < flat.v); });
test('ED-rem levert energie terug (recuperatie)', () => { const p = new TrainPhysics(spec('ice4')); p.v = 40; p.ctl.brake = 0.5; for (let t = 0; t < 20; t += 0.1) p.step(0.1, {}); assert.ok(p.energyRegen > 1); });
test('stoomketel: druk zakt bij volle regulateur zonder stoken', () => { const b = new SteamBoiler(); b.autoFireman = false; b.firing = 0; b.fire = 0; b.regulator = 1; b.cutoff = 0.7; const p0 = b.p; for (let t = 0; t < 300; t++) b.step(1, 20, 0); assert.ok(b.p < p0 - 2); });
test('PZB: geen Wachsam binnen 4 s → dwangremming', () => { const z = new PZB(); z.magnet(1000, true, { v: 30 }); for (let t = 0; t < 5; t += 0.1) z.step(0.1, { v: 30 }); assert.ok(z.emergency); });
test('PZB: 1000 Hz bewaking 85 km/h na 23 s', () => { const z = new PZB(); z.magnet(1000, true, { v: 40 }); z.wachsam(); for (let t = 0; t < 26; t += 0.1) z.step(0.1, { v: 100 / 3.6 }); assert.ok(z.emergency); });
test('PZB: 2000 Hz bij rood → direct remmen', () => { const z = new PZB(); z.magnet(2000, true, { v: 10 }); assert.ok(z.emergency); });
test('SIFA remt na 35 s zonder bevestiging', () => { const s = new SIFA(); for (let t = 0; t < 36; t += 0.5) s.step(0.5, 20); assert.equal(s.state, 'brake'); });
test('LZB: remcurve naar rood sein', () => { const l = new LZB(); l.update({ v: 55 }, [{ dist: 800, v: 0 }], true, true); assert.ok(l.active && l.vPerm < 120 && l.vPerm > 60, String(l.vPerm)); });
test('interlocking: rijweg geweigerd op bezet spoor', () => {
  const st = W.infra.stationById['uelzen']; const tr = W.infra.mainTrack(st, 1);
  const a = { id: 'A', dir: 1, sFront: tr.stopS, len: 200, assign: { uelzen: tr } }, b = { id: 'B', dir: 1, sFront: st.s - 3000, len: 200, assign: {} };
  W.ilk.updateOccupancy([a, b]); assert.ok(W.ilk.setEntry(st, 1, b, tr)); assert.equal(W.ilk.setEntry(st, 1, b, W.infra.tracksOf(st, 1).find(x => !x.main)), null);
  W.ilk.cancelEntry(st, 1); W.ilk.updateOccupancy([]);
});
test('dienstregeling: honderden ritten met oplopende tijden', () => { const { runs } = buildTraffic(W, 7 * 3600); assert.ok(runs.length > 300); for (const r of runs.slice(0, 50)) for (let k = 1; k < r.stops.length; k++) if (r.stops[k].arr && r.stops[k - 1].dep) assert.ok(r.stops[k].arr > r.stops[k - 1].dep); });
test('verkeer: 2 uur simulatie zonder roodseinpassage of botsing', () => {
  const w2 = buildWorld(); const { tr } = buildTraffic(w2, 16 * 3600); let spad = 0, overlap = 0, arrivals = 0;
  tr.on((type) => { if (type === 'spad') spad++; if (type === 'arrive') arrivals++; });
  for (let k = 0; k < 2 * 3600 / 0.25; k++) { tr.step(0.25); if (k % 80 === 0) for (const d of [1, -1]) { const ts = tr.trains.filter(t => t.dir === d).sort((a, b) => d * (a.sFront - b.sFront)); for (let i = 1; i < ts.length; i++) { const gap = d * (ts[i].rearS - ts[i - 1].sFront); const st = w2.infra.stations.find(s => Math.abs(s.s - ts[i].sFront) < s.platLen / 2 + s.maxTrans + 300 && ts[i].assign[s.id] && ts[i - 1].assign[s.id] && ts[i].assign[s.id] !== ts[i - 1].assign[s.id]); if (gap < 0 && !st) overlap++; } } }
  assert.equal(spad, 0, 'roodseinpassages'); assert.equal(overlap, 0, 'overlappingen'); assert.ok(arrivals > 100, 'aankomsten ' + arrivals);
});
test('opslag: slots, autosave en migratie van v1-records', () => {
  const mem = new Map(); const st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), get length() { return mem.size; }, key: i => [...mem.keys()][i] };
  st.setItem('ts_best_ice3', '1234'); const S = new SaveStore(st);
  assert.ok(S.save('auto', { mode: 'driver', gameTime: 100 })); assert.equal(S.load('auto').gameTime, 100); assert.equal(S.latest().id, 'auto'); assert.equal(S.career().legacy.ice3, 1234);
});
test('weer beïnvloedt adhesie', () => { const w = new Weather({ season: 'autumn', type: 'heavyRain', dynamic: false }); for (let i = 0; i < 600; i++) w.update(1); assert.ok(w.adhesion() < 0.8); const ice = new Weather({ season: 'winter', type: 'freezingRain', dynamic: false }); ice.update(1); assert.ok(ice.adhesion() <= 0.45); });

// 9.2 Live Railway Traffic 2.0: koppeling echte vertrekken → AI-ritten, projectie van posities op het spoor
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld, buildTraffic } from './simHarness.mjs';
import { matchDepartures, applyLive, snapVehicle, sameDest } from '../src/live/liveSync.js';

const w = buildWorld('oostende-brussel');
test('bestemmingen vergelijken', () => { assert.ok(sameDest('Antwerpen-Centraal', 'Antwerpen')); assert.ok(sameDest('Brussel-Zuid', 'Brussel Zuid')); assert.equal(sameDest('Gent', 'Brugge'), false); });

test('echte vertraging, afschaffing en perronwijziging sturen gesimuleerde ritten', () => {
  const { runs, tr } = buildTraffic(w, 8 * 3600);
  const st = w.infra.stations.find(s => /brugge/i.test(s.id)); assert.ok(st);
  const future = runs.filter(r => !r.spawned && !r.freight && r.stops.some(x => x.station === st.id && x.dep != null && x.dep > tr.time + 1800)).slice(0, 3);
  assert.ok(future.length >= 2, 'ritten gevonden');
  const dep = (r) => r.stops.find(x => x.station === st.id).dep;
  const items = [{ time: dep(future[0]) + 60, delay: 420, dest: future[0].dest, platform: null, canceled: false, train: 'IC 1' }, { time: dep(future[1]) - 30, delay: 0, dest: future[1].dest, canceled: true, train: 'IC 2' }];
  const ms = matchDepartures(runs, st.id, items); assert.equal(ms.length, 2); assert.equal(ms[0].run, future[0]); assert.equal(ms[1].run, future[1]);
  const sp0 = future[0].spawnTime; const r0 = applyLive(ms[0], tr, st, new Map()); assert.equal(future[0].spawnTime, sp0 + 420); assert.match(r0.changes[0], /\+7 min/);
  applyLive(ms[0], tr, st, new Map()); assert.equal(future[0].spawnTime, sp0 + 420, 'niet dubbel toegepast');
  applyLive(ms[1], tr, st, new Map()); assert.equal(future[1].cancelled, true);
  // te ver uit elkaar of andere bestemming → geen koppeling
  assert.equal(matchDepartures(runs, st.id, [{ time: dep(future[2]) + 900, dest: future[2].dest }]).filter(m => m.run === future[2]).length, 0);
  // perronwijziging naar een bestaand perronspoor
  const alt = st.tracks.find(t => t.dir === future[2].dir && t.platform && t.id !== future[2].stops.find(x => x.station === st.id).trackId);
  if (alt) { const pc = new Map(); const m = matchDepartures(runs, st.id, [{ time: dep(future[2]), dest: future[2].dest, platform: String(alt.no) }])[0]; applyLive(m, tr, st, pc); assert.equal(pc.get(st.id + '|' + future[2].id), alt.id); }
});

test('live positie wordt op het spoor geprojecteerd; ver ervandaan → niet op de route', () => {
  const st = w.route.data.stations[3]; const v = snapVehicle(w.route, { id: 'x', lat: st.lat, lon: st.lon, kind: 'gps' });
  assert.ok(v.onRoute && Number.isFinite(v.s) && v.dist < 80); assert.equal(v.kind, 'gps');
  assert.equal(snapVehicle(w.route, { id: 'y', lat: st.lat + 0.2, lon: st.lon, kind: 'estimated' }).onRoute, false);
  assert.equal(snapVehicle(w.route, { id: 'z', lat: st.lat, lon: st.lon, kind: 'raar' }).kind, 'unknown');
});

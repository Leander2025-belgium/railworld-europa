// 9.0 prestatietest en energiebesparing: pure logica (statistiek, advies, camerapad, batterijbeslissing).
import test from 'node:test'; import assert from 'node:assert/strict';
import { frameStats, recommend, benchPose, BENCH } from '../src/core/benchmark.js';
import { ecoDecide, watchBattery, BATT } from '../src/core/energy.js';

test('frameStats: gemiddelde, percentielen en 1%-low', () => {
  const ms = [...Array(990).fill(16.7), ...Array(10).fill(50)];
  const s = frameStats(ms);
  assert.equal(s.frames, 1000); assert.equal(s.p50, 16.7); assert.equal(s.p99, 50); assert.equal(s.low1Fps, 20);
  assert.ok(Math.abs(s.avgFps - 1000 * 1000 / (990 * 16.7 + 500)) < 0.1); assert.equal(s.over33, 0.01);
  assert.deepEqual(frameStats([]), { frames: 0 }); assert.equal(frameStats([NaN, -1, 10]).frames, 1);
});

test('recommend: zwaarste profiel dat 60 haalt, anders 30, anders lichtste', () => {
  const mk = (profile, ft) => ({ profile, stats: frameStats(Array(600).fill(ft)) });
  assert.deepEqual(recommend([mk('m4battery', 16.7), mk('m4balanced', 16.7), mk('m4quality', 25)]), { profile: 'm4balanced', fps: 60 });
  assert.deepEqual(recommend([mk('m4battery', 25), mk('m4balanced', 40), mk('m4quality', 60)]), { profile: 'm4battery', fps: 30 });
  assert.deepEqual(recommend([mk('m4battery', 60), mk('m4balanced', 80)]), { profile: 'm4battery', fps: null });
  // haperingen: gemiddelde goed maar 1%-low slecht → niet geschikt voor 60
  const spiky = { profile: 'm4quality', stats: frameStats([...Array(580).fill(14), ...Array(20).fill(80)]) };
  assert.equal(recommend([mk('m4battery', 16), spiky]).profile, 'm4battery');
});

test('benchPose volgt de route vooruit en blijft binnen de route', () => {
  const R = { L: 5000, pos: (s, lat, h) => ({ x: s, y: h, z: lat }), heading: () => 0 };
  const a = benchPose(R, 1000, 0), b = benchPose(R, 1000, 10);
  assert.equal(b.s - a.s, BENCH.speed * 10); assert.ok(a.y > 5 && a.y < 25); assert.equal(a.yaw, Math.PI);
  assert.equal(benchPose(R, 1000, 1e5).s, 4950);
});

test('energiebesparing: aan/uit/automatisch op batterij', async () => {
  assert.equal(ecoDecide('on'), true); assert.equal(ecoDecide(true), true); assert.equal(ecoDecide('off'), false); assert.equal(ecoDecide(undefined), false);
  assert.equal(ecoDecide('auto', { known: false }), false);
  assert.equal(ecoDecide('auto', { known: true, charging: false, level: 0.3 }), true);
  assert.equal(ecoDecide('auto', { known: true, charging: true, level: 0.3 }), false);
  assert.equal(ecoDecide('auto', { known: true, charging: false, level: 0.8 }), false);
  assert.equal(await watchBattery({}), false);
  assert.equal(await watchBattery({ getBattery: async () => ({ charging: false, level: 0.2, addEventListener() { } }) }), true);
  assert.deepEqual({ ...BATT }, { known: true, charging: false, level: 0.2 });
});

test('wind in vegetatie volgt het weer: mist bijna windstil, helder ≈ vroeger vaste waarde, storm sterk', async () => {
  const { windFromWeather } = await import('../src/world/vegetation.js'); const { WEATHER_TYPES } = await import('../src/weather/weather.js').catch(() => ({}));
  const W = { time: { value: 0 }, strength: { value: 0 } };
  const fog = windFromWeather(W, { wind: 0.05 }), clear = windFromWeather(W, { wind: 0.25 }), storm = windFromWeather(W, { wind: 1.3 });
  assert.ok(fog < 0.2 && Math.abs(clear - 0.4) < 0.05 && storm > 1.4, `${fog} ${clear} ${storm}`); void WEATHER_TYPES;
  let max = 0; for (let t = 0; t < 120; t += 0.5) max = Math.max(max, windFromWeather({ time: { value: t }, strength: { value: 0 } }, { wind: 1.3 }));
  assert.ok(max > storm * 1.1 && max <= storm * 1.26, 'vlagen ' + max);
});

test('binnenvaart: alleen vaarbanen in breed water, schepen volgen de baan en keren aan het einde', async () => {
  const { wideLanes, laneAt, updateShip } = await import('../src/world/ships.js');
  // rivier langs x-as van 0..3000 m; breed water alleen tussen x=500 en 2500 (|z| < 60), daarbuiten smalle beek (|z| < 5)
  const isW = (x, z) => (x > 500 && x < 2500) ? Math.abs(z) < 60 : Math.abs(z) < 5;
  const L = wideLanes([[0, 0], [1500, 0], [3000, 0]], isW); assert.equal(L.length, 1);
  assert.ok(L[0].pts[0][0] >= 500 && L[0].pts[0][0] < 560 && L[0].len > 1850 && L[0].len < 2001, JSON.stringify([L[0].pts[0], L[0].len]));
  assert.equal(wideLanes([[0, 0], [3000, 0]], (x, z) => Math.abs(z) < 5).length, 0, 'beek: geen schepen');
  const o = laneAt(L[0], 100); assert.ok(Math.abs(o.x - (L[0].pts[0][0] + 100)) < 1e-6 && o.h === 0);
  const mesh = { position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, rotation: {} };
  const S = { mesh, lane: L[0], d: L[0].len - 60, dir: 1, v: 4, half: 50, wait: 0, bx: 0, bz: 0, T: null, o: {} };
  updateShip(S, 5); assert.equal(S.d, L[0].len - 50); assert.ok(S.wait > 0); updateShip(S, 41); assert.equal(S.dir, -1);
  const d0 = S.d; updateShip(S, 10); assert.ok(Math.abs(S.d - (d0 - 40)) < 1e-6); assert.ok(Math.abs(S.mesh.rotation.y - Math.PI) < 1e-9, 'achteruit = 180° gedraaid');
});

test('binnenvaart: spawnShips bouwt schepen in een chunk (brede waterloop) en geen in een beek', async () => {
  const THREE = await import('three'); const { spawnShips } = await import('../src/world/ships.js'); const { LC } = await import('../src/world/landcover.js');
  const mk = (wide) => ({ lc: { at: (x, z) => (Math.abs(z) < (wide ? 80 : 4) ? LC.water : 0) }, terrain: { natural: () => 3, near: () => 0, corridorHalf: () => 12 }, route: { nearest: () => null } });
  const g = new THREE.Group(), dyn = {}; const n = spawnShips(mk(true), { i: 3, bx: 100, bz: 0 }, g, dyn, [[[0, 0], [6000, 0]]]);
  assert.ok(n >= 1 && dyn.ships.length === n && g.children.length === n, 'schepen ' + n);
  for (const S of dyn.ships) { assert.ok(Math.abs(S.mesh.position.y - 2.45) < 1e-6); assert.ok(S.mesh.position.x + 100 >= 0 && S.mesh.position.x + 100 <= 6000); assert.ok(S.mesh.geometry.userData.shared); }
  assert.equal(spawnShips(mk(false), { i: 3, bx: 0, bz: 0 }, new THREE.Group(), {}, [[[0, 0], [6000, 0]]]), 0);
});
test('10.0 benchmark: stationsscenario en CSV-export', async () => {
  const { SCENES, stationPose, benchCsv } = await import('../src/core/benchmark.js');
  assert.equal(SCENES.station.from, 'gent-sint-pieters'); assert.ok(SCENES.station.hour >= 7 && SCENES.station.hour <= 9, 'spits');
  const a = stationPose(0, 300, 10), b = stationPose(5, 300, 10); assert.equal(a.p[1], 1.7); assert.ok(Math.abs(a.p[0]) < 150 && Math.abs(b.p[0]) < 150, 'blijft op het perron'); assert.notDeepEqual(a.look, b.look);
  const csv = benchCsv({ scene: 'station', results: [{ renderer: 'webgl2', profile: 'high', ft: [16.7, 20.1], cpu: [3.2, 4.1] }] }).trim().split('\n');
  assert.equal(csv.length, 3); assert.equal(csv[0], 'renderer;profiel;scenario;frame;frametijd_ms;cpu_ms'); assert.equal(csv[2], 'webgl2;high;station;1;20.10;4.10');
});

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

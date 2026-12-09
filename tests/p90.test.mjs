// 9.0-tests: nieuwe weertypes, live-weer-mapping, profielen, auto-exposure, routegen-uitsluiting, framerate-onafhankelijke fysica.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { Weather, WEATHER_TYPES, wmoToType, weatherType } from '../src/weather/weather.js';
import { PROFILES } from '../src/core/settings.js';

test('9.0 weer: motregen, hagel en rijp bestaan en beïnvloeden adhesie', () => {
  for (const k of ['drizzle', 'hail', 'frost']) assert.ok(WEATHER_TYPES[k], k);
  const f = new Weather({ season: 'winter', type: 'frost', dynamic: false }); for (let i = 0; i < 200; i++) f.update(10);
  assert.ok(f.rime > 0.9 && f.adhesion() < 0.8, 'rijp verlaagt adhesie');
  const c = new Weather({ season: 'summer', type: 'clear', dynamic: false }); for (let i = 0; i < 200; i++) c.update(10);
  assert.ok(c.adhesion() > f.adhesion());
  assert.equal(weatherType('hagel'), 'hail'); assert.equal(weatherType('motregen'), 'drizzle');
});
test('9.0 live weer: WMO-codes → motregen, hagel, vorst; offline-terugval blijft null', () => {
  assert.equal(wmoToType(53), 'drizzle'); assert.equal(wmoToType(96), 'hail'); assert.equal(wmoToType(0, 5, -4), 'frost'); assert.equal(wmoToType(0, 5, 10), 'clear'); assert.equal(wmoToType(null), null);
});
test('9.0 profielen: Battery Saver … Extreme Reality aanwezig met labels', () => {
  const nl = JSON.parse(fs.readFileSync('data/i18n/nl.json', 'utf8'));
  for (const p of ['battery', 'low', 'medium', 'high', 'ultra', 'cinematic', 'extreme', 'm4battery', 'm4balanced', 'm4quality']) { assert.ok(PROFILES[p], p); assert.ok(nl['prof.' + p], 'label ' + p); }
  assert.ok(PROFILES.extreme.view >= PROFILES.ultra.view);
});
test('9.0 auto-exposure: helder beeld verlaagt, donker beeld verhoogt de belichting (begrensd)', async () => {
  const { EyeAdapt } = await import('../src/rendering/eyeAdapt.js');
  const mk = (v) => ({ getContext: () => ({ canvas: { width: 640, height: 360 }, FRAMEBUFFER: 0, RGBA: 0, UNSIGNED_BYTE: 0, bindFramebuffer() { }, readPixels(x, y, w, h, a, b, buf) { buf.fill(v); } }) });
  const run = (v) => { const e = new EyeAdapt(); let t = 0; const now = performance.now; performance.now = () => (t += 100); try { for (let i = 0; i < 200; i++) e.meter(mk(v)); } finally { performance.now = now; } return e.k; };
  const bright = run(250), dark = run(8);
  assert.ok(bright < 1 && dark > 1, `${bright} ${dark}`); assert.ok(bright >= 0.7 && dark <= 1.7);
});
test('9.0 routes: ≥ 70 routes, nieuwe routes gemarkeerd, geen dubbele id\'s', () => {
  const idx = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes; const ids = idx.map(r => r.id);
  assert.equal(new Set(ids).size, ids.length); assert.ok(ids.length >= 70, String(ids.length));
  const specs = JSON.parse(fs.readFileSync('tools/routegen/routes.json', 'utf8')).routes; assert.ok(specs.filter(s => s.v90).length >= 28);
  for (const s of specs.filter(s => s.v90)) assert.ok(ids.includes(s.id), s.id);
});
test('9.0 fysica framerate-onafhankelijk: 30, 60, 144 fps en haperende frames geven hetzelfde resultaat (vaste stap 1/30 s + accumulator)', async () => {
  const { buildWorld } = await import('./simHarness.mjs'); const { TrainPhysics } = await import('../src/physics/trainPhysics.js');
  const W = buildWorld(); const SIM_DT = 1 / 30;
  const run = (frames) => { const p = new TrainPhysics(W.catalog.byId.ice3); p.ctl.power = 1; let acc = 0, t = 0, s = 0, k = 0;
    while (t < 120) { const dt = frames[k++ % frames.length]; t += dt; acc += dt; let n = 0; while (acc >= SIM_DT && n < 40) { s += p.step(SIM_DT, { adhesion: 0.9 }) || 0; acc -= SIM_DT; n++; } if (p.v > 0 && t > 60) p.ctl.power = 0, p.ctl.brake = 0.6; }
    return p.v; };
  const v30 = run([1 / 30]), v60 = run([1 / 60]), v144 = run([1 / 144]), vJit = run([1 / 60, 1 / 20, 1 / 90, 0.11]);
  for (const v of [v60, v144, vJit]) assert.ok(Math.abs(v - v30) < 0.35, `${v30} vs ${v}`);
});

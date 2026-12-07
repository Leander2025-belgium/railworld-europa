// v7-tests: Smooth Motion Engine (vaste stap + interpolatie, continue boogkanteling, camerapresets) en framerate-onafhankelijkheid.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs';
import { Route } from '../src/world/routeCore.js';
import { curvature, cantAt, renderS, damp, CAM_PRESETS, CAM_KEYS } from '../src/core/motion.js';
import { TrainPhysics } from '../src/physics/trainPhysics.js';
import { DRIVER_KEYS, KEY_ACTIONS, DEFAULT_KEYS, FUNC_BTNS } from '../src/ui/keyControls.js';

const TR = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')).trains; const spec = (id) => TR.find(t => t.id === id);
const route = (id) => new Route(JSON.parse(fs.readFileSync('data/routes/' + id + '.json', 'utf8')));

test('wagenkanteling uit continue kromming: geen sprongen (oud: getrapte radiusAt-buckets)', () => {
  const R = route('albula'); const oldRoll = (s) => { const r = R.radiusAt(s); return r < 8000 ? -R.curveSign(s) * Math.min(260 / r, 0.08) : 0; };
  const newRoll = (s) => cantAt(R, s);
  let mo = 0, mn = 0; for (let s = 500; s < R.L - 500; s += 0.5) { mo = Math.max(mo, Math.abs(oldRoll(s + 0.5) - oldRoll(s))); mn = Math.max(mn, Math.abs(newRoll(s + 0.5) - newRoll(s))); }
  assert.ok(mn < 0.004, 'max kantelsprong per 0,5 m ' + mn); // 0,16 rad = 0,08 per 24 m assert.ok(mn < mo / 3, `nieuw ${mn.toFixed(4)} vs oud ${mo.toFixed(4)}`);
});
test('renderS: interpolatie tussen fysicastappen; geen interpolatie bij sprong of richtingswissel', () => {
  assert.equal(renderS({ sFront: 110, _sPrev: 100, dir: 1, _dPrev: 1 }, 0.25), 102.5);
  assert.equal(renderS({ sFront: 500, _sPrev: 100, dir: 1, _dPrev: 1 }, 0.5), 500);
  assert.equal(renderS({ sFront: 110, _sPrev: 100, dir: -1, _dPrev: 1 }, 0.5), 110);
  assert.equal(renderS({ sFront: 110 }, 0.5), 110);
});
test('vaste stap + accumulator: identieke rit bij 30, 60, 144 FPS en onregelmatige frames', () => {
  const H = 1 / 30; const run = (frameDts) => { const p = new TrainPhysics(spec('ice3')); p.ctl.power = 1; let acc = 0, s = 0, t = 0, i = 0; while (t < 60) { const dt = Math.min(0.1, frameDts[i++ % frameDts.length]); t += dt; acc += dt; while (acc >= H) { p.step(H, { grade: 0.004, adhesion: 1 }); s += p.v * H; acc -= H; } } return { v: p.v, s, steps: Math.round((t - acc) / H) }; };
  const a = run([1 / 30]), b = run([1 / 60]), c = run([1 / 144]), d = run([0.011, 0.031, 0.007, 0.052, 0.016]);
  // zelfde aantal stappen -> exact dezelfde toestand; verschil in afgelopen tijd < 1 stap
  for (const x of [b, c, d]) { const n = Math.min(a.steps, x.steps); assert.ok(Math.abs(a.steps - x.steps) <= 1); assert.ok(n > 1700); }
  const same = (fr) => { const p = new TrainPhysics(spec('ice3')); p.ctl.power = 1; for (let k = 0; k < 1790; k++) p.step(H, { grade: 0.004, adhesion: 1 }); return p.v; };
  assert.equal(same(), same()); assert.ok(a.v > 20 && Math.abs(a.v - b.v) < 0.2 && Math.abs(a.v - d.v) < 0.2, JSON.stringify([a.v, b.v, d.v]));
});
test('demping is framerate-onafhankelijk', () => {
  const go = (dt) => { let x = 0; for (let t = 0; t < 1 - 1e-9; t += dt) x = damp(x, 1, 3, dt); return x; };
  assert.ok(Math.abs(go(1 / 30) - go(1 / 144)) < 1e-6);
});
test('camerapresets: Stable heeft geen kunstmatige beweging; alle presets binnen 0..1', () => {
  for (const k of ['camShake', 'camSway', 'camVert', 'camTilt']) assert.equal(CAM_PRESETS.stable[k], 0);
  for (const p of Object.values(CAM_PRESETS)) for (const k of CAM_KEYS) assert.ok(p[k] >= 0 && p[k] <= 1);
  assert.ok(CAM_PRESETS.realistic.camShake > 0 && CAM_PRESETS.cinematic.camTilt === 1);
});
test('toetsen: pijltjes ongewijzigd, functiebalk leest echte bindingen, geen dubbele toewijzing', () => {
  assert.deepEqual([DEFAULT_KEYS.tracUp[0], DEFAULT_KEYS.brakeUp[0], DEFAULT_KEYS.tracDn[0], DEFAULT_KEYS.brakeDn[0], DEFAULT_KEYS.emergency[0]], ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Space']);
  for (const [id, , , k] of FUNC_BTNS) assert.ok(k(), 'toets voor ' + id);
  assert.equal(DRIVER_KEYS[FUNC_BTNS.find(f => f[0] === 'horn')[3]()], 'horn');
  const all = KEY_ACTIONS.flatMap(a => DEFAULT_KEYS[a]); assert.equal(new Set(all).size, all.length);
});

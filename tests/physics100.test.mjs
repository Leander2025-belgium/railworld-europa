// 10.0 Railway Physics 5.0 – wind: componenten, luchtweerstand met kop-/zijwind, effect op de rijfysica, live richting
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { windComponents, aeroKN, windVec, windMsFromLevel, K_YAW } from '../src/physics/wind100.js';
import { TrainPhysics } from '../src/physics/trainPhysics.js';
import { Weather } from '../src/weather/weather.js';
import fs from 'node:fs';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);

test('windvector: noordenwind (0°) waait naar het zuiden (+z), westenwind (270°) naar het oosten (+x)', () => {
  const n = windVec(10, 0); near(n.x, 0); near(n.z, 10); const w = windVec(10, 270); near(w.x, 10, 1e-9); near(w.z, 0, 1e-9);
});
test('componenten: trein rijdt naar het oosten (heading 0, dir +1)', () => {
  near(windComponents(10, 90, 0, 1).head, 10); near(windComponents(10, 90, 0, 1).cross, 0); // oostenwind = tegenwind
  near(windComponents(10, 270, 0, 1).head, -10); // westenwind = meewind
  near(windComponents(10, 0, 0, 1).cross, 10); near(windComponents(10, 0, 0, 1).head, 0); // noordenwind = zuivere zijwind
  near(windComponents(10, 90, 0, -1).head, -10); // tegengestelde rijrichting: oostenwind waait mee
  const c = windComponents(10, 45, 0, 1); near(Math.hypot(c.head, c.cross), 10, 1e-9);
});
test('luchtweerstand: zonder wind exact C·v², tegenwind meer, meewind minder, zijwind meer (K_YAW)', () => {
  const C = 0.0006; near(aeroKN(C, 160), C * 160 * 160); assert.ok(aeroKN(C, 160, 30) > aeroKN(C, 160)); assert.ok(aeroKN(C, 160, -30) < aeroKN(C, 160));
  const va = 160, cr = va * Math.tan(20 * Math.PI / 180); near(aeroKN(C, 160, 0, cr) / aeroKN(C, 160), 1 + K_YAW * Math.sin(20 * Math.PI / 180) ** 2, 1e-9);
  assert.ok(aeroKN(C, 0, 0, 50) === 0 || aeroKN(C, 0, 0, 50) > 0);
});
test('rijfysica: ICE 3 op 250 km/h – tegenwind 50 km/h vertraagt meer dan windstil, meewind minder', () => {
  const spec = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')); const all = Array.isArray(spec) ? spec : spec.trains || Object.values(spec); const sp = all.find(t => t.id === 'ice3') || all.find(t => /ice/.test(t.id));
  const decel = (head) => { const P = new TrainPhysics(sp); P.v = 250 / 3.6; P.ctl.power = 0; P.ctl.brake = 0; P.ctl.edEnabled = false; const v0 = P.v; for (let i = 0; i < 100; i++) P.step(0.05, { grade: 0, radius: 99999, adhesion: 1, windHead: head, windCross: 0 }); return v0 - P.v; };
  const d0 = decel(0), dH = decel(50), dT = decel(-50); assert.ok(dH > d0 * 1.2, `tegenwind ${dH} > ${d0}`); assert.ok(dT < d0 * 0.85, `meewind ${dT} < ${d0}`);
});
test('weer: windState gebruikt gemeten wind (live) en anders het niveau van de weertoestand (gesimuleerd)', () => {
  const W = new Weather({ type: 'heavyRain', season: 'autumn' }); let s = W.windState(0); assert.equal(s.live, false); assert.ok(s.ms >= windMsFromLevel(W.s.wind) * 0.99);
  W.applyLive({ wind: 36, windDir: 90 }); s = W.windState(0); assert.equal(s.live, true); near(s.ms, 10, 1e-9); assert.equal(s.dir, 90);
});

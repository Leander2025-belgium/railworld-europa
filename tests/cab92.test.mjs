// 9.2 Professional Cab: koude start en moeilijkheidsgraden
import test from 'node:test'; import assert from 'node:assert/strict';
import { Startup, levelOf, LEVELS, MR_MAX } from '../src/gameplay/coldStart.js';

const run = (S, D, sec) => { let msg = []; for (let t = 0; t < sec; t += 0.1) { const k = S.step(0.1, D); if (k) msg.push(k); } return msg; };

test('vier moeilijkheidsgraden; Normaal = advanced (compatibel met oude opslag)', () => {
  assert.deepEqual(LEVELS, ['beginner', 'advanced', 'realistic', 'expert']); assert.equal(levelOf('normaal'), 'advanced'); assert.equal(levelOf('xyz'), 'advanced');
  for (const l of ['beginner', 'advanced']) { const S = new Startup(l); const D = { panto: true, mainSwitch: true, reverser: 1 }; assert.ok(S.ready(D), l + ' klaar'); assert.equal(S.airBrake(), 0); }
});

test('Expert: volledige koude start in de juiste volgorde', () => {
  const S = new Startup('expert', 'electric'); const D = { panto: false, mainSwitch: false, reverser: 0, emergencyLever: false };
  assert.equal(S.powered, false); assert.ok(S.airBrake() > 0.99, 'lege hoofdleiding remt'); assert.equal(S.tractionAllowed({ ...D, panto: true, mainSwitch: true }), false);
  assert.equal(S.canPanto(), 'msg.csNoControl'); assert.equal(S.toggleControl(), 'msg.csNoBattery');
  assert.equal(S.toggleBattery(D), 'msg.csBatOn'); assert.equal(S.toggleControl(), 'msg.csCtlOn');
  run(S, D, 7); assert.ok(S.powered, 'zelftest klaar');
  assert.equal(S.canPanto(), 'msg.csNoAir', 'hoofdreservoir 2 bar: te weinig lucht');
  S.toggleAux(); run(S, D, 60); assert.equal(S.canPanto(), null); D.panto = true;
  assert.equal(S.canMain(D), null); D.mainSwitch = true;
  assert.equal(S.comp, false); assert.equal(S.toggleCompressor(), 'msg.csCompAuto');
  run(S, D, 1); assert.equal(S.comp, true, 'compressor loopt');
  run(S, D, 400); assert.ok(S.mr > 8.4 && S.mr <= MR_MAX, 'hoofdreservoir ' + S.mr.toFixed(2)); assert.ok(S.bp >= 4.95, 'hoofdleiding gevuld ' + S.bp.toFixed(2));
  assert.equal(S.tractionAllowed(D), false, 'zonder remproef geen tractie');
  assert.equal(S.startBrakeTest(1), 'msg.doorsMoving'); assert.equal(S.startBrakeTest(0), 'msg.csBtStart');
  run(S, D, 4); assert.ok(S.airBrake() > 0.5, 'remproef remt');
  const m = run(S, D, 40); assert.ok(m.includes('msg.csBtOk'), 'remproef in orde'); assert.equal(S.brakeTest, 'done');
  assert.equal(S.airBrake(), 0); assert.equal(S.tractionAllowed(D), true); assert.equal(S.ready(D), false, 'rijrichting nog 0');
  D.reverser = 1; assert.ok(S.ready(D)); assert.ok(S.steps(D).every(x => x.ok));
  assert.equal(S.toggleBattery(D), 'msg.csMainFirst', 'batterij niet uit onder spanning');
});

test('Realistisch: standby (stuurstroom aan, pantograaf neer, remproef vereist)', () => {
  const S = new Startup('realistic'); const D = { panto: false, mainSwitch: false, reverser: 0 };
  assert.ok(S.powered); assert.equal(S.canPanto(), null); D.panto = true; D.mainSwitch = true; run(S, D, 30);
  assert.equal(S.tractionAllowed(D), false); S.startBrakeTest(0); run(S, D, 40); assert.equal(S.brakeTest, 'done'); assert.ok(S.tractionAllowed(D));
});

test('noodremkraan leegt de hoofdleiding', () => {
  const S = new Startup('advanced'); const D = { panto: true, mainSwitch: true, reverser: 1, emergencyLever: true }; run(S, D, 10);
  assert.ok(S.airBrake() > 0.99); assert.equal(S.tractionAllowed(D), false);
});

// 9.2 (vervolg): uitgebreide TBL1+, ATB-EG, KVB en ZUB in ATP92. Gedragstests per hoofdfunctie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ATP92, NEW_SYSTEMS, SYSTEM_INFO, curveKmh } from '../src/signalling/systems.js';

const st = (kmh, brake = 0) => ({ v: kmh / 3.6, ctl: { brake } });
const red = (dist) => ({ kind: 'signal', v: 0, dist });
const run = (a, secs, s, lim, tg, auto = false, dt = 0.1) => { for (let t = 0; t < secs; t += dt) a.step(dt, s, lim, typeof tg === 'function' ? tg(t) : tg, auto); };

test('register: TBL1+, ATB-EG, KVB, ZUB zijn uitgebreid en gebruiken ATP92', () => {
  for (const k of ['TBL1+', 'ATB-EG', 'KVB', 'ZUB']) { assert.ok(NEW_SYSTEMS.has(k), k); assert.equal(SYSTEM_INFO[k].level, 'uitgebreid', k); }
});

test('TBL1+: bevestigen binnen 3 s, geheugenlamp tot het hoofdsein, 40 km/h bij baken, rood = noodrem', () => {
  const a = new ATP92('TBL1+'); a.magnet(1000, true, st(100), false, {}); assert.ok(a.waitAck); assert.deepEqual(a.takeSounds(), ['beep']);
  run(a, 2, st(100), 160, []); assert.ok(a.ack()); assert.ok(!a.emergency); assert.ok(a.lamps().mem, 'geheugen na bevestiging');
  run(a, 1, st(60), 160, [red(300)]); assert.equal(a.vPerm, 40); assert.ok(a.lamps().warn, 'waarschuwing > 40 binnen 320 m van rood');
  a.magnet(500, true, st(60), false, {}); assert.ok(a.emergency, 'baken 300 m: > 40 km/h → noodrem');
  assert.ok(!a.release(1), 'niet herbewapenen tijdens rijden'); assert.ok(a.release(0), 'herbewapenen bij stilstand');
  const b = new ATP92('TBL1+'); b.magnet(1000, true, st(80), false, {}); run(b, 3.2, st(80), 160, []); assert.ok(b.emergency, 'niet bevestigd → noodrem');
  const c = new ATP92('TBL1+'); c.magnet(1000, true, st(80), false, {}); c.ack(); c.magnet(500, true, st(35), false, {}); assert.ok(!c.emergency, '≤ 40 bij baken OK');
  c.magnet(2000, false, st(35), false, {}); assert.ok(!c.lamps().mem, 'open hoofdsein wist het geheugen');
  c.magnet(2000, true, st(30), true, {}); assert.ok(!c.emergency, 'toelating (wit) ≤ 40 km/h'); c.magnet(2000, true, st(50), true, {}); assert.ok(c.emergency, 'toelating > 40 → noodrem');
});

test('ATB-EG: gong bij hogere code, bel + remcriterium, remingreep tot onder de code en opheffen', () => {
  const a = new ATP92('ATB-EG'); a.step(0.1, st(78), 80, [], false); assert.equal(a.code, 80);
  a.step(0.1, st(78), 130, [], false); assert.equal(a.code, 130); assert.ok(a.takeSounds().includes('gong'));
  // code daalt naar 60, machinist reageert niet → na 2 s remingreep (bedrijfsrem), geen noodrem
  run(a, 2.5, st(100), 60, []); assert.ok(a.takeSounds().includes('bell')); assert.ok(a.service && a.atbLatch); assert.ok(!a.emergency);
  assert.ok(!a.ack(), 'opheffen kan pas onder de code'); run(a, 0.3, st(55), 60, []); assert.ok(a.service, 'ingreep blijft tot bevestiging'); assert.ok(a.ack()); run(a, 0.2, st(55), 60, []); assert.ok(!a.service);
  // remcriterium gehaald door te remmen (remkraan ≥ 30 %) → geen ingreep
  const b = new ATP92('ATB-EG'); b.step(0.1, st(130), 140, [], false); run(b, 4, st(100, 0.5), 60, []); assert.ok(!b.atbLatch);
  // remcriterium gehaald door vertraging (≥ 0,35 m/s²) zonder remkraanstand
  const c = new ATP92('ATB-EG'); let v = 100; for (let t = 0; t < 4; t += 0.1) { v -= 0.5 * 3.6 * 0.1; c.step(0.1, st(v), 60, [], false); } assert.ok(!c.atbLatch, 'vertraging telt als remcriterium');
  // ATB-Vv: remcurve vóór rood, te snel → noodrem
  const d = new ATP92('ATB-EG'); d.magnet(500, true, st(70), false, {}); run(d, 0.3, st(70), 80, [red(120)]); assert.ok(d.emergency, 'Vv: 70 km/h op 120 m van rood');
  const e = new ATP92('ATB-EG'); e.magnet(2000, true, st(30), false, {}); assert.ok(!e.emergency, '≤ 40 km/h langs rood: ATB-EG grijpt niet in (bekende zwakte zonder Vv)');
});

test('KVB: remcurve naar gesloten sein met vrijgavesnelheid, display 000/00/b/FU, +10 noodrem', () => {
  const a = new ATP92('KVB'); a.step(0.1, st(100), 160, [red(1200)], false); assert.equal(a.lamps().kvb, '000'); assert.ok(a.vPerm > 100);
  a.step(0.1, st(9), 160, [red(20)], false); assert.equal(a.lamps().kvb, '00'); assert.equal(Math.round(a.vPerm), 10);
  a.step(0.1, st(28), 160, [red(400)], false); assert.ok(!a.warn && !a.emergency, '≤ vrijgavesnelheid OK');
  const b = new ATP92('KVB'); b.step(0.1, st(166), 160, [], false); assert.ok(b.warn); assert.equal(b.lamps().kvb, 'b'); assert.ok(b.takeSounds().includes('beep')); assert.ok(!b.emergency);
  b.step(0.1, st(171), 160, [], false); assert.ok(b.emergency); assert.equal(b.lamps().kvb, 'FU');
  const c = new ATP92('KVB'); c.step(0.1, st(120), 160, [{ kind: 'limit', v: 60, dist: 300 }], false); assert.ok(c.vPerm < 120 && c.vPerm > 60); assert.ok(c.emergency, `120 km/h op 300 m van 60: curve ${Math.round(c.vPerm)}`);
  assert.ok(Math.abs(curveKmh(0, 60, 0.6) - 60) < 1e-9);
});

test('ZUB: Signum-Warnung bevestigen, remcurve met vrijgave 40/25, Halt = noodrem', () => {
  const a = new ATP92('ZUB'); a.magnet(1000, true, st(100), false, {}); assert.ok(a.waitAck); assert.ok(a.takeSounds().includes('horn')); a.ack();
  run(a, 0.2, st(38), 120, [red(300)]); assert.equal(Math.round(a.vPerm), Math.round(Math.max(40, curveKmh(280, 0, 0.55)))); assert.ok(!a.emergency);
  run(a, 0.2, st(32), 120, [red(30)]); assert.equal(a.vPerm, 25); assert.ok(a.warn && !a.emergency, '32 km/h bij vrijgave 25: waarschuwing, nog geen noodrem');
  const b = new ATP92('ZUB'); b.magnet(1000, true, st(100), false, {}); run(b, 4.2, st(100), 120, [red(900)]); assert.ok(b.emergency, 'Warnung niet bevestigd');
  const c = new ATP92('ZUB'); c.magnet(1000, true, st(100), false, {}); c.ack(); run(c, 0.2, st(80), 120, [red(150)]); assert.ok(c.emergency, '80 km/h op 150 m van Halt');
  const d = new ATP92('ZUB'); d.magnet(2000, true, st(10), false, {}); assert.ok(d.emergency, 'Signum-Haltstopp');
});

// 9.2 Railway Signalling 3.0 – landkeuze, AWS/TPWS, TVM 430, ETCS-curves en automatische ingreep vóór een rood sein
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { atpForPosition, ATP92, etcsCurves, SYSTEM_INFO, NEW_SYSTEMS } from '../src/signalling/systems.js';
import { aspectLabel } from '../src/signalling/protection.js';
import { TrainPhysics } from '../src/physics/trainPhysics.js';
import { buildWorld } from './simHarness.mjs';

const TRAINS = JSON.parse(fs.readFileSync(new URL('../data/trains.json', import.meta.url))).trains;
const T = (id) => TRAINS.find(t => t.id === id);
const st = (vk) => ({ v: vk / 3.6, ctl: { brake: 0 } });

test('systeemkeuze per land en per positie (HSL)', () => {
  assert.equal(atpForPosition('FR', { protection: 'TVM 430 / KVB', lineKmh: 300 }), 'TVM 430');
  assert.equal(atpForPosition('FR', { protection: 'TVM 430 / KVB', lineKmh: 160 }), 'KVB');
  assert.equal(atpForPosition('BE', { protection: 'TBL2 / TVM 430', lineKmh: 300 }), 'TVM 430');
  assert.equal(atpForPosition('BE', { protection: 'TBL1+ / ETCS', lineKmh: 140 }), 'TBL1+');
  assert.equal(atpForPosition('IT', { protection: 'ETCS L2', lineKmh: 300, trainEtcs: true }), 'ETCS L2');
  assert.equal(atpForPosition('IT', { protection: 'SCMT / ETCS', lineKmh: 160, trainEtcs: true }), 'SCMT');
  assert.equal(atpForPosition('CH', { protection: 'ZUB / ETCS', lineKmh: 200, trainEtcs: false }), 'ZUB', 'zonder ETCS in de trein: nationaal');
  for (const [cc, sys] of [['GB', 'AWS/TPWS'], ['PL', 'SHP'], ['CZ', 'LS'], ['HU', 'EVM'], ['ES', 'ASFA'], ['SE', 'ATC-2'], ['DE', 'PZB'], ['NL', 'ATB-EG']]) assert.equal(atpForPosition(cc, {}), sys);
  for (const s of NEW_SYSTEMS) assert.ok(SYSTEM_INFO[s]?.level, `${s} heeft een implementatieniveau`);
  assert.equal(aspectLabel('Ks1', 'GB', 0, true), 'Preliminary caution (double yellow)');
});

test('AWS: bel bij groen; hoorn bij beperkend sein, zonder bevestiging binnen 2,7 s noodrem', () => {
  const a = new ATP92('AWS/TPWS'); a.magnet(500, false, st(100), false, { aspect: 'Ks1' }); assert.deepEqual(a.takeSounds(), ['bell']); assert.equal(a.waitAck, false);
  a.magnet(500, false, st(100), false, { aspect: 'Ks2' }); assert.ok(a.waitAck); for (let i = 0; i < 30; i++) a.step(0.1, st(100), 160, [], false); assert.ok(a.emergency && /AWS/.test(a.reason));
  const b = new ATP92('AWS/TPWS'); b.magnet(500, false, st(100), false, { aspect: 'Ks1', pre: true }); assert.ok(b.waitAck, 'dubbelgeel = waarschuwing'); b.step(1, st(100), 160, [], false); b.ack(); for (let i = 0; i < 30; i++) b.step(0.1, st(100), 160, [], false); assert.equal(b.emergency, false);
});

test('TPWS: OSS boven 40 km/h vóór rood, TSS bij passeren van rood', () => {
  const a = new ATP92('AWS/TPWS'); a.magnet(500, true, st(60), false, { aspect: 'Hp0' }); assert.ok(a.emergency && /OSS/.test(a.reason));
  const b = new ATP92('AWS/TPWS'); b.magnet(500, true, st(30), false, { aspect: 'Hp0' }); b.ack(); assert.equal(b.emergency, false); b.magnet(2000, true, st(10), false, { aspect: 'Hp0' }); assert.ok(b.emergency && /TSS/.test(b.reason));
});

test('TVM 430: bloksnelheden dalen met het aantal vrije blokken; overschrijding → noodrem', () => {
  const codeAt = (dist) => { const a = new ATP92('TVM 430'); a.step(0.1, st(100), 300, [{ dist, v: 0, kind: 'signal' }], true); return a.code; };
  const far = codeAt(20000), c3 = codeAt(4600), c1 = codeAt(1600), c0 = codeAt(300);
  assert.equal(far, 300); assert.ok(far > c3 && c3 > c1 && c1 > c0, `${far} > ${c3} > ${c1} > ${c0}`); assert.equal(c0, 0);
  const a = new ATP92('TVM 430'); a.step(0.1, st(300), 300, [{ dist: 1600, v: 0, kind: 'signal' }], false); assert.ok(a.emergency);
});

test('ETCS: curves P < W < SBI < EBI, releasesnelheid bij het eind van de Movement Authority', () => {
  const c = etcsCurves([{ dist: 2000, v: 0, eoa: true }], 300);
  assert.ok(c.P < c.W && c.W < c.SBI && c.SBI < c.EBI, JSON.stringify(c));
  const near = etcsCurves([{ dist: 150, v: 0, eoa: true }], 300); assert.ok(near.P >= 40, 'release speed 40 km/h');
  const free = etcsCurves([], 250); assert.equal(Math.round(free.P), 250); assert.ok(free.EBI > 250 + 10);
});

// Automatische ingreep: een trein rijdt zonder te remmen op een rood sein af; de beveiliging moet hem vóór het sein
// (plus de overlap van 50 m bij ETCS) tot stilstand brengen.
for (const [sys, train, v0, dist] of [['ETCS L2', 'ice3', 200, 3000], ['TVM 430', 'tgv_duplex', 270, 7000], ['SCMT', 'fs_etr1000', 140, 1600], ['LS', 'cd_380', 120, 1700]]) {
  test(`automatische ingreep vóór rood sein: ${sys}`, () => {
    const ph = new TrainPhysics(T(train), 0.5); ph.v = v0 / 3.6; ph.ctl.power = sys === 'LS' ? 0.3 : 0; ph.ctl.brake = 0;
    const a = new ATP92(sys); let s = 0, interv = false, vAtSig = 0; const sig = dist;
    if (sys === 'SCMT') a.magnet(1000, true, ph, false, { aspect: 'Hp0' });
    for (let i = 0; i < 20 * 60 * 10 && ph.v > 0.01; i++) {
      const dt = 1 / 10; const targets = [{ dist: sig - 12 - s, v: 0, kind: 'signal' }];
      a.step(dt, ph, v0, targets, false); if (a.waitAck) a.ack();
      ph.ctl.brake = a.service ? 0.65 : 0; ph.ctl.emergency = a.emergency; if (a.service || a.emergency) { interv = true; ph.ctl.power = 0; }
      const s0 = s; s += ph.step(dt, {});
      if (s0 < sig && s >= sig) { vAtSig = ph.v * 3.6; a.magnet(2000, true, ph, false, { aspect: 'Hp0' }); } // baken/magneet bij het rode sein
    }
    assert.ok(interv, 'beveiliging heeft ingegrepen');
    // ETCS: stilstand vóór het Supervised Location (EoA + 50 m); LS kan een stop bij rood niet afdwingen vóór het sein
    // (bekende eigenschap): bewaking tot 40 km/h en noodrem bij het passeren → binnen de doorschietweg (±200 m).
    const lim = sys === 'ETCS L2' ? sig + 50 : sys === 'LS' ? sig + 200 : sig;
    assert.ok(s < lim, `${sys}: stilstand na ${s.toFixed(0)} m, grens ${lim} m (sein ${sig} m, v bij sein ${vAtSig.toFixed(0)} km/h)`);
    if (sys === 'LS') assert.ok(vAtSig <= 45);
  });
}

test('seinbeelden: vooraankondiging (pre) twee seinen vooruit', () => {
  const w = buildWorld('hamburg-hannover'); w.ilk.updateOccupancy([]); w.ilk.updateAspects();
  const blocks = w.infra.signals.filter(s => s.kind === 'block' && s.dir === 1);
  assert.ok(blocks.length > 2);
  // een bloksein op 'stop' (hold): het sein ervoor toont 'verwacht stop', het sein nog een stap terug krijgt pre
  const mains = w.infra.signals.filter(s => s.dir === 1 && s.kind !== 'distant');
  let ok = false;
  for (const target of blocks) { const before = mains.find(s => s.nextMain === target && s.kind === 'block'); const twoBefore = before && mains.find(s => s.nextMain === before && s.kind === 'block'); if (!twoBefore) continue;
    target.hold = true; w.ilk.updateAspects();
    assert.equal(target.aspect, 'Hp0'); assert.equal(before.aspect, 'Ks2'); assert.equal(twoBefore.aspect, 'Ks1'); assert.equal(twoBefore.pre, true); assert.equal(before.pre, false);
    target.hold = false; w.ilk.updateAspects(); assert.equal(twoBefore.pre, false); ok = true; break; }
  assert.ok(ok, 'drie opeenvolgende blokseinen gevonden');
});

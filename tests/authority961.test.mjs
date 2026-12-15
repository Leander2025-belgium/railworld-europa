// 9.6.1 Intelligent Driving System: PZB 5.0, Speed Authority, remassistent, HUD-invariant, vlootregressie met beveiliging.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs';
import { PZB, PZB_ZUGART, PZB_RESTR, zugartFor } from '../src/signalling/protection.js';
import { atpForPosition } from '../src/signalling/systems.js';
import { protectionAuthority, aiAuthority, AI_MARGIN, pzbSignalTargets, beaconTargets } from '../src/signalling/authority.js';
import { adviseBrake } from '../src/gameplay/brakeAdvisor.js';
import { TrainPhysics } from '../src/physics/trainPhysics.js';
import { ADHESION } from '../src/physics/consist.js';
import { readJSON } from './simHarness.mjs';
import { runProtectedFleet } from './protFleet.mjs';

const kmh = (v) => v / 3.6;
const st = (vk) => ({ v: kmh(vk) });
const TRAINS = (() => { const j = readJSON('data/trains.json'); return Array.isArray(j) ? j : j.trains || Object.values(j); })();
const spec = (id) => { const s = TRAINS.find(x => x.id === id); assert.ok(s, 'trein ' + id); return s; };

// machinist die exact de bewaakte snelheid volgt (zoals de HUD die toont) met een begrensde remvertraging
// stopAt: rood sein op die afstand (de HUD/Authority toont dat doel; de machinist remt er met bStop naartoe)
function drive(pzb, { v0, secs, decel = 0.7, follow = true, margin = 3, events = [], dt = 0.1, stopAt = null, bStop = 0.45 }) {
  let v = kmh(v0), s = 0; const evs = events.slice().sort((a, b) => a.s - b.s);
  for (let t = 0; t < secs; t += dt) {
    while (evs.length && s >= evs[0].s) { const e = evs.shift(); pzb.magnet(e.hz, true, { v }); }
    const lim = pzb.limit(); if (follow) { let want = Number.isFinite(lim) ? kmh(lim - margin) : Infinity;
      if (stopAt != null) { const sig = { kind: 'signal', v: 0, dist: stopAt - s }; const tg = [sig, ...pzbSignalTargets(pzb, [sig]), ...protectionAuthority({ pzb, sys: 'PZB' }, { phys: { v } }).targets];
        for (const g of tg) want = Math.min(want, Math.sqrt(kmh(Math.max(0, g.v - (g.v ? margin : 0))) ** 2 + 2 * bStop * Math.max(0, g.dist - (g.v ? 20 : 30)))); }
      if (v > want) v = Math.max(want, v - decel * dt, 0); }
    pzb.step(dt, { v }, true); s += v * dt; if (pzb.emergency) return { v: v * 3.6, s, t, trip: true };
  }
  return { v: v * 3.6, s, trip: false };
}

test('Zugart uit de treingegevens: ICE 3, ICE 4, BR 146, M7, Desiro, TGV', () => {
  for (const id of ['ice3', 'ice4', 're146', 'db_br1462', 'nmbs_m7', 'desirohc', 'tgv_duplex']) assert.ok(PZB_ZUGART[zugartFor(spec(id))], id);
  assert.equal(zugartFor(spec('ice3')), 'O'); assert.equal(zugartFor(spec('tgv_duplex')), 'O');
  assert.equal(zugartFor({ phys: { vmax: 120, brakeSystem: 'P' } }), 'M'); assert.equal(zugartFor({ phys: { vmax: 100, brakeSystem: 'G' } }), 'U');
  assert.equal(zugartFor({ phys: { vmax: 200, pzbZugart: 'M' } }), 'M');
});

test('140 → 45: wie de bewaakte (getoonde) snelheid volgt, krijgt geen dwangremming', () => {
  for (const z of ['O', 'M', 'U']) {
    const p = new PZB(z); const v0 = Math.min(140, PZB_ZUGART[z].v1000[0] - 5);
    const r = drive(p, { v0, secs: 240, events: [{ s: 0, hz: 1000 }, { s: 950, hz: 500 }], stopAt: 1200 });
    assert.equal(r.trip, false, 'Zugart ' + z + ': ' + p.reason); assert.ok(r.v < 1 && r.s < 1200, `stil voor het sein: ${r.v} km/h op ${r.s} m`);
    assert.ok(p.log.some(e => e.code === 'pzb.m1000') && p.log.some(e => e.code === 'pzb.m500'));
  }
});

test('echte overtreding grijpt nog steeds in (geen remming na 1000 Hz)', () => {
  const p = new PZB('O'); const r = drive(p, { v0: 140, secs: 60, follow: false, events: [{ s: 0, hz: 1000 }] });
  assert.equal(r.trip, true); assert.equal(p.trip0.code, 'pzb.tripOver'); assert.equal(p.trip0.zone, '1000');
  assert.ok(r.t > 5 && r.t < PZB_ZUGART.O.t1000, 'ingreep zodra de curve onder 141 km/h zakt');
});

test('Wachsam: bevestigen binnen 4 s, anders dwangremming', () => {
  const a = new PZB('O'); a.magnet(1000, true, st(100)); a.step(2, st(100), false); assert.ok(a.waitAck); assert.ok(a.wachsam()); a.step(3, st(100), false); assert.equal(a.emergency, false);
  const b = new PZB('O'); b.magnet(1000, true, st(100)); b.step(2, st(100), false); b.step(2.1, st(100), false); assert.equal(b.emergency, true); assert.equal(b.trip0.code, 'pzb.tripAck');
  const c = new PZB('O'); c.magnet(1000, true, st(100)); c.step(0.1, st(100), true); assert.equal(c.waitAck, false); assert.ok(c.log.some(e => e.code === 'pzb.autoAck'));
});

test('vertrek onder restrictieve bewaking: 45 km/h toegestaan, 85/70 wisselend, einde na 1250 m', () => {
  const p = new PZB('O'); p.magnet(1000, true, st(40)); for (let i = 0; i < 300; i++) p.step(0.1, st(Math.max(0, 40 - i)), true);
  for (let i = 0; i < 170; i++) p.step(0.1, st(0), true); assert.equal(p.restrictive, true); assert.equal(p.limit(), PZB_RESTR.v1000);
  const seen = new Set(); for (let i = 0; i < 20; i++) { p.step(0.1, st(0), true); const L = p.lamps(); seen.add(L.l85 + ':' + L.l70); assert.equal(L.pattern, 'restr'); }
  assert.ok(seen.has('true:false') && seen.has('false:true'), '85 en 70 wisselen af');
  const r = drive(p, { v0: 0, secs: 0 }); assert.equal(r.trip, false);
  let v = 0; for (let t = 0; t < 200 && p.m1000; t += 0.1) { v = Math.min(v + 0.05, kmh(42)); p.step(0.1, { v }, true); } // optrekken tot 42 km/h
  assert.equal(p.emergency, false); assert.equal(p.m1000, null); assert.equal(p.restrictive, false); assert.ok(p.log.some(e => e.code === 'pzb.end1000'));
  const q = new PZB('O'); q.magnet(1000, true, st(0)); for (let i = 0; i < 170; i++) q.step(0.1, st(0), true); q.step(0.1, st(50), true); assert.equal(q.emergency, true, '50 > 45 in restrictieve bewaking');
});

test('Authority kondigt de 500 Hz-instapsnelheid vóór een rood sein aan (per Zugart)', () => {
  for (const [z, v] of [['O', 65], ['M', 50], ['U', 40]]) { const p = new PZB(z); const g = pzbSignalTargets(p, [{ kind: 'signal', v: 0, dist: 900 }]); assert.deepEqual(g, [{ dist: 662, v, kind: 'pzb500' }]); }
  const r = new PZB('O'); r.restrictive = true; assert.equal(pzbSignalTargets(r, [{ kind: 'signal', v: 0, dist: 900 }])[0].v, 25);
  const l = new PZB('O'); l.suppressed = true; assert.equal(pzbSignalTargets(l, [{ kind: 'signal', v: 0, dist: 900 }]).length, 0);
});

test('TBL1+/AWS-TPWS/ASFA/LS/EVM: snelheidscontrole aan het baken vóór rood wordt vooraf aangekondigd', () => {
  const sig = [{ kind: 'signal', v: 0, dist: 1000 }, { kind: 'limit', v: 80, dist: 500 }];
  assert.deepEqual(beaconTargets('TBL1+', sig), [{ dist: 762, v: 40, kind: 'beacon' }]);
  assert.deepEqual(beaconTargets('LS', [{ kind: 'signal', v: 0, dist: 2000 }]), [{ dist: 400, v: 120, kind: 'code' }, { dist: 1600, v: 40, kind: 'code' }]); assert.equal(beaconTargets('AWS/TPWS', sig)[0].v, 40); assert.equal(beaconTargets('ASFA', sig)[0].v, 60);
  assert.equal(beaconTargets('ETCS L2', sig).length, 0); assert.equal(beaconTargets('TBL1+', [{ kind: 'signal', v: 0, dist: 200 }]).length, 0, 'baken al voorbij');
  assert.equal(beaconTargets('ETCS L2', sig).length, 0);
});

test('rood sein: naderen en stoppen zonder ingreep; 2000 Hz voorbij rood = dwangremming; Befehl 40 toegestaan', () => {
  const p = new PZB('M'); const r = drive(p, { v0: 100, secs: 300, decel: 0.8, events: [{ s: 0, hz: 1000 }, { s: 1000, hz: 500 }], stopAt: 1250 });
  assert.equal(r.trip, false, p.reason);
  const q = new PZB('M'); q.magnet(2000, true, st(10)); assert.equal(q.emergency, true); assert.equal(q.trip0.code, 'pzb.trip2000');
  const b = new PZB('M'); b.befehlHeld = true; b.magnet(2000, true, st(30)); assert.equal(b.emergency, false); assert.ok(b.log.some(e => e.code === 'pzb.befehlPass'));
});

test('Frei: geldig na 700 m zonder 500 Hz, ongeldig ervoor en binnen 500 Hz (met reden)', () => {
  const p = new PZB('O'); p.magnet(1000, true, st(80)); p.step(0.1, st(80), true);
  assert.equal(p.frei(kmh(80)), null); assert.equal(p.canFrei(kmh(80)).code, 'pzb.why.before700');
  for (let i = 0; i < 400 && p.m1000.dist < 710; i++) p.step(0.1, st(80), true); // 80 km/h ≈ 22 m/s; curve O eindigt op 85
  assert.equal(p.emergency, false); assert.equal(p.frei(kmh(80)), 'frei'); assert.equal(p.m1000, null); assert.equal(p.limit(), Infinity);
  const q = new PZB('O'); q.magnet(1000, true, st(40)); for (let i = 0; i < 300; i++) q.step(0.1, st(40), true); q.magnet(500, true, st(40));
  assert.equal(q.frei(kmh(40)), null); assert.equal(q.canFrei(kmh(40)).code, 'pzb.why.in500'); assert.ok(q.log.some(e => e.code === 'pzb.freiInvalid'));
  assert.equal(new PZB().canFrei(0).code, 'pzb.why.none');
});

test('noodrem en herstel: vrijgeven alleen bij stilstand', () => {
  const p = new PZB('O'); p.magnet(2000, true, st(60)); assert.ok(p.emergency);
  assert.equal(p.frei(kmh(20)), null); assert.equal(p.canFrei(kmh(20)).code, 'pzb.why.moving');
  assert.equal(p.frei(0), 'reset'); assert.equal(p.emergency, false); assert.ok(p.log.some(e => e.code === 'pzb.reset'));
});

test('opslaan en hervatten tijdens actieve bewaking', () => {
  const p = new PZB('M'); p.magnet(1000, true, st(100)); for (let i = 0; i < 80; i++) p.step(0.1, st(100), true);
  const snap = JSON.parse(JSON.stringify(p.snapshot())); const q = new PZB('O'); q.restore(snap);
  assert.equal(q.zugart, 'M'); assert.equal(q.limit(), p.limit()); assert.deepEqual(q.limitInfo(), p.limitInfo());
  p.step(1, st(90), true); q.step(1, st(90), true); assert.equal(q.limit(), p.limit());
});

test('LZB-geleiding onderdrukt PZB-beïnvloedingen', () => {
  const p = new PZB('O'); p.suppressed = true; p.magnet(1000, true, st(200)); assert.equal(p.m1000, null); assert.equal(p.limitInfo().zone, 'lzb');
  p.step(1, st(200), true); assert.equal(p.emergency, false); assert.equal(p.lamps().pattern, 'lzb');
});

test('Speed Authority: plafond = bewaakte snelheid, AI blijft eronder en kent het curve-einde', () => {
  const p = new PZB('O'); p.magnet(1000, true, st(140)); p.step(5, st(140), true);
  const t = { phys: { v: kmh(140) } }; const P = protectionAuthority({ pzb: p, sys: 'PZB' }, t);
  assert.equal(P.cap, p.limit()); assert.equal(P.interv, p.limit() + PZB_RESTR.tol); assert.equal(P.why.code, 'auth.pzb.1000'); assert.equal(P.targets[0].v, 85);
  const A = aiAuthority({ protCap: P.cap, protTargets: P.targets, free: false }); assert.equal(A.cap, P.cap - AI_MARGIN); assert.equal(A.targets[0].v, 85 - AI_MARGIN);
  const n = protectionAuthority({ nat: { sys: 'TBL1+', vPerm: 90, lamps: () => ({ code: 90 }) } }, t); assert.equal(n.cap, 90); assert.equal(n.why.code, 'auth.nat');
  const l = protectionAuthority({ lzb: { active: true, vPerm: 160, target: { v: 80, dist: 3000 } } }, t); assert.equal(l.sys, 'LZB'); assert.equal(l.cap, 160);
});

test('systeemwissel per positie (BE/NL/FR/DE/AT/CH/GB)', () => {
  assert.equal(atpForPosition('DE'), 'PZB'); assert.equal(atpForPosition('AT'), 'PZB'); assert.equal(atpForPosition('BE'), 'TBL1+');
  assert.equal(atpForPosition('NL'), 'ATB-EG'); assert.equal(atpForPosition('FR'), 'KVB'); assert.equal(atpForPosition('CH'), 'ZUB');
  assert.equal(atpForPosition('FR', { protection: 'TVM 430', lineKmh: 300 }), 'TVM 430');
});

test('remassistent: regen/sneeuw verlengt de remweg; waarschuwt bij onvoldoende remmen; grijpt nooit in', () => {
  const s = spec('db_br1462'); const mk = (adh) => { const ph = new TrainPhysics({ ...s, lengthM: s.lengthM || 100 }); ph.v = kmh(140); ph.adhFactor = adh; return ph; };
  // snelremming (hoge vertraging) wordt bij natte/besneeuwde sporen door de adhesie begrensd; bedrijfsremming pas bij blad/ijs
  const em = (a) => mk(a).stopDistance(0, 0, true), sv = (a) => mk(a).stopDistance(0, 0);
  assert.ok(em(ADHESION.wet) >= em(ADHESION.dry) && em(ADHESION.snow) > em(ADHESION.dry), `${em(1)} ≤ ${em(ADHESION.wet)} < ${em(ADHESION.snow)}`);
  assert.ok(sv(ADHESION.ice) > sv(ADHESION.dry) && sv(ADHESION.leaves) > sv(ADHESION.dry), 'blad/ijs verlengen ook de bedrijfsremweg');
  const ph = mk(1); const t = { phys: ph, gradeNow: 0 }; const need = ph.stopDistance(80, 0);
  const auth = (inM) => ({ v: 140, bTrain: 0.7, governing: { key: 'line' }, brake: { inM, dist: inM + need + 40, v: 80, kind: 'limit', need } });
  assert.equal(adviseBrake(auth(2000), t).state, 'ok'); assert.equal(adviseBrake(auth(200), t).state, 'prepare');
  const a1 = { ...auth(-1), bTrain: 1.2 }, req = adviseBrake(a1, t).reqDecel; assert.ok(req > 0.2 && req < 1.2, 'benodigde vertraging ' + req);
  assert.equal(adviseBrake(a1, t, { decelNow: req }).state, 'brake'); assert.equal(adviseBrake(a1, t, { decelNow: 0 }).state, 'low', 'niet remmen na het remmoment');
  assert.equal(adviseBrake({ ...a1, bTrain: req * 0.8 }, t, { decelNow: req }).state, 'low', 'remvermogen (adhesie) volstaat niet');
  assert.equal(adviseBrake({ ...auth(2000), v: 100 }, t).state, 'over');
  const before = ph.ctl ? { ...ph.ctl } : null; adviseBrake(auth(-1), t); if (before) assert.deepEqual({ ...ph.ctl }, before, 'advies wijzigt de bediening niet');
});

test('HUD toont de Speed Authority (nooit een eigen, hogere toegestane snelheid)', () => {
  const drv = fs.readFileSync(new URL('../src/gameplay/driver.js', import.meta.url), 'utf8'); const hud = fs.readFileSync(new URL('../src/ui/drivingHud.js', import.meta.url), 'utf8');
  assert.match(drv, /const lim = auth\.v;[^\n]*game\.limitNow = lim;/); assert.match(drv, /limit: game\.limitNow \|\| 0/);
  // per beeldframe: de HUD past de actuele beveiligingslimiet live toe (magneet in de laatste fysicastap vóór het frame)
  assert.match(drv, /function liveLimit\(\)[^]*?protectionAuthority\([^]*?Math\.min\(A\.v, cap\)/); assert.match(drv, /function hudData\(\) \{[^\n]*\n[^\n]*game\.limitNow = liveLimit\(\);/);
  assert.doesNotMatch(hud, /currentLimit|limitAt\(/, 'HUD rekent zelf geen limiet uit'); assert.match(hud, /const v = H\.v, lim = H\.limit/);
});

test('vloot met beveiliging: geen onterechte dwangremmingen, invariant HUD ≤ beveiliging (DE, BE→DE)', () => {
  for (const [id, sec] of [['hamburg-hannover', 1200], ['munchen-garmisch', 1800], ['brussel-koeln', 1200]]) {
    const r = runProtectedFleet(id, sec); assert.ok(r.steps > 1000 && r.magnets > 50, id + ' simuleert');
    assert.equal(r.violations.length, 0, id + ': HUD boven beveiliging'); assert.equal(r.trips.length, 0, id + ': ' + JSON.stringify(r.trips.slice(0, 3)));
  }
});

test('Signalhaltfall: in-/uitrijsein valt op stop zodra de trein met de rijweg het sein voorbij is (Berlin–Hannover-SPAD)', async () => {
  const { buildWorld } = await import('./simHarness.mjs');
  const w = buildWorld('berlin-hannover'); const { infra, ilk } = w; const st = infra.stations.find(s => s.id === 'schonhausen-elbe') || infra.stations[2];
  const d = -1, tr = infra.mainTrack(st, d), entry = infra.signals.find(s => s.kind === 'entry' && s.station === st && s.dir === d);
  const A = { id: 'A', dir: d, sFront: entry.s + 300, len: 200, assign: {} };
  assert.equal(ilk.setEntry(st, d, A, tr), null); ilk.updateOccupancy([A]); ilk.updateAspects(); assert.notEqual(entry.aspect, 'Hp0', 'rijweg ingesteld, trein nadert');
  A.sFront = entry.s - 50; ilk.updateOccupancy([A]); ilk.updateAspects(); assert.equal(entry.aspect, 'Hp0', 'trein voorbij het inrijsein → stop voor de volgende trein');
  A.sFront = tr.exitSignal.s + 100; ilk.releaseRoutes([A]); ilk.updateOccupancy([A]);
  assert.equal(ilk.setExit(st, d, A), null); ilk.updateAspects(); assert.equal(tr.exitSignal.aspect !== 'Hp0', true, 'uitrijsein rijden');
  A.sFront = tr.exitSignal.s - 60; ilk.updateOccupancy([A]); ilk.updateAspects(); assert.equal(tr.exitSignal.aspect, 'Hp0', 'uitrijsein valt op stop achter de trein');
});

test('autopiloot bedient SIFA (geen dodemans-noodremming onder autopiloot); handmatig blijft SIFA actief', () => {
  const drv = fs.readFileSync(new URL('../src/gameplay/driver.js', import.meta.url), 'utf8');
  assert.match(drv, /if \(sim\.autopilot && sifa\.state !== 'brake'\) sifa\.activity\(\);[^\n]*\n\s*sifa\.step\(h, ph\.v\)/);
  assert.match(drv, /sifa\.enabled = diff !== 'beginner'/);
});

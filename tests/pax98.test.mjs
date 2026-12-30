// 9.8 Passenger Engine 3.0 – vraagmodel, deurstroom, overstaptijd, wachtrijen aan de deur, stationsdrukte, LOD (headless)
import test from 'node:test';
import assert from 'node:assert/strict';
import { hourFactor, isPeak, stationWeight, serviceKind, directionFactor, targetLoad, boardingDemand, minConnection, dayTypeOf } from '../src/passengers/demand.js';
import { doorGeometry, paxTime, doorWeights, assign, dwellPlan, queueSlot } from '../src/passengers/doorFlow.js';
import { StationCrowds, FAR_M, FAR_EVERY } from '../src/passengers/crowd.js';
import { Crowd } from '../src/passengers/people.js';
import { buildWorld, buildTraffic } from './simHarness.mjs';

const H = 3600;
test('vraag: werkdagspits, weekendprofiel, geen sprongen op het hele uur, spitsrichting', () => {
  assert.ok(hourFactor(8 * H) > 1.7 && hourFactor(17.5 * H) > 1.6, 'ochtend- en avondspits');
  assert.ok(hourFactor(3 * H) < 0.1, 'nacht');
  assert.ok(hourFactor(8 * H, 'weekend') < hourFactor(8 * H) * 0.5 && hourFactor(13 * H, 'weekend') > hourFactor(13 * H), 'weekend: later, middagpiek');
  for (let h = 0; h < 24; h++) assert.ok(Math.abs(hourFactor(h * H - 1) - hourFactor(h * H)) < 0.01, 'continu op ' + h + 'u');
  assert.ok(isPeak(8 * H) && !isPeak(11 * H) && !isPeak(8 * H, 'weekend'));
  assert.equal(directionFactor(8 * H, true), 1.35); assert.equal(directionFactor(8 * H, false), 0.7); assert.equal(directionFactor(17 * H, false), 1.35); assert.equal(directionFactor(8 * H, true, 'weekend'), 1);
  assert.equal(dayTypeOf(new Date(2026, 11, 19)), 'weekend'); assert.equal(dayTypeOf(new Date(2026, 11, 21)), 'weekday');
});

test('vraag: stationsgewicht, soort dienst, doelbezetting en instappers', () => {
  const small = { cat: 1, platforms: [{ tracks: [{}, {}] }] }, hbf = { cat: 3, layout: 'hbf', platforms: Array.from({ length: 8 }, () => ({ tracks: [{}, {}] })) };
  assert.ok(stationWeight(hbf) > 4 * stationWeight(small)); assert.equal(stationWeight({ ...small, passenger: false }), 0);
  assert.equal(serviceKind({ cat: 'hst' }), 'long'); assert.equal(serviceKind({ cat: 'sbahn' }), 'suburban'); assert.equal(serviceKind({ cat: 'emu' }, { cls: 'IC' }), 'long'); assert.equal(serviceKind({ cat: 'emu' }), 'regional');
  assert.ok(targetLoad({ T: 8 * H, kind: 'suburban' }) > 2 * targetLoad({ T: 11 * H, kind: 'suburban', toBig: false }));
  const lNight = targetLoad({ T: 3 * H, kind: 'long' }), lDay = targetLoad({ T: 12 * H, kind: 'long' }); assert.ok(lNight > 0.3 * lDay, 'lange afstand is vlakker over de dag');
  const r = () => 0.5, args = { cap: 400, onboard: 50, st: hbf, kind: 'regional', toBig: true, base: 0.6, r };
  const peak = boardingDemand({ ...args, T: 8 * H }), off = boardingDemand({ ...args, T: 22 * H }), smallSt = boardingDemand({ ...args, T: 8 * H, st: small });
  assert.ok(peak > 2 * off && peak > smallSt, JSON.stringify({ peak, off, smallSt }));
  assert.ok(boardingDemand({ ...args, T: 8 * H, onboard: 600 }) < peak, 'een volle trein trekt minder instappers aan');
  assert.equal(minConnection(small, true), 60); assert.equal(minConnection(small), 150); assert.equal(minConnection(hbf), 360); assert.equal(minConnection({ platforms: [{ tracks: [{}, {}, {}] }, { tracks: [{}, {}] }] }), 240);
});

test('deurstroom: deurbreedte, treden, bagage/rolstoel, uitstappen vóór instappen, drukste deur bepaalt de halte', () => {
  const g2 = doorGeometry({ cat: 'sbahn', built: 2012 }, { type: 'plug' }), g1 = doorGeometry({ cat: 'hst', built: 1991 }, { type: 'swing' });
  assert.equal(g2.channels, 2); assert.equal(g2.level, 1); assert.equal(g1.channels, 1); assert.equal(g1.steps, 3);
  assert.ok(paxTime({}, g2) < paxTime({}, g1) / 2, 'brede gelijkvloerse deur is meer dan 2× sneller');
  assert.equal(paxTime({ lug: 'wheelchair' }, { ...g1, level: 0 }), (1 + 3 * 0.18 + 45) / 1, 'rolstoel zonder gelijkvloerse instap');
  assert.ok(paxTime({}, g1, 1.3, true) > paxTime({}, g1, 0.3, true), 'volle wagen = trager instappen');
  assert.ok(paxTime({ lug: 'suitcase' }, g1) > paxTime({}, g1) && paxTime({ age: 2 }, g1) > paxTime({}, g1));
  const w = doorWeights([0, 25, 50, 75, 100, 125], 0); assert.ok(w[0] > w[5] * 1.5 && Math.abs(w.reduce((a, b) => a + b) - 1) < 1e-9, 'drukker bij de perrontoegang');
  for (const n of [0, 1, 7, 50, 333]) assert.equal(assign(n, w).reduce((a, b) => a + b, 0), n);
  const mk = n => Array.from({ length: n }, () => ({})), prof = { open: 3, close: 3.5, warn: 2.5 };
  const p4 = dwellPlan({ alight: mk(80), board: mk(80), doors: 4, geo: g1, prof }), p12 = dwellPlan({ alight: mk(80), board: mk(80), doors: 12, geo: g1, prof });
  assert.ok(p12.busiest < p4.busiest / 2, 'meer deuren → kortere halte');
  assert.equal(p4.busiest, Math.max(...p4.doors.map(d => d.busy)));
  for (const d of p4.doors) assert.ok(d.tAlight <= d.busy);
  assert.ok(p4.alightFirstUntil > 0 && p4.alightFirstUntil < p4.busiest);
  assert.equal(dwellPlan({ alight: [], board: [], doors: 4, geo: g1, prof }).dwell, 20, 'minimale halteertijd');
  const skew = dwellPlan({ alight: mk(60), board: mk(60), doorS: [0, 25, 50, 75, 100, 125], accessS: 0, geo: g1, prof }), even = dwellPlan({ alight: mk(60), board: mk(60), doorS: [0, 25, 50, 75, 100, 125], geo: g1, prof });
  assert.ok(skew.busiest > even.busiest, 'ongelijke spreiding rond de trap verlengt de halte');
  // wachtrij: twee rijen opzij van de deur, middengang vrij, steeds verder van de deur
  const door = { x: 10, z: 0 }; const sl = Array.from({ length: 8 }, (_, k) => queueSlot(k, door, 1));
  for (const s of sl) assert.ok(Math.abs(s.x - door.x) >= 0.75, 'midden vrij voor uitstappers');
  assert.ok(sl[0].x > door.x && sl[1].x < door.x && sl[6].z > sl[0].z);
  assert.equal(new Set(sl.map(s => s.x.toFixed(2) + ',' + s.z.toFixed(2))).size, 8, 'geen twee reizigers op dezelfde plek');
});

// nepspel voor StationCrowds (geen renderer nodig)
function fakeGame(o = {}) { return { time: 0, dayType: 'weekday', world: { camS: 0 }, departures: () => [], trainById: () => null, stationAt: () => null, platformChanged: () => null, ...o }; }
const fakeCrowd = { spawn: o => ({ ...o }), remove() {} };
const st = { id: 'X', s: 0, cat: 2, platforms: [{ id: 'p1', tracks: [{ id: 'a' }, { id: 'b' }] }, { id: 'p2', tracks: [{ id: 'c' }] }] };

test('overstap: aansluiting pas gekozen als de minimale overstaptijd haalbaar is (ander perron vs zelfde perron)', () => {
  const trains = { T1: { stopIdx: 0, run: { stops: [{ station: 'X' }, { station: 'D' }] } }, T2: { stopIdx: 0, run: { stops: [{ station: 'X' }, { station: 'D' }] } }, T3: { stopIdx: 0, run: { stops: [{ station: 'X' }, { station: 'D' }] } }, T4: { stopIdx: 0, run: { stops: [{ station: 'X' }, { station: 'Q' }] } } };
  let deps = [];
  const g = fakeGame({ time: 1000, departures: () => deps, trainById: id => trains[id] }); const C = new StationCrowds(fakeCrowd, g); const sv = { st };
  const from = { id: 'F', assign: { X: { id: 'a' } } }, pax = { d: 'D' };
  deps = [{ trackId: 'c', trainId: 'T4', time: 1300 }, { trackId: 'c', trainId: 'T1', time: 1100, delay: 0 }, { trackId: 'c', trainId: 'T2', time: 1200, delay: 0 }];
  assert.equal(C.connection(sv, pax, from).trainId, 'T2', '100 s is te kort naar een ander perron (MCT 150 s); T4 rijdt niet naar D');
  assert.ok(C.stats98.mctRejected >= 1);
  deps = [{ trackId: 'c', trainId: 'T1', time: 1100, delay: 60 }]; assert.equal(C.connection(sv, pax, from).trainId, 'T1', 'vertraging van de aansluiting maakt de overstap haalbaar');
  deps = [{ trackId: 'b', trainId: 'T3', time: 1070 }]; assert.equal(C.connection(sv, pax, from).trainId, 'T3', 'zelfde perron: 1 min volstaat');
  deps = [{ trackId: 'b', trainId: 'T3', time: 1050 }]; assert.equal(C.connection(sv, pax, from), null);
  deps = [{ trackId: 'c', trainId: 'T2', time: 1500, cancelled: true }]; assert.equal(C.connection(sv, pax, from), null, 'geschrapte trein is geen aansluiting');
});

test('deur: uitstappers eerst volgens het register, daarna instappen per deur in het tempo van het deurmodel', () => {
  const g = fakeGame({ time: 100 }); const C = new StationCrowds(fakeCrowd, g);
  const sim = { id: 'S', doorsOpenAt: 100, spec: { cat: 'emu', built: 2010, seats: 200 }, doorProf: { type: 'plug', open: 3, close: 3, warn: 2 }, pax: [], paxFlow: { alightFirst: 20 } };
  assert.equal(C.alightClear(sim), false); g.time = 121.4; assert.equal(C.alightClear(sim), false); g.time = 121.6; assert.equal(C.alightClear(sim), true);
  delete sim.paxFlow; sim.alighting = 10; g.time = 100 + 4 + 3.4; assert.equal(C.alightClear(sim), false); g.time = 100 + 4 + 3.6; assert.equal(C.alightClear(sim), true, 'oude benadering zonder register');
  g.time = 200; const geo = C.doorState(sim, 'X').geo, dt = paxTime({}, geo, 0, true);
  assert.equal(C.gate(sim, 'X', 0, {}), true); assert.equal(C.gate(sim, 'X', 0, {}), false, 'deur bezet'); assert.equal(C.gate(sim, 'X', 1, {}), true, 'andere deur is vrij');
  g.time = 200 + dt - 0.01; assert.equal(C.gate(sim, 'X', 0, {}), false); g.time = 200 + dt + 0.01; assert.equal(C.gate(sim, 'X', 0, {}), true);
  g.time = 300; assert.equal(C.gate(sim, 'X', 0, { lug: 'bike' }), true); g.time = 300 + 2; assert.equal(C.gate(sim, 'X', 0, {}), false, 'fiets houdt de deur langer bezet');
  sim.doorsOpenAt = 400; assert.equal(C.doorState(sim, 'X').free.length, 0, 'nieuwe halte → nieuwe wachtrij');
  // 50 instappers aan één deur: tempo = som van de bedieningstijden
  g.time = 1000; sim.doorsOpenAt = 1000; let n = 0; for (let k = 0; k < 2000; k++) { if (C.gate(sim, 'X', 0, {})) n++; g.time += 0.1; if (n === 50) break; }
  assert.ok(Math.abs((g.time - 1000) - 49 * dt) < 1, 'gemeten ' + (g.time - 1000).toFixed(1) + ' s');
});

test('stationsdrukte volgt uur, dagtype en stationsgrootte; verre stations worden gedrosseld zonder tijdverlies', () => {
  const g = fakeGame(); const C = new StationCrowds(fakeCrowd, g);
  const small = { st: { cat: 1, platforms: [{ tracks: [{}, {}] }] } }, big = { st: { cat: 3, layout: 'hbf', platforms: Array.from({ length: 8 }, () => ({ tracks: [{}, {}] })) } };
  g.time = 8 * H; const bigPeak = C.target(big), smallPeak = C.target(small); g.time = 3 * H; const bigNight = C.target(big);
  g.time = 8 * H; g.dayType = 'sunday'; const bigSun = C.target(big);
  assert.ok(bigPeak > 4 * smallPeak && bigPeak > 5 * bigNight && bigPeak > 1.8 * bigSun, JSON.stringify({ bigPeak, smallPeak, bigNight, bigSun }));
  // drosseling: een agent in een ver station legt dezelfde weg af als dichtbij (opgespaarde dt)
  g.dayType = 'weekday'; g.time = 3 * H;
  const svN = { st: { ...st, id: 'N', s: 50 }, toWorld: (x, y, z) => ({ x, y, z }) }, svF = { st: { ...st, id: 'F', s: FAR_M + 300 }, toWorld: (x, y, z) => ({ x, y, z }) };
  const mk = sv => ({ p: { speed: 1 }, sv, pts: [{ x: 100, y: 0, z: 0 }], pos: { x: 0, y: 0, z: 0 }, state: 'leaving' });
  const aN = mk(svN), aF = mk(svF); C.agents.push(aN, aF);
  for (let f = 0; f < FAR_EVERY * 4; f++) C.update(0.1, [svN, svF], new Map());
  assert.ok(Math.abs(aN.pos.x - FAR_EVERY * 4 * 0.1) < 1e-9);
  assert.ok(Math.abs(aF.pos.x + (aF.acc || 0) - aN.pos.x) < 1e-9, 'geen tijdverlies');
  assert.ok(C.stats98.throttled >= (FAR_EVERY - 1) * 4 - 1, 'ver station wordt minder vaak bijgewerkt');
});

test('mensen-renderer LOD: verre personen niet elk frame herberekend, wel binnen enkele frames bijgewerkt; kleuren alleen bij slotwissel', () => {
  const C = new Crowd({ add() {} }, 50);
  C.lod.lo = Infinity; // dit test het hergebruik binnen één detailniveau (verre LOD: aparte test hieronder)
  const near = C.spawn({ pose: 'walk', speed: 1.3, acc: null }), far = C.spawn({ pose: 'walk', speed: 1.3, acc: null });
  near.rx = 5; near.ry = 0; near.rz = 0; far.rx = 150; far.ry = 0; far.rz = 0;
  const cam = { x: 0, z: 0 }; C.update(1 / 60, cam); const colors0 = C.stats.colors; assert.equal(colors0, 2);
  const torsoX = i => { const e = C.meshes.torso.instanceMatrix.array; return e[i * 16 + 12]; };
  for (let f = 0; f < 8; f++) { far.rx += 0.1; near.rx += 0.01; C.update(1 / 60, cam); }
  assert.ok(C.stats.reused >= 5, 'ver: hergebruik van de vorige matrices');
  assert.ok(Math.abs(torsoX(0) - near.rx) < 1e-4, 'dichtbij: elk frame exact (float32)');
  assert.ok(Math.abs(torsoX(1) - far.rx) <= 0.1 * (C.lod.farEvery - 1) + 1e-4, 'ver: hoogstens ' + (C.lod.farEvery - 1) + ' frames achter');
  assert.equal(C.stats.colors, colors0, 'geen kleurupdates zonder slotwissel');
  C.remove(near); C.update(1 / 60, cam); assert.equal(C.stats.colors, colors0 + 1, 'slotwissel → kleur opnieuw');
  assert.ok(Math.abs(torsoX(0) - far.rx) < 1e-4, 'na slotwissel meteen correct (float32)');
});

test('verkeer: bezetting van nieuwe treinen volgt uur en dagtype (echte route), halteertijden volgens deurmodel, deterministisch', () => {
  const mean = (start, dayType) => { const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, start, { dayType }); const L = tr.trains.filter(t => !t.run.freight).map(t => t.run.load); return { m: L.reduce((a, b) => a + b, 0) / L.length, n: L.length, tr }; };
  const pk = mean(8 * H, 'weekday'), nt = mean(12 * H, 'weekday'), we = mean(8 * H, 'sunday');
  assert.ok(pk.n > 5 && nt.n > 5 && we.n > 5);
  assert.ok(pk.m > 1.3 * nt.m && pk.m > 1.4 * we.m, JSON.stringify({ peak: pk.m, noon: nt.m, sunday: we.m }));
  const run = () => { const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 7.5 * H, { dayType: 'weekday' }); for (let i = 0; i < 3600; i++) tr.step(0.5); return tr; };
  const a = run(), b = run(); assert.deepEqual(a.ledger.summary(), b.ledger.summary(), 'deterministisch');
  const s = a.ledger.summary(); assert.ok(s.boarded > 300 && s.transferOk > 0, JSON.stringify(s));
  assert.ok(a.ledger.lastDemand && ['weekday', 'weekend'].includes(a.ledger.lastDemand.dayType));
  const flows = a.trains.map(t => t.paxFlow).filter(Boolean); assert.ok(flows.length > 3 && flows.every(f => f.alightFirst <= f.busiest + 0.11 && f.perDoor.length === f.doors));
});

test('10.2 mensen-renderer: onderbenen alleen voor zittenden (geen lege instanties), juiste slots ook bij hergebruik op afstand', () => {
  const C = new Crowd({ add() {} }, 50); const cam = { x: 0, z: 0 };
  C.lod.lo = Infinity; // hergebruik van verre personen binnen het volle detailniveau
  const st = C.spawn({ pose: 'stand', acc: null }), s1 = C.spawn({ pose: 'sit', acc: null }), st2 = C.spawn({ pose: 'walk', speed: 1, acc: null }), s2 = C.spawn({ pose: 'sit', acc: null });
  st.rx = 5; s1.rx = 150; st2.rx = 8; s2.rx = 160; for (const p of [st, s1, st2, s2]) { p.ry = 0; p.rz = 0; }
  C.update(1 / 60, cam);
  assert.equal(C.meshes.torso.count, 4); assert.equal(C.meshes.shinL.count, 2, 'alleen de 2 zittenden'); assert.equal(C.meshes.shinR.count, 2);
  const shinX = i => C.meshes.shinL.instanceMatrix.array[i * 16 + 12];
  assert.ok(Math.abs(shinX(0) - s1.rx) < 0.5 && Math.abs(shinX(1) - s2.rx) < 0.5, 'slot 0 = eerste zittende, slot 1 = tweede');
  for (let f = 0; f < 8; f++) C.update(1 / 60, cam); // verre zittenden worden hergebruikt
  assert.ok(C.stats.reused > 0); assert.equal(C.meshes.shinL.count, 2);
  assert.ok(Math.abs(shinX(0) - s1.rx) < 0.5 && Math.abs(shinX(1) - s2.rx) < 0.5);
  C.remove(s1); C.update(1 / 60, cam); assert.equal(C.meshes.shinL.count, 1); assert.ok(Math.abs(shinX(0) - s2.rx) < 0.5, 'na verwijderen schuift de tweede zittende naar slot 0');
  s2.pose = 'stand'; C.update(1 / 60, cam); assert.equal(C.meshes.shinL.count, 0, 'opstaan: geen onderbenen meer');
});

test('10.2 mensen-renderer verre LOD: vanaf ~45 m eenvoudige delen (geen handen/schoenen/onderbenen/bagage), hysterese, juiste slots', () => {
  const C = new Crowd({ add() {} }, 50); const cam = { x: 0, z: 0 };
  const a = C.spawn({ pose: 'walk', speed: 1, acc: 'suitcase' }), b = C.spawn({ pose: 'sit', acc: null }), c = C.spawn({ pose: 'stand', acc: null });
  a.rx = 10; b.rx = 120; c.rx = 200; for (const p of [a, b, c]) { p.ry = 0; p.rz = 0; }
  C.update(1 / 60, cam);
  assert.equal(C.meshes.torso.count, 1); assert.equal(C.lo.torso.count, 2); assert.equal(C.visible, 3); assert.equal(C.visibleLo, 2);
  assert.equal(C.meshes.hand.count, 2, 'handen alleen voor de nabije persoon'); assert.equal(C.meshes.shinL.count, 0, 'zittende is ver: geen onderbenen'); assert.equal(C.meshes.suitcase.count, 1);
  const loX = i => C.lo.torso.instanceMatrix.array[i * 16 + 12];
  assert.ok(Math.abs(loX(0) - b.rx) < 0.5 && Math.abs(loX(1) - c.rx) < 0.5);
  const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const hi = Object.keys(C.lo).reduce((s, k) => s + tri(C.meshes[k].geometry), 0), lo = Object.keys(C.lo).reduce((s, k) => s + tri(C.lo[k].geometry), 0);
  assert.ok(lo < hi / 3, 'verre LOD minstens 3× minder driehoeken: ' + lo + ' vs ' + hi);
  a.rx = 46; C.update(1 / 60, cam); assert.equal(C.meshes.torso.count, 1, 'hysterese: 46 m blijft nog vol detail');
  a.rx = 50; C.update(1 / 60, cam); assert.equal(C.meshes.torso.count, 0); assert.equal(C.lo.torso.count, 3); assert.equal(C.meshes.suitcase.count, 0);
  a.rx = 43; C.update(1 / 60, cam); assert.equal(C.lo.torso.count, 3, 'hysterese terug: 43 m blijft ver');
  a.rx = 30; for (let f = 0; f < 5; f++) C.update(1 / 60, cam); assert.equal(C.meshes.torso.count, 1); assert.ok(Math.abs(C.meshes.torso.instanceMatrix.array[12] - 30) < 1e-4);
  for (let f = 0; f < 8; f++) { c.rx += 0.1; C.update(1 / 60, cam); } assert.ok(Math.abs(loX(1) - c.rx) <= 0.1 * (C.lod.farEvery - 1) + 1e-4, 'verre laag: hergebruik, hoogstens enkele frames achter');
});

// 10.0 Station Experience 5.0: automatische deuren, roltrap + lift naar de onderdoorgang, reizigersroutes in de
// betreedbare hallen, openingsuren en dynamische verlichting. Echte StationViews uit de routedata (geen browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStation, reach, canReach, walkPlatforms } from '../tools/stationcheck.mjs';
import { doorStep, rectMinus } from '../src/stations/hall100.js';
import { stationLightState, zoneOpen, shopOpen, fillMat, lightOwner, releaseLights, setStationLight100 } from '../src/stations/light100.js';
import * as THREE from 'three';
import { stationMix } from '../src/audio/station100.js';
import { Player } from '../src/passengers/player.js';

test('10.0 automatische schuifdeur: opent bij nadering, blijft open zolang iemand dichtbij is, sluit na vrije tijd', () => {
  const D = { x: 0, z: 0 }; const run = (pts, t) => { let ev = []; for (let i = 0; i < t * 30; i++) { doorStep(D, pts, 1 / 30); if (D.event) ev.push(D.event); } return ev; };
  assert.deepEqual(run([{ x: 10, z: 0 }], 1), []); assert.equal(D.open, 0, 'niemand in de buurt: dicht');
  const e1 = run([{ x: 1.5, z: 0.5 }], 1); assert.equal(D.open, 1, 'na 1 s volledig open'); assert.deepEqual(e1, ['open']);
  run([{ x: 0.2, z: 0 }], 5); assert.equal(D.open, 1, 'blijft open terwijl iemand in de deur staat');
  run([], 1.2); assert.equal(D.open, 1, 'houdt ~1,5 s open na vertrek');
  const e2 = run([], 2); assert.equal(D.open, 0, 'daarna dicht'); assert.deepEqual(e2, ['close']);
});

test('10.0 vloer met gaten: rechthoekaftrek dekt alles behalve de gaten', () => {
  const r = [0, 10, 0, 6], holes = [[2, 4, -1, 3], [7, 8, 2, 5]]; const q = rectMinus(r, holes);
  const area = q.reduce((s, a) => s + (a[1] - a[0]) * (a[3] - a[2]), 0); assert.ok(Math.abs(area - (60 - 2 * 3 - 1 * 3)) < 1e-9, 'oppervlak = geheel − gaten');
  for (let x = 0.05; x < 10; x += 0.1) for (let z = 0.05; z < 6; z += 0.1) { const inHole = holes.some(h => x > h[0] && x < h[1] && z > h[2] && z < h[3]); const cov = q.filter(a => x > a[0] && x < a[1] && z > a[2] && z < a[3]).length;
    assert.equal(cov, inHole ? 0 : 1, `punt ${x.toFixed(2)},${z.toFixed(2)}`); }
});

test('10.0 openingsuren en verlichtingstoestand (dag/nacht/bewolking/neerslag)', () => {
  assert.ok(shopOpen(10, 'weekday') && !shopOpen(22, 'weekday') && !shopOpen(8, 'sunday') && shopOpen(9, 'sunday'));
  assert.ok(zoneOpen('cafe', 6.2, 'weekday') && !zoneOpen('cafe', 6.2, 'saturday'));
  assert.ok(zoneOpen('hall', 0.5) && !zoneOpen('hall', 2) && zoneOpen('hall', 5), 'hal sluit 01:00–04:30 (geschatte regeling)');
  assert.ok(!zoneOpen('counters', 21) && zoneOpen('counters', 9));
  const day = stationLightState({ night: 0 }), cloudy = stationLightState({ night: 0, cloud: 1, rain: 1 }), night = stationLightState({ night: 1 });
  assert.ok(day.daylight > 0.95 && night.daylight === 0); assert.ok(cloudy.art > day.art && night.art > cloudy.art, 'kunstlicht stijgt met bewolking/regen en nacht');
  assert.equal(day.pool, 0, 'overdag geen lichtplassen'); assert.equal(night.pool, 1, "'s nachts volle lichtplassen");
  const dusk = stationLightState({ night: 0.4 }); assert.ok(dusk.pool > 0 && dusk.pool < 1, 'schemering: lichtplassen gaan geleidelijk aan');
});

test('10.0 verlichtingsregister: hal-materialen volgen nacht/dag en worden bij het opruimen van het station vrijgegeven', () => {
  const svA = {}, svB = {}; lightOwner(svA); const a = fillMat(new THREE.MeshStandardMaterial({ color: 0x808080 })); lightOwner(svB); const b = fillMat(new THREE.MeshStandardMaterial({ color: 0x808080 })); lightOwner(null);
  setStationLight100({ night: 1, hour: 22 }); const alb = a.color.r; assert.ok(a.emissive.r > 0.4 * alb && b.emissive.r > 0.4 * alb, "'s nachts invullicht ≈ 0,46× albedo");
  setStationLight100({ night: 0, hour: 12 }); assert.ok(a.emissive.r < 0.1 * alb, 'overdag zwak');
  releaseLights(svA); setStationLight100({ night: 1, hour: 22 }); assert.ok(a.emissive.r < 0.1 * alb, 'vrijgegeven materiaal wordt niet meer bijgewerkt'); assert.ok(b.emissive.r > 0.4 * alb, 'andere hal blijft werken');
  releaseLights(svB);
});

test('10.0 Station Sound Engine: geroezemoes volgt de drukte, roltrap op afstand, regen klinkt anders onder luifel en glasdak', () => {
  const empty = stationMix({ people: 0, hall: true }), busy = stationMix({ people: 80, hall: true }), some = stationMix({ people: 10, hall: true });
  assert.equal(empty.murmur, 0); assert.ok(busy.murmur > some.murmur && some.murmur > 0, 'meer reizigers → luider');
  assert.ok(stationMix({ people: 80, platform: true }).murmur < busy.murmur, 'hal galmt/klinkt voller dan het open perron');
  assert.equal(stationMix({ escDist: 40 }).escalator, 0); assert.ok(stationMix({ escDist: 2 }).escalator > stationMix({ escDist: 15 }).escalator);
  const roofP = stationMix({ platform: true, rain: 1 }), roofH = stationMix({ hall: true, rain: 1 }); assert.ok(roofP.roof > 0 && roofP.roofBright && roofH.roof > 0 && !roofH.roofBright); assert.equal(stationMix({ hall: true, rain: 0 }).roof, 0);
});

const HALLS = [['oostende-brussel', 'gent-sint-pieters'], ['oostende-brussel', 'brugge'], ['brussel-antwerpen', 'brussel-zuid']];
for (const [route, id] of HALLS) test(`10.0 hal ${id}: kolommen, deuren, roltrap + lift, café/loketten/info bereikbaar, reizigersroute naar elk perron`, { timeout: 600000 }, () => {
  const sv = buildStation(route, id); const H = sv.hall100; assert.ok(H, 'hal gebouwd');
  assert.ok(H.columns >= 8, `kolommen ${H.columns}`); assert.ok(H.benches >= 4, `banken ${H.benches}`); assert.equal(H.doors, 4, 'vier automatische deuren (3 plein, 1 sporen)');
  assert.ok(H.escalator && H.lift, 'roltrap en lift naar de onderdoorgang'); assert.ok(H.staff >= 6, 'personeel');
  assert.ok(sv.inter.some(i => i.kind === 'restaurant' && i.type === 'cafe'), 'café'); assert.ok(sv.inter.filter(i => i.kind === 'travelcenter').length >= 3, 'loketten');
  assert.ok(sv.inter.some(i => i.kind === 'info') && sv.inter.filter(i => i.kind === 'ticket').length >= 4, 'info + automaten');
  assert.ok(sv.inter.filter(i => i.kind === 'seat').length >= 20, 'zitplaatsen');
  // bereikbaarheid van alle functies vanaf het plein
  const start = sv.nodes.plaza || sv.nodes.entrance || sv.nodes.square; const R = reach(sv, start); assert.ok(R.startOk);
  for (const k of ['hall', 'machines', 'counters', 'waitroom', 'boardSpot', 'hallLift', 'underLift', 'hallEscalator', 'cafe', 'underStair']) { const n = sv.nodes[k]; assert.ok(n, k); assert.ok(canReach(R, n), `${id}: ${k} onbereikbaar`); }
  // roltrap: van de onderdoorgang naar de hal
  const P = new Player(); const step = (t) => { for (let i = 0; i < t * 30; i++) { sv.vert.update(1 / 30, P); P.update(1 / 30, { fw: 0, st: 0 }, null); } };
  const E = sv.vert.escalators.at(-1); P.enterStation(sv, (E.c[0] + E.c[1]) / 2, E.ya, E.aa + Math.sign(E.ab - E.aa) * 0.3); step(20);
  assert.ok(Math.abs(P.p.y - E.yb) < 0.15, `${id}: boven via roltrap (${P.p.y.toFixed(2)} ≠ ${E.yb})`);
  // lift: onderdoorgang → hal, uitstappen
  const L = sv.vert.lifts.at(-1); P.p.x = L.cx; P.p.z = L.cz; P.p.y = L.levels[0]; sv.vert.call(L, 0); step(3); sv.vert.go(L); step(14);
  assert.equal(L.at, 1); assert.ok(Math.abs(P.p.y - L.levels[1]) < 0.1, `${id}: lift boven (${P.p.y.toFixed(2)})`); assert.ok(P.tryMove(-1.6, 0, null), 'uitstappen in de hal');
  // niet in het roltrapgat vallen vanuit de hal
  P.enterStation(sv, sv.nodes.hallEscalator.x, sv.nodes.hallEscalator.y, sv.nodes.hallEscalator.z); const y0 = P.p.y; const dz = Math.sign(E.aa - E.ab);
  for (let i = 0; i < 40; i++) P.tryMove(0, dz * 0.1, null); assert.ok(P.p.y > y0 - 0.3, `${id}: niet in de vide gevallen (${P.p.y.toFixed(2)})`);
  // reizigersroute: van de hal naar elk perron echt aflopen (navigatie + botsing)
  const walk = walkPlatforms(sv, sv.nodes.hall); assert.ok(walk.length >= 2); for (const w of walk) assert.ok(w.ok, `${id}: route hal → perron ${w.id} geblokkeerd`);
});

// 9.7 P2: Career 4.0, Company Manager, Life Simulation (pure logica, headless)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as K from '../src/gameplay/career4.js';

const D = JSON.parse(fs.readFileSync('data/career4.json', 'utf8'));
const career = JSON.parse(fs.readFileSync('data/career.json', 'utf8'));
const index = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes;
const trains = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')).trains;
const fresh = () => ({ rank: 0, xp: 0, money: 0, certs: [], passed: [], stats: {}, reports: [], achievements: [] });

test('career4: werkgevers bestaan alleen voor landen met speelbare routes', () => {
  const E = K.employers(D, index); assert.ok(E.length >= 10); assert.ok(E.every(e => e.routes > 0));
  assert.ok(E.find(e => e.cc === 'BE').routes >= 10);
});

test('career4: sollicitatie zonder theorie → opleiding; met theorie → aangenomen; wisselen houdt bevoegdheden', () => {
  const C = fresh();
  assert.equal(K.apply(C, D, 'be', 'conductor').status, 'training'); assert.equal(C.c4.employer, null);
  const wrong = K.gradeTheory(C, D, 'theory_conductor', D.questions.theory_conductor.map(() => 2)); assert.equal(wrong.pass, false);
  const ok = K.gradeTheory(C, D, 'theory_conductor', D.questions.theory_conductor.map(q => q.ok)); assert.equal(ok.pass, true);
  assert.equal(K.apply(C, D, 'be', 'conductor').status, 'hired'); assert.equal(C.c4.employer, 'be');
  K.recordTrip(C, { route: 'oostende-brussel', countries: ['BE'], trainId: 'nmbs_m7', trains, stars: 3, home: 'BE' });
  C.passed.push('theory'); assert.equal(K.apply(C, D, 'nl', 'driver').status, 'hired');
  assert.equal(C.c4.employer, 'nl'); assert.equal(C.c4.lic.routes['oostende-brussel'].trips, 1);
  assert.ok(C.c4.dossier.some(d => /gewisseld/.test(d.txt)));
});

test('career4: routekennis na 2 ritten, land na 2 goede ritten, STS telt niet', () => {
  const C = fresh(); C.passed.push('theory'); K.apply(C, D, 'be', 'driver');
  const trip = { route: 'brussel-koeln', countries: ['BE', 'DE'], trainId: 'br423', trains, stars: 2, home: 'BE' };
  let c = K.check(C, D, career, trip); assert.equal(c.solo, false); assert.ok(c.missing.includes('route') && c.missing.includes('country:DE'));
  K.recordTrip(C, { ...trip, spad: true }); assert.equal(C.c4.lic.routes['brussel-koeln'], undefined);
  K.recordTrip(C, trip); const g = K.recordTrip(C, trip).gained; assert.ok(g.includes('route:brussel-koeln') && g.includes('country:DE'));
  c = K.check(C, D, career, trip); assert.equal(c.solo, true, JSON.stringify(c));
  assert.equal(K.check(C, D, career, { ...trip, trainId: 'ice4' }).missing.includes('rank'), true);
});

test('career4: rooster = 5 werkdagen, ploeg per week, pauze, ritten op routes van de werkgever', () => {
  const C = fresh(); C.passed.push('theory'); K.apply(C, D, 'be', 'driver');
  const R = K.roster(C, D, index, trains, '2026-12-14'); assert.equal(R.shifts.length, 5);
  assert.ok(R.shifts.every(s => s.kind === R.kind && s.brk.min === 30 && s.hours === 8));
  for (const s of R.shifts) { const r = index.find(x => x.id === s.cfg.route); assert.ok((r.countries || [r.country]).includes('BE'), s.cfg.route); }
  assert.equal(K.roster(C, D, index, trains, '2026-12-14'), R); // stabiel binnen de week
  const kinds = new Set(['2026-12-07', '2026-12-14', '2026-12-21'].map(w => { C.c4.roster = null; return K.roster(C, D, index, trains, w).kind; })); assert.equal(kinds.size, 3);
});

test('career4: loon met nacht-/weekendtoeslag, beoordeling na 5 diensten, promotie treinbegeleider', () => {
  const C = fresh(); C.passed.push('theory_conductor'); K.apply(C, D, 'be', 'conductor');
  assert.equal(K.practical(C, D, 'conductor', { stars: 1 }).pass, false); assert.equal(K.practical(C, D, 'conductor', { stars: 3 }).pass, true);
  assert.equal(C.c4.roles.conductor.grade, 1);
  const sh = { role: 'conductor', hours: 8, kind: 'early', date: '2026-12-16' }, base = K.hourly(C, D, 'conductor') * 8;
  assert.equal(K.wage(C, D, sh, 60), Math.round(base * 100) / 100);
  assert.ok(K.wage(C, D, { ...sh, kind: 'night' }, 60) > base * 1.24); assert.ok(K.wage(C, D, { ...sh, date: '2026-12-19' }, 60) > base * 1.14);
  let promoted = false, reviews = 0;
  for (let w = 0; w < 5; w++) { C.c4.roster = null; const R = K.roster(C, D, index, trains, new Date(Date.parse('2026-11-02') + w * 7 * 86400000).toISOString().slice(0, 10));
    for (const s of R.shifts) { const r = K.completeShift(C, D, s.id, { score: 88 }); assert.ok(r.ok && r.pay > 0); if (r.review) reviews++; if (r.promoted) promoted = true; } }
  assert.equal(reviews, 5); assert.equal(C.c4.reviews.at(-1).grade, 'A'); assert.ok(promoted); assert.equal(C.c4.roles.conductor.grade, 2);
  assert.equal(K.completeShift(C, D, C.c4.done.at(-1), { score: 90 }).why, 'done');
  const d = K.dossier(C, D); assert.equal(d.shifts, 25); assert.ok(d.totalPay > 2000);
});

test('career4: dienstleidersscore volgt het echte verkeer', () => {
  assert.ok(K.dispatchScore({ minutes: 30, delayStart: 240, delayEnd: 60, routesSet: 6 }) > K.dispatchScore({ minutes: 30, delayStart: 60, delayEnd: 240, routesSet: 6 }));
  assert.ok(K.dispatchScore({ minutes: 30, spads: 1 }) < 40); assert.equal(K.dispatchScore({ minutes: 0 }), 0);
});

import * as Co from '../src/gameplay/company.js';
test('company: kopen/leasen, dienst, personeel, dag simuleren, onderhoud, goederen (alleen spelgeld)', () => {
  const c = Co.fresh('Test'), m7 = trains.find(s => s.id === 'nmbs_m7'), am = trains.find(s => s.id === 'nmbs_am08'), loco = trains.find(s => s.cat === 'freight');
  const cash0 = c.cash, u1 = Co.buy(c, m7).unit; assert.equal(c.cash, cash0 - Co.price(m7));
  const u2 = Co.buy(c, am, 'lease').unit; assert.equal(c.cash, cash0 - Co.price(m7)); const u3 = Co.buy(c, loco).unit;
  assert.equal(Co.addService(c, { route: 'oostende-brussel', unit: u1.id, perDay: 30 }, index).why, 'tooMany');
  assert.ok(Co.addService(c, { route: 'oostende-brussel', unit: u1.id, perDay: 4 }, index).ok);
  assert.equal(Co.addService(c, { route: 'brussel-antwerpen', unit: u1.id, perDay: 4 }, index).why, 'inuse');
  assert.ok(Co.addService(c, { route: 'brussel-antwerpen', unit: u2.id, perDay: 6 }, index).ok);
  // zonder personeel valt alles uit
  let d = Co.simulateDay(c, index, trains); assert.equal(d.trips, 0); assert.ok(d.cancelled > 0); assert.ok(d.profit < 0);
  const need = Co.staffNeed(c, index, trains); for (const k in need) Co.hire(c, k, need[k]);
  d = Co.simulateDay(c, index, trains); assert.ok(d.trips > 0 && d.cancelled === 0 && d.pax > 0 && d.rev > 0 && d.lease > 0 && d.energy > 0, JSON.stringify(d));
  assert.equal(d.profit, d.rev + d.pso + d.freightRev - d.cost);
  // onderhoud vereist depot; daarna slijtage terug op 0
  assert.equal(Co.maintain(c, u2.id).why, 'depot'); assert.ok(Co.buildDepot(c, 'BE').ok); const w = c.fleet.find(u => u.id === u2.id).wear; assert.ok(w > 0);
  assert.ok(Co.maintain(c, u2.id).ok); d = Co.simulateDay(c, index, trains); assert.equal(c.fleet.find(u => u.id === u2.id).wear, 0); assert.ok(d.cancelled >= 12); // 6× heen/terug uitgevallen tijdens onderhoud
  // goederen: alleen met goederenlocomotief, levering betaalt
  const o = c.freight.offers[0]; assert.equal(Co.acceptFreight(c, o, u1.id, trains).why, 'loco'); Co.hire(c, 'driver', 1); assert.ok(Co.acceptFreight(c, o, u3.id, trains).ok);
  let paid = 0; for (let i = 0; i < 6 && c.freight.active.length; i++) paid += Co.simulateDay(c, index, trains).freightRev; assert.equal(paid, o.pay); assert.equal(c.freight.done, 1);
  // verkopen kan niet zolang ingezet; deterministisch per dag
  assert.equal(Co.sell(c, u1.id, trains).why, 'inuse');
  const a = Co.fresh('X'), b = Co.fresh('X'); for (const z of [a, b]) { const u = Co.buy(z, m7).unit; Co.addService(z, { route: 'oostende-brussel', unit: u.id, perDay: 4 }, index); Co.hire(z, 'driver', 3); Co.hire(z, 'conductor', 3); }
  assert.deepEqual(Co.simulateDay(a, index, trains), Co.simulateDay(b, index, trains));
});

import * as Life from '../src/gameplay/life.js';
test('life: behoeften verlopen in speltijd, eten/drinken, slapen, kleding, agenda met dienst en herinnering, reisgeschiedenis', () => {
  const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s = Life.state(store); assert.equal(s.energy, 80);
  Life.tick(s, 8 * 3600); Life.tick(s, 12 * 3600); assert.equal(Math.round(s.energy), 60); assert.equal(Math.round(s.food), 42);
  Life.tick(s, 14 * 3600, { working: true }); assert.equal(Math.round(s.energy), 46);
  assert.equal(Life.itemKind('Mosselen met frieten').kind, 'food'); assert.equal(Life.itemKind('Espresso').energy, 12); assert.equal(Life.itemKind('Regenjas').slot, 'coat'); assert.equal(Life.itemKind('Krant').kind, 'other');
  Life.addItem(s, 'Broodje kaas'); Life.addItem(s, 'Regenjas'); const f0 = s.food; assert.ok(Life.use(s, 'Broodje kaas').ok); assert.equal(s.food, f0 + 30); assert.equal(s.inv['Broodje kaas'], undefined);
  assert.equal(Life.use(s, 'Broodje kaas').why, 'none'); assert.equal(Life.use(s, 'Regenjas').worn, true); assert.equal(s.worn.coat, 'Regenjas'); assert.equal(Life.use(s, 'Regenjas').worn, false);
  s.energy = 10; assert.equal(Life.warnings(s).length, 1); Life.sleep(s, 8); assert.equal(s.energy, 100); assert.equal(s.days, 1);
  assert.ok(Life.addEvent(s, { date: '2026-12-16', hour: 12.5, text: 'Lunch in Brugge' }).ok); assert.equal(Life.addEvent(s, { date: '2026-12-16', hour: 25, text: 'x' }).ok, false);
  const roster = { shifts: [{ id: 'w:be:driver:2', date: '2026-12-16', kind: 'early', start: 5.5, brk: { at: 9.5, min: 30 }, place: 'Oostende' }] };
  const day = Life.dayAgenda(s, '2026-12-16', { roster }); assert.deepEqual(day.map(e => e.kind), ['shift', 'break', 'own']);
  assert.equal(Life.due(s, '2026-12-16', 4.0, day).length, 0); assert.equal(Life.due(s, '2026-12-16', 5.2, day)[0].kind, 'shift'); assert.equal(Life.due(s, '2026-12-16', 5.3, day).length, 0);
  Life.addTrip(s, { role: 'driver', km: 120, countries: ['BE'] }); Life.addTrip(s, { role: 'passenger', km: 30, countries: ['BE', 'DE'] });
  const st = Life.tripStats(s); assert.equal(st.km, 150); assert.equal(st.driven, 1); assert.deepEqual(st.countries, ['BE', 'DE']);
  Life.saveState(s, store); assert.equal(Life.state(store).trips.length, 2);
});

import { CloudSave, SYNC_KEYS } from '../src/save/cloud.js';
test('cloud save v3: maatschappij en life gaan mee; een oudere (v2) cloudstand wist ze niet', () => {
  const mem = new Map(), st = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  assert.ok(SYNC_KEYS.includes('rw.company') && SYNC_KEYS.includes('rw.life'));
  const cs = new CloudSave({ storage: st, api: async () => ({}) }); mem.set('rw.company', '{"v":1}'); mem.set('rw.life', '{"v":1}'); mem.set('tsd2.career', '{}');
  const snap = cs.snapshot(); assert.equal(snap.v, 3); assert.equal(snap.keys['rw.company'], '{"v":1}');
  cs.apply({ v: 2, keys: { 'tsd2.career': '{"rank":1}' } }); assert.equal(mem.get('rw.company'), '{"v":1}'); assert.equal(mem.get('tsd2.career'), '{"rank":1}');
  cs.apply({ v: 3, keys: { 'tsd2.career': '{}' } }); assert.equal(mem.has('rw.company'), false);
});

import * as THREE from 'three';
import { Kusttram } from '../src/city/kusttram.js';
test('public transport 3.0: echte OSM-lijnen Gent/Brussel → rijdende trams met lijnnummer, kleur en haltes; metro in de tunnel onzichtbaar', async () => {
  globalThis.document ??= { createElement: () => ({ getContext: () => null, width: 0, height: 0 }) };
  const { transitFromData } = await import('../src/city/cityLayer.js');
  const fake = (lon0, lat0) => ({ id: 'x', ctx: { H: () => 0 }, proj: (lat, lon) => [(lon - lon0) * 111320 * Math.cos(lat0 * Math.PI / 180), -(lat - lat0) * 110540] });
  const gentD = JSON.parse(fs.readFileSync('data/world/transit/gent.json', 'utf8')); assert.match(gentD.license, /ODbL/);
  const gent = fake(3.72, 51.045); gent.id = 'gent'; const net = transitFromData(gent, gentD);
  assert.deepEqual([...new Set(net.lines.map(l => l.ref))].sort(), ['T1', 'T2', 'T3', 'T4']);
  const k = new Kusttram(gent, new THREE.Scene(), 'summer', net); assert.ok(k.lines.length >= 8, 'beide richtingen per lijn');
  const T1 = k.lines.find(L => L.ref === 'T1'); assert.equal(T1.colour, '#FFCC00'); assert.ok(T1.stops.length >= 12); assert.ok(T1.stops.some(s => /Gent Zuid/.test(s.name)));
  const n = k.update(12 * 3600); assert.ok(n >= 8, 'trams in dienst om 12u: ' + n); assert.ok(k.mStripe.count > 0 && k.mStripe.instanceColor);
  const dep = k.departures(T1.stops[3].name, 12 * 3600, 2); assert.ok(dep.length >= 2 && dep.every(d => d.ref && d.time >= 12 * 3600)); assert.equal(k.update(3 * 3600), 0, 'geen dienst om 3u');
  const bx = fake(4.3625, 50.8475); bx.id = 'brussel'; const bnet = transitFromData(bx, JSON.parse(fs.readFileSync('data/world/transit/brussel.json', 'utf8')));
  const kb = new Kusttram(bx, new THREE.Scene(), 'summer', bnet); const metro = kb.lines.filter(L => L.mode === 'subway'); assert.ok(metro.length >= 4 && metro.every(L => L.headway === 360));
  kb.lines = metro; kb.update(12 * 3600); assert.ok(kb.last.length > 0); assert.ok(kb.mBody.count < kb.last.length * 5 * 0.15, `metro rijdt ondergronds: ${kb.mBody.count} van ${kb.last.length * 5} bakken zichtbaar (alleen bovengrondse stukken)`);
});
test('multimodale planner: tramrit direct en met overstap (Gent), trein → te voet → tram', async () => {
  const { transitFromData } = await import('../src/city/cityLayer.js'); const { plan } = await import('../src/gameplay/transitPlan.js');
  const gent = { id: 'gent', ctx: { H: () => 0 }, proj: (lat, lon) => [(lon - 3.72) * 111320 * Math.cos(51.045 * Math.PI / 180), -(lat - 51.045) * 110540] };
  const k = new Kusttram(gent, new THREE.Scene(), 'summer', transitFromData(gent, JSON.parse(fs.readFileSync('data/world/transit/gent.json', 'utf8'))));
  const T1 = k.lines.find(L => L.ref === 'T1'), a = T1.stops[1].name, b = T1.stops[8].name;
  const d = k.trip(a, b, 12 * 3600); assert.ok(d && d.legs.length === 1 && d.legs[0].ref === 'T1' && d.arr > d.dep && d.dep >= 12 * 3600, 'directe rit');
  assert.ok(d.arr - d.dep > 60 && d.arr - d.dep < 3600, 'rijtijd volgt het rijprofiel: ' + (d.arr - d.dep));
  // overstap: halte die alleen T4 heeft → halte die alleen T1 heeft
  const only = (ref) => k.stopNames().filter(s => s.refs.length === 1 && s.refs[0] === ref); const x = only('T4')[2], y = only('T1')[2]; assert.ok(x && y);
  const o = k.trip(x.name, y.name, 12 * 3600); assert.ok(o && o.legs.length === 2 && o.legs[0].ref === 'T4' && o.legs[1].ref === 'T1' && o.legs[1].dep >= o.legs[0].arr + 90, 'overstap met minstens 90 s');
  assert.equal(k.trip(x.name, y.name, 2 * 3600 + 86400 * 0)?.legs?.[0]?.dep >= 5.5 * 3600, true, 'nachts: eerste rit na 05:30');
  // volledige planner: speler in een station buiten de stad → trein (ui.plan) → wandelen → tram
  const city = { tram: k, bounds: [-6000, -6000, 6000, 6000], name: 'Gent', contains(px, pz) { return px > -6000 && px < 6000 && pz > -6000 && pz < 6000; } };
  const stGent = { id: 'gent-sint-pieters', name: 'Gent-Sint-Pieters', passenger: true, s: 0 }, stBrugge = { id: 'brugge', name: 'Brugge', passenger: true, s: -40000 };
  const sp = k.stopNames().find(s => /Sint-Pieters/.test(s.name)) || k.stopNames()[0];
  const g = { time: 11 * 3600, world: { city: { trams: [k], cities: [city] } }, infra: { stations: [stGent, stBrugge] }, route: { pos: (s) => s === 0 ? { x: sp.x + 50, z: sp.z } : { x: -40000, z: 0 } },
    player: { space: { kind: 'station', sv: { st: stBrugge, toWorld: () => ({ x: -40000, z: 0 }) } }, p: { x: 0, y: 0, z: 0 } } };
  const ui = { plan: (f, t) => f === 'brugge' && t === 'gent-sint-pieters' ? [{ dep: 11 * 3600 + 600, arr: 11 * 3600 + 600 + 1500, legs: [{ train: 'IC 1234', track: '5', to: 'Gent-Sint-Pieters' }] }] : [] };
  const r = plan(g, ui, 0, y.name); assert.ok(!r.error, r.error); assert.equal(r.legs[0].kind, 'train'); assert.equal(r.legs[1].kind, 'walk');
  assert.ok(r.legs.slice(2).every(l => l.kind === 'tram') && r.legs.length >= 3); assert.ok(r.legs[2].dep >= r.legs[0].arr + 120, 'overstaptijd trein → tram');
  const none = plan({ ...g, world: { city: { trams: [], cities: [] } } }, ui, 0, y.name); assert.ok(none.error);
});

test('9.7: alleen steden met OV-data vragen data/world/transit op (geen 404 voor Brugge e.d.)', async () => {
  const { TRANSIT_CITIES, loadTransit } = await import('../src/city/cityLayer.js');
  const files = fs.readdirSync('data/world/transit').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
  assert.deepEqual([...TRANSIT_CITIES].sort(), files, 'lijst = bestanden in data/world/transit');
  const calls = []; const old = globalThis.fetch; globalThis.fetch = async (u) => { calls.push(String(u)); return { ok: false }; };
  try { assert.equal(await loadTransit({ id: 'brugge' }, 'http://x/'), null); assert.equal(calls.length, 0, 'geen verzoek voor Brugge'); }
  finally { globalThis.fetch = old; }
});

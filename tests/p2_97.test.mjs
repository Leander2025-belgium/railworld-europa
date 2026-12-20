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

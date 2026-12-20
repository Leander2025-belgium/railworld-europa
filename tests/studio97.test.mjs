// 9.7 Route & Scenario Studio: scenario v2 (weer, verstoringen, eigen diensten, eigen dienstregeling), validatie, undo/redo
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld, buildTraffic, readJSON } from './simHarness.mjs';
import { sanitizeScenario, exportJSON, importJSON, toStartCfg } from '../src/gameplay/scenarios.js';
import { sanitizeStudio, validate, ttWithServices, routeGeom, History, STUDIO_KINDS } from '../src/gameplay/studio.js';
import { generateTimetable } from '../src/traffic/timetable.js';
import { Disruptions } from '../src/traffic/events.js';
const route = readJSON('data/routes/oostende-brussel.json'), trains = readJSON('data/trains.json').trains;
const base = { id: 'sc-t', name: 'Studio-test', route: 'oostende-brussel', trainId: 'nmbs_am08', from: 'oostende', to: 'brugge', time: 9 * 3600 };

test('v1-scenario blijft geldig en krijgt lege studiolijsten; v2 overleeft export/import', () => {
  const v1 = importJSON(JSON.stringify({ format: 'railworld-scenario', version: 1, scenario: base })); assert.deepEqual([v1.weatherPlan, v1.disruptions, v1.services], [[], [], []]); assert.equal(v1.stopPlan, undefined);
  const v2 = sanitizeScenario({ ...base, weatherPlan: [{ at: 20, type: 'snow' }, { at: 5, type: 'fog' }, { at: 1, type: 'lava' }], disruptions: [{ at: 3, kind: 'tsr', km: 40, len: 900, v: 30, dur: 15 }, { kind: 'meteoriet' }],
    services: [{ trainId: 'nmbs_m7', dir: 1, stops: ['brugge', 'gent-sint-pieters'], time: 9.5 * 3600, count: 2, every: 30 }, { trainId: 'x', stops: ['a'] }], stopPlan: { stops: ['brugge'], dwell: 90 } });
  assert.deepEqual(v2.weatherPlan.map(w => w.type), ['fog', 'snow'], 'gesorteerd, ongeldig type weg'); assert.equal(v2.disruptions.length, 1); assert.equal(v2.services.length, 1); assert.equal(v2.stopPlan.dwell, 90);
  const j = JSON.parse(exportJSON(v2)); assert.equal(j.version, 2); assert.deepEqual(importJSON(JSON.stringify(j)), v2);
  const cfg = toStartCfg(v2); assert.deepEqual(cfg.services, v2.services); assert.deepEqual(cfg.weatherPlan, v2.weatherPlan); assert.equal(cfg.stopPlan.dwell, 90);
  assert.ok(STUDIO_KINDS.length >= 8); assert.deepEqual(sanitizeStudio({}).services, []);
});
test('validatie: geldige scenario\'s zonder fouten, fouten bij km buiten traject, verkeerde volgorde, onbekende haltes, niet-toegelaten trein', () => {
  const G = routeGeom(route); assert.ok(G.L > 100000 && G.stations.length >= 8); const ctx = { route: G, trains, compat: (t) => t.id !== 'ice4' };
  const ok = sanitizeScenario({ ...base, disruptions: [{ at: 2, kind: 'tsr', km: 30, len: 500, v: 40, dur: 10 }], services: [{ trainId: 'nmbs_m7', dir: 1, stops: ['oostende', 'brugge'], time: 36000, count: 1, every: 60 }] });
  assert.deepEqual(validate(ok, ctx).filter(x => x.level === 'error'), []);
  const bad = sanitizeScenario({ ...base, trainId: 'ice4', disruptions: [{ at: 2, kind: 'tsr', km: 500, dur: 10 }], services: [{ trainId: 'nmbs_m7', dir: 1, stops: ['brugge', 'oostende', 'nergens'], time: 36000 }] });
  const msgs = validate(bad, ctx).filter(x => x.level === 'error').map(x => x.msg).join(' | ');
  for (const re of [/niet toegelaten/, /buiten het traject/, /onbekende haltes/, /rijrichting/]) assert.match(msgs, re);
});
test('eigen treinservices rijden in de dienstregeling (zelfde generator, echte haltetijden)', () => {
  const w = buildWorld('oostende-brussel'), tt = readJSON('data/timetables/oostende-brussel.json');
  const svc = sanitizeStudio({ services: [{ trainId: 'nmbs_m7', dir: 1, stops: ['oostende', 'brugge', 'gent-sint-pieters'], time: 10 * 3600 + 7 * 60, count: 3, every: 40 }] }).services;
  const R0 = generateTimetable(w.ctx, tt, w.catalog, { seed: 7 }), R1 = generateTimetable(w.ctx, ttWithServices(tt, svc, w.ctx.infra.stationById), w.catalog, { seed: 7 });
  const mine = R1.filter(r => r.lineId === 'USR1'); assert.equal(R1.length, R0.length + 3); assert.equal(mine.length, 3);
  assert.deepEqual(mine.map(r => r.stops[0].dep), [36420, 38820, 41220]); assert.ok(mine.every(r => r.typeId.startsWith('nmbs_m7') && r.stops.length === 3 && r.stops[2].arr > r.stops[1].dep && r.dest === 'Gent-Sint-Pieters'));
});
test('geplande verstoringen gebruiken het bestaande systeem en ruimen op na afloop', () => {
  const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 9 * 3600); const D = new Disruptions(tr, { enabled: false, seed: 3 });
  const e1 = D.scripted({ kind: 'tsr', km: 30, len: 600, v: 40, dur: 1 }); assert.ok(e1 && tr.ctx.tsr.includes(e1) && Math.abs(e1.s0 - 30000) < 1 && e1.v === 40);
  const e2 = D.scripted({ kind: 'lowAdhesion', km: 50, len: 800, dur: 1 }); assert.ok(tr.ctx.adhesionAt(50400) < 1);
  const e3 = D.scripted({ kind: 'signalFailure', km: 60, dur: 1 }); const sg = tr.ctx.infra.signals.find(s => s.id === e3.signal); assert.ok(sg.failed && Math.abs(sg.s - 60000) < 8000);
  const e4 = D.scripted({ kind: 'catenary', km: 70, len: 300, dur: 1 }); assert.ok(tr.ctx.noPowerAt(70100));
  tr.time += 120; D.update(0.1, null); assert.ok(!tr.ctx.tsr.includes(e1) && tr.ctx.adhesionAt(50400) === 1 && !sg.failed && !tr.ctx.noPowerAt(70100), 'alles opgeruimd'); assert.ok([e2, e4].every(Boolean));
});
test('ongedaan maken / opnieuw', () => {
  const H = new History(); H.push({ a: 1 }); H.push({ a: 2 }); H.push({ a: 3 }); assert.deepEqual(H.undo(), { a: 2 }); assert.deepEqual(H.undo(), { a: 1 }); assert.equal(H.undo(), null);
  assert.deepEqual(H.redo(), { a: 2 }); H.push({ a: 9 }); assert.equal(H.redo(), null, 'nieuwe wijziging wist redo'); assert.ok(H.canUndo);
});

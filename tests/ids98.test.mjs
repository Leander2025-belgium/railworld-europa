// 9.8-regressie: unieke trein-id's in een samengestelde reis (Brussel → Frankfurt). Twee segmentdienstregelingen
// gebruikten dezelfde nummers (ICE 11–18); de interlocking gaf daardoor de rijweg van de verkeerde trein vrij.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { planThrough } from '../src/gameplay/through.js';
import { composeJourney, composeTimetable } from '../src/world/continental.js';
import { Route } from '../src/world/routeCore.js';
import { Infra } from '../src/railway/infra.js';
import { Interlocking } from '../src/signalling/interlocking.js';
import { buildDrops } from '../src/traffic/driverAI.js';
import { generateTimetable, makeCatalog, uniqueRunIds } from '../src/traffic/timetable.js';
const rd = (p) => JSON.parse(fs.readFileSync('data/' + p, 'utf8'));

test('uniqueRunIds: latere dubbels krijgen een achtervoegsel, de eerste blijft ongewijzigd', () => {
  const r = uniqueRunIds([{ id: 'ICE 15' }, { id: 'IC 1' }, { id: 'ICE 15' }, { id: 'ICE 15' }]);
  assert.deepEqual(r.map(x => x.id), ['ICE 15', 'IC 1', 'ICE 15-2', 'ICE 15-3']);
  assert.equal(r[2].idBase, 'ICE 15');
});

test('samengestelde reis Brussel → Frankfurt: geen dubbele trein-id\'s', async () => {
  const ctx = { termini: rd('termini.json').stations, conn: rd('routes/connections.json'), index: rd('routes/index.json').routes, trains: rd('trains.json').trains, load: async (id) => rd('routes/' + id + '.json') };
  const p = await planThrough(ctx, { route: 'brussel-koeln', from: 'brussel-zuid', dir: 1, dest: 'Frankfurt (Main) Hbf', trainId: 'ice3' });
  const L = p.legs.find(l => l.kind === 'journey'); assert.ok(L, 'reisdeel gevonden');
  const J = composeJourney(L.segments.map(g => ({ data: rd('routes/' + g.route + '.json'), from: g.from, to: g.to })), { id: L.id, name: L.name });
  const route = new Route(J), tt = (id) => { try { return rd('timetables/' + id + '.json'); } catch { return null; } };
  const T = composeTimetable(J, L.segments.map(g => tt(g.route)), { trains: ['ice3'] });
  const infra = new Infra(route), w = { route, infra, ilk: new Interlocking(infra), drops: buildDrops(route), tsr: [], adhesion: 1 };
  const runs = generateTimetable(w, T, makeCatalog(rd('trains.json')), { seed: 7 });
  const ids = runs.map(r => r.id); assert.ok(runs.length > 100);
  assert.equal(new Set(ids).size, ids.length, 'dubbele id\'s: ' + ids.filter((x, i) => ids.indexOf(x) !== i).slice(0, 5).join(', '));
  // 10.0: Keulen–Frankfurt heeft nu de echte GTFS-dienstregeling (gtfs.de) i.p.v. de gegenereerde met het dubbele 'ICE 15'.
  // De ontdubbeling zelf blijft getest in 'eigen rit … nooit een bestaand treinnummer' (freeRunId) en hierboven (unieke id's).
  assert.ok(T.lines.some(l => l.source === 'gtfs-de'), 'samengestelde regeling gebruikt de echte GTFS-ritten');
});

import { freeRunId } from '../src/traffic/timetable.js';
import { worldSnapshot, diff } from '../src/net/protocol.js';
import { buildWorld, buildTraffic } from './simHarness.mjs';

test('eigen rit van de speler krijgt nooit een bestaand treinnummer', () => {
  const runs = [{ id: 'GC 3101' }, { id: 'GC 3102' }, { id: 'IC 1' }];
  assert.equal(freeRunId(runs, 'GC 3101'), 'GC 3103');
  assert.equal(freeRunId(runs, 'DPF 3500'), 'DPF 3500');
  assert.equal(freeRunId([{ id: 'X' }], 'X'), 'X 2');
});

test('alle 175 routes: unieke trein-id\'s in de dienstregeling (werkdag en zondag)', () => {
  const ids = fs.readdirSync('data/timetables').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(id => fs.existsSync(`data/routes/${id}.json`));
  assert.ok(ids.length >= 175, 'aantal routes ' + ids.length); const bad = [];
  for (const id of ids) { const w = buildWorld(id); for (const dayType of ['weekday', 'sunday']) { const { runs } = buildTraffic(w, 8 * 3600, { dayType }); const s = new Set(runs.map(r => r.id)); if (s.size !== runs.length) bad.push(id + '/' + dayType); } }
  assert.deepEqual(bad, []);
});

test('verkeer, multiplayer-snapshot en reizigers: één trein per id (Brussel → Frankfurt, 30 min)', async () => {
  const ctx = { termini: rd('termini.json').stations, conn: rd('routes/connections.json'), index: rd('routes/index.json').routes, trains: rd('trains.json').trains, load: async (id) => rd('routes/' + id + '.json') };
  const p = await planThrough(ctx, { route: 'brussel-koeln', from: 'brussel-zuid', dir: 1, dest: 'Frankfurt (Main) Hbf', trainId: 'ice3' });
  const L = p.legs.find(l => l.kind === 'journey'), J = composeJourney(L.segments.map(g => ({ data: rd('routes/' + g.route + '.json'), from: g.from, to: g.to })), { id: L.id, name: L.name });
  const route = new Route(J), tt = (id) => { try { return rd('timetables/' + id + '.json'); } catch { return null; } };
  const T = composeTimetable(J, L.segments.map(g => tt(g.route)), { trains: ['ice3'] });
  const infra = new Infra(route), w = { route, infra, ilk: new Interlocking(infra), drops: buildDrops(route), tsr: [], adhesion: 1 };
  const { TrafficSim } = await import('../src/traffic/traffic.js');
  const cat = makeCatalog(rd('trains.json')); const tr = new TrafficSim(w, generateTimetable(w, T, cat, { seed: 7 }), cat, {}); tr.warmStart(8 * 3600);
  let prev = null, paxSeen = 0;
  for (let k = 0; k < 3600; k++) { tr.step(0.5); if (k % 120 === 0) {
    const ids = tr.trains.map(t => t.id); assert.equal(new Set(ids).size, ids.length, 'dubbele live-id');
    assert.equal(tr.byId.size, tr.trains.length, 'byId dekt alle treinen');
    const snap = worldSnapshot({ traffic: tr, infra }); assert.equal(new Set(snap.trains.map(x => x[0])).size, snap.trains.length);
    const d = diff(prev, snap); if (prev) assert.ok(Array.isArray(d.trains)); prev = snap;
    const own = new Map(); let n = 0; for (const t of tr.trains) for (const q of t.pax || []) { n++; assert.ok(!own.has(q) || own.get(q) === t, 'reiziger in twee treinen'); own.set(q, t); } paxSeen = Math.max(paxSeen, n); } }
  assert.ok(paxSeen > 100, 'reizigers gesimuleerd: ' + paxSeen);
});

import { dropDuplicateTrips } from '../src/traffic/timetable.js';
test('treindelen met hetzelfde nummer en dezelfde tijden worden één trein (NJ 421 Amsterdam → Koblenz / Innsbruck)', () => {
  const a = { id: 'NJ 421', lineId: 'L', dir: 1, typeId: 'x', stops: [{ station: 'a', arr: null, dep: 100 }, { station: 'b', arr: 200, dep: null }] };
  const r = dropDuplicateTrips([{ ...a, dest: 'X' }, { ...a, dest: 'Y', typeId: 'z' }, { ...a, stops: [{ station: 'a', arr: null, dep: 160 }, a.stops[1]] }]);
  assert.equal(r.length, 2); assert.equal(r[0].dest, 'X / Y');
  const { runs } = buildTraffic(buildWorld('amsterdam-arnhem'), 8 * 3600, { dayType: 'weekday' });
  const nj = runs.filter(x => x.id === 'NJ 421' || x.idBase === 'NJ 421'); assert.equal(nj.length, 1); assert.match(nj[0].dest, / \/ /);
});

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
  assert.ok(runs.some(r => r.idBase === 'ICE 15'), 'het dubbele treinnummer bestaat echt in de bron');
});

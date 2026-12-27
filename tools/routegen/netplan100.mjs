#!/usr/bin/env node
// 10.0 RailPhone 3.0: offline Europees reisnetwerk voor de reisplanner (src/gameplay/europlanner.js).
// Voor elke speelbare route wordt de dienstregeling gegenereerd zoals het spel ze rijdt (generateTimetable, werkdag, seed 7):
// echte GTFS/iRail-ritten waar beschikbaar, anders de gegenereerde regeling (veld 'gen' per rit). Stations die in
// data/routes/connections.json in dezelfde overstapgroep zitten (zelfde UIC/Wikidata) worden één knoop, zodat de planner
// over routes heen kan overstappen.  node --import ./tests/three-loader.mjs tools/routegen/netplan100.mjs
import fs from 'node:fs';
import { buildWorld, readJSON } from '../../tests/simHarness.mjs';
import { generateTimetable } from '../../src/traffic/timetable.js';
const conn = readJSON('data/routes/connections.json'), index = readJSON('data/routes/index.json').routes;
const group = new Map(); for (const [k, list] of Object.entries(conn.stations || {})) for (const e of list) group.set(e.route + '|' + e.station, k);
const nodes = [], nodeIdx = new Map(), LL = new Map();
const node = (route, st, name) => { const k = group.get(route + '|' + st) || route + '|' + st; if (!nodeIdx.has(k)) { nodeIdx.set(k, nodes.length); const ll = LL.get(route + '|' + st) || [null, null]; nodes.push([k, name, route, st, ll[0], ll[1], []]); } const N = nodes[nodeIdx.get(k)]; if (name && name !== N[1] && !N[6].includes(name)) N[6].push(name); return nodeIdx.get(k); };
const trips = [], routes = []; let nRuns = 0, nReal = 0;
for (const r of index) {
  let w, tt; try { w = buildWorld(r.id); tt = readJSON(`data/timetables/${r.id}.json`); } catch (e) { console.error(r.id, 'overgeslagen:', e.message); continue; }
  for (const st of w.route.data.stations) if (st.lat != null) LL.set(r.id + '|' + st.id, [+st.lat.toFixed(5), +st.lon.toFixed(5)]);
  const real = new Set(tt.lines.filter(l => l.source).map(l => l.id)); const ri = routes.length; routes.push([r.id, r.name || r.id, tt.source?.name || null]);
  const runs = generateTimetable(w.ctx, tt, w.catalog, { seed: 7, dayType: 'weekday' });
  for (const run of runs) { if (run.freight || run.cancelled) continue; const st = run.stops.filter(s => s.arr != null || s.dep != null); if (st.length < 2) continue;
    trips.push([run.id, ri, real.has(run.lineId) ? 0 : 1, run.dest || '', st.map(s => [node(r.id, s.station, s.name), s.arr ?? s.dep, s.dep ?? s.arr, s.track || ''])]); nRuns++; if (real.has(run.lineId)) nReal++; }
}
// overstappen te voet tussen verschillende knopen die dicht bij elkaar liggen (bv. twee stations in dezelfde stad)
const WALK = 1.2, DETOUR = 1.35, MAXW = 1200, foot = [];
const hav = (a, b, c, d) => { const R = 6371000, p1 = a * Math.PI / 180, p2 = c * Math.PI / 180, dp = p2 - p1, dl = (d - b) * Math.PI / 180; return 2 * R * Math.asin(Math.sqrt(Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2)); };
const cell = new Map(), ck = (la, lo) => Math.floor(la * 80) + ':' + Math.floor(lo * 50);
nodes.forEach((n, i) => { if (n[4] == null) return; const k = ck(n[4], n[5]); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
nodes.forEach((n, i) => { if (n[4] == null) return; const a = Math.floor(n[4] * 80), b = Math.floor(n[5] * 50);
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const j of cell.get((a + x) + ':' + (b + y)) || []) { if (j <= i) continue; const d = hav(n[4], n[5], nodes[j][4], nodes[j][5]); if (d <= MAXW) foot.push([i, j, Math.round(d * DETOUR / WALK + 120)]); } });
// 10.1: doorgaande reizen (journeys.json) als routereeksen, zodat de planner een routegrens die in het spel zonder laadscherm
// door te rijden is kan onderscheiden van een echte overstap
const jr = (() => { try { return readJSON('data/routes/journeys.json').journeys.map(j => [j.id, j.name, j.segments.map(x => x.route)]); } catch { return []; } })();
const out = { version: 2, foot, journeys: jr, generated: new Date().toISOString(), note: 'Offline reisnetwerk (werkdag). gen=1: gegenereerde dienstregeling (patroon van het werkelijke aanbod, geen officiële); gen=0: echte bron (GTFS/iRail).', routes, nodes, trips };
fs.writeFileSync('data/network/europlan100.json', JSON.stringify(out));
console.log('looppaden', foot.length, 'routes', routes.length, 'knopen', nodes.length, 'ritten', nRuns, 'waarvan echte bron', nReal, 'bytes', fs.statSync('data/network/europlan100.json').size);

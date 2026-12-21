// 9.7.1 lange-afstandsregressie: plant doorgaande ritten (Continuous Journey 2.0) en rijdt elk samengesteld deel
// met de echte Node-verkeerssimulatie (AI-machinisten, interlocking, PZB/ATP-remcurven): SPAD's, aankomsten, vastgelopen
// treinen en of de doorgaande EC de volledige reis aflegt. Gebruik: node --import ./tests/three-loader.mjs tools/longdist971.mjs <uit.json>
import fs from 'fs';
import { planThrough } from '../src/gameplay/through.js';
import { composeJourney, composeTimetable } from '../src/world/continental.js';
import { Route } from '../src/world/routeCore.js';
import { Infra } from '../src/railway/infra.js';
import { Interlocking } from '../src/signalling/interlocking.js';
import { buildDrops } from '../src/traffic/driverAI.js';
import { generateTimetable, makeCatalog } from '../src/traffic/timetable.js';
import { TrafficSim } from '../src/traffic/traffic.js';
const rd = (p) => JSON.parse(fs.readFileSync('data/' + p, 'utf8'));
const ctx = { termini: rd('termini.json').stations, conn: rd('routes/connections.json'), index: rd('routes/index.json').routes, trains: rd('trains.json').trains, load: async (id) => rd('routes/' + id + '.json') };
const catalog = makeCatalog(rd('trains.json'));
const tt = (id) => { try { return rd('timetables/' + id + '.json'); } catch { return null; } };
const CASES = [
  { route: 'koeln-frankfurt', from: 'koln-hbf', dir: 1, lastStop: 'frankfurt-main-hbf', dest: 'München Hbf', trainId: 'ice3' },
  { route: 'oostende-brussel', from: 'oostende', dir: 1, dest: 'München Hbf', trainId: 'ice406' },
  { route: 'oostende-brussel', from: 'oostende', dir: 1, dest: 'Köln Hbf', trainId: 'ice406' },
  { route: 'hamburg-hannover', from: 'hamburg-hbf', dir: 1, dest: 'München Hbf', trainId: 'ice3' },
  { route: 'rotterdam-amsterdam', from: 'amsterdam-centraal', dir: -1, dest: 'Brussel-Zuid', trainId: 'ns_icng' },
  { route: 'paris-lille', from: 'paris-nord', dir: 1, dest: 'Bruxelles-Midi', trainId: 'eurostar' },
  { route: 'brussel-koeln', from: 'brussel-zuid', dir: 1, dest: 'Frankfurt (Main) Hbf', trainId: 'ice3' },
  { route: 'frankfurt-nuernberg', from: 'frankfurt-main-hauptbahnhof', dir: 1, dest: 'München Hbf', trainId: 'ice3' },
];
const out = [], step = 0.5, simH = +(process.env.SIM_H || 2);
for (const c of CASES) {
  const rec = { case: `${c.route}${c.from ? '@' + c.from : ''} → ${c.dest}` };
  try {
    const p = await planThrough(ctx, c); rec.reachable = p.reachable; rec.playableEnd = p.playableEnd; rec.reversals = p.reversals?.length || 0; rec.legs = [];
    if (!p.reachable) { rec.why = p.why || p.reason || null; out.push(rec); console.log(JSON.stringify(rec)); continue; }
    for (const L of p.legs) {
      const lr = { id: L.id, kind: L.kind || 'route' }; rec.legs.push(lr);
      if (L.kind !== 'journey') { lr.note = 'gewone route (zie 175-routesregressie)'; continue; }
      const segs = L.segments.map(g => ({ data: rd('routes/' + g.route + '.json'), from: g.from, to: g.to }));
      const J = composeJourney(segs, { id: L.id, name: L.name }); const route = new Route(J);
      const T = composeTimetable(J, L.segments.map(g => tt(g.route)), { trains: [c.trainId] });
      const infra = new Infra(route), ilk = new Interlocking(infra), wctx = { route, infra, ilk, drops: buildDrops(route), tsr: [], adhesion: 1 };
      const runs = generateTimetable(wctx, T, catalog, { seed: 7 }); const tr = new TrafficSim(wctx, runs, catalog, {}); tr.warmStart(8 * 3600);
      let spad = 0, arr = 0, thrDone = 0, thrSeen = new Set(); const lastName = J.stations.at(-1).name, firstName = J.stations[0].name;
      tr.on((t, x) => { if (t === 'spad') spad++; if (t === 'arrive') { arr++; const tn = x?.train; if (tn?.run?.lineId === 'EC-reis' && x.idx >= tn.run.stops.length - 1) thrDone++; } });
      let maxThroughS = 0; const t0 = performance.now();
      for (let t = 0; t < simH * 3600; t += step) { tr.step(step); for (const tn of tr.trains) if (tn.run?.lineId === 'EC-reis') { thrSeen.add(tn.id); const prog = tn.dir > 0 ? tn.sFront : route.L - tn.sFront; if (Number.isFinite(prog)) maxThroughS = Math.max(maxThroughS, prog); } }
      const stuck = tr.trains.filter(t => !t.player && t.state === 'run' && Math.abs(t.phys?.v ?? 1) < 0.05 && !t.stopped && !t.atStation).length, longWait = tr.trains.filter(t => !t.player && t.state === 'run' && t.waitSignal > 600).length;
      Object.assign(lr, { km: +(route.L / 1000).toFixed(1), stations: J.stations.length, from: firstName, to: lastName, runs: runs.length, throughRuns: runs.filter(r => r.lineId === 'EC-reis').length, throughSeen: thrSeen.size, throughCompleted: thrDone, spad, arrivals: arr, stuckNow: stuck, longWait, throughMaxKm: +(maxThroughS / 1000).toFixed(1), simH, wallS: +((performance.now() - t0) / 1000).toFixed(0) });
    }
  } catch (e) { rec.err = String(e.stack || e).slice(0, 300); }
  out.push(rec); console.log(JSON.stringify(rec));
}
fs.writeFileSync(process.argv[2] || '/dev/stdout', JSON.stringify(out, null, 1));

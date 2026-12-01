// Dienstregeling-generator (puur): bouwt treinritten uit lijnpatronen; rijtijden via fysica-simulatie.
import { parseTime, Rng } from '../core/util.js';
import { TrainPhysics } from '../physics/trainPhysics.js';
import { aiControl } from './driverAI.js';

export function trainSpec(catalog, id) { const t = catalog.byId[id]; if (!t) throw new Error('onbekende trein ' + id); return t; }
export function makeCatalog(json) { const byId = {}; for (const t of json.trains) byId[t.id] = t; return { ...json, byId }; }

// Simuleer een rit langs haltes en geef per halte de aankomsttijd (s sinds vertrek) + profiel
export function simulateRun(ctx, spec, dir, stopsS, opts = {}) {
  const t = { dir, sFront: stopsS[0], len: spec.lengthM, spec, assign: {}, phys: new TrainPhysics(spec, 0.5), lzbActive: !!spec.lzb, stopTarget: null };
  const dwell = opts.dwell ?? 60; let time = 0; const arr = [0]; const prof = [[0, t.sFront]];
  const dt = 0.5, sim = { ...ctx, ilk: null };
  for (let k = 1; k < stopsS.length; k++) {
    t.stopTarget = stopsS[k]; let guard = 0;
    while (guard++ < 40000) {
      t.gradeNow = ctx.route.grade(t.sFront) * dir;
      const c = aiControl(sim, t); t.phys.ctl.power = c.power; t.phys.ctl.brake = c.brake;
      const dd = t.phys.step(dt, { grade: t.gradeNow, radius: ctx.route.radiusAt(t.sFront), adhesion: 1 });
      t.sFront += dir * dd; time += dt;
      if (guard % 20 === 0) prof.push([time, t.sFront]);
      if (Math.abs(t.phys.v) < 0.05 && dir * (t.stopTarget - t.sFront) < 3 && guard > 10) break;
    }
    arr.push(time); time += k < stopsS.length - 1 ? dwell : 0; prof.push([time, t.sFront]);
  }
  return { arr, prof };
}

const ceil30 = x => Math.ceil(x / 30) * 30;
export function generateTimetable(ctx, ttJson, catalog, opts = {}) {
  const { route, infra } = ctx; const rng = new Rng(opts.seed ?? 7);
  const runs = []; const cache = new Map();
  const stopPos = (stId, dir, loopPref) => { const st = infra.stationById[stId]; const trs = infra.tracksOf(st, dir); const tr = (loopPref && trs.find(x => !x.main)) || trs.find(x => x.main); return { st, tr, s: tr.stopS }; };
  for (const line of ttJson.lines) {
    // langzaamste materieel bepaalt de rijtijd
    const types = line.trains.map(id => trainSpec(catalog, id));
    const slow = types.slice().sort((a, b) => (a.phys.powerKW / a.phys.massT) - (b.phys.powerKW / b.phys.massT) || a.phys.vmax - b.phys.vmax)[0];
    for (const dl of line.dirs) {
      const dir = dl.dir; const stops = dl.stops.map(id => stopPos(id, dir, line.loop));
      let sList = stops.map(x => x.s);
      const startEdge = dl.start === 'edge', endEdge = dl.end === 'edge';
      const edgeStart = dir > 0 ? 300 : route.L - 300, edgeEnd = dir > 0 ? route.L - 260 : 260;
      if (startEdge) sList = [edgeStart, ...sList];
      const contEnd = endEdge || (dl.dest && dl.dest !== infra.stationById[dl.stops[dl.stops.length - 1]].name);
      const key = line.id + dir;
      if (!cache.has(key)) cache.set(key, simulateRun(ctx, slow, dir, sList, { dwell: line.dwell }));
      const prof = cache.get(key);
      let tDep = parseTime(dl.first); const last = parseTime(dl.last); let n = 0;
      while (tDep <= last + 1) {
        const type = types[(n + rng.int(0, 9)) % types.length];
        const num = dl.num + n * 2;
        const st = []; let off = startEdge ? -prof.arr[1] : 0;
        // basistijd: vertrek uit eerste halte = tDep
        const base = tDep + off;
        for (let k = 0; k < stops.length; k++) {
          const ai = startEdge ? k + 1 : k; const tArr = base + prof.arr[ai] * 1.04 + (ai > 0 ? 20 : 0);
          const arr = ai === 0 ? null : ceil30(tArr);
          const dwell = k === 0 ? 0 : (k === stops.length - 1 ? 0 : line.dwell);
          const dep = k === stops.length - 1 && !contEnd ? null : (k === 0 && !startEdge ? tDep : ceil30((arr ?? tArr) + dwell));
          st.push({ station: stops[k].st.id, name: stops[k].st.name, arr, dep, track: stops[k].tr.no, trackId: stops[k].tr.id, s: stops[k].s });
        }
        runs.push({
          id: (line.product === 'GC' ? 'GC ' : line.product + ' ') + num, num, product: line.product, line: line.label, lineId: line.id, typeId: type.id, dir,
          origin: dl.origin, dest: dl.dest, stops: st, startEdge, endEdge: contEnd, freight: !!line.freight, loopPref: !!line.loop,
          spawnTime: startEdge ? base - 5 : tDep - (line.freight ? 120 : 300), edgeStart, edgeEnd,
          profile: prof.prof.map(([tt, s]) => [base + tt * 1.04, s]), cancelled: false
        });
        tDep += line.every * 60; n++;
      }
    }
  }
  runs.sort((a, b) => a.spawnTime - b.spawnTime);
  return runs;
}
// positie volgens dienstregelingprofiel op tijd T
export function profilePos(run, T) { const p = run.profile; if (T <= p[0][0]) return { s: p[0][1], v: 0 }; for (let i = 1; i < p.length; i++) if (p[i][0] >= T) { const a = p[i - 1], b = p[i]; const f = (T - a[0]) / Math.max(1e-6, b[0] - a[0]); return { s: a[1] + (b[1] - a[1]) * f, v: Math.abs(b[1] - a[1]) / Math.max(1e-6, b[0] - a[0]) }; } return null; }

// Dienstregeling-generator (puur): bouwt treinritten uit lijnpatronen; rijtijden via fysica-simulatie.
import { _t } from '../core/i18n.js';
import { parseTime, Rng } from '../core/util.js';
import { TrainPhysics } from '../physics/trainPhysics.js';
import { aiControl } from './driverAI.js';

export function trainSpec(catalog, id) { const t = catalog.byId[id]; if (!t) throw new Error(_t('onbekende trein') + ' ' + id); return t; }
// Zware goederentreinen inkorten als de loc de steilste helling van de route niet kan nemen
// (in werkelijkheid: schuiflok of beperkte treinmassa, bv. Ronheide bij Aken). Geeft een afgeleide spec met minder wagens.
export function fitForRoute(catalog, spec, route) {
  if (spec.cat !== 'freight' || !route) return spec; const key = spec.id + '~' + (route.data?.id || 'r'); if (catalog.byId[key]) return catalog.byId[key];
  let G = 0; for (let s = 300; s < route.L - 300; s += 100) { let a = 0; for (let k = -2; k <= 2; k++) a += route.grade(s + k * 100); G = Math.max(G, Math.abs(a / 5)); }
  const p = spec.phys, g = 9.81, Fmax = 0.8 * Math.min(p.tractiveKN * 1000, 85000 * g * 0.3); // aandrijfmassa loc ≈ 85 t, μ ≈ 0,3
  const totT = p.massT + (p.payloadT || 0); const needT = Fmax / (g * (G + 0.004)) / 1000;
  if (needT >= totT) { catalog.byId[key] = spec; return spec; }
  const nW = spec.formation.length - 1, locoT = 85, wagonT = (totT - locoT) / Math.max(1, nW); const keep = Math.max(3, Math.min(nW, Math.floor((needT - locoT) / wagonT)));
  const f = (1 + keep * wagonT / locoT) / (1 + nW * wagonT / locoT); const L1 = spec.lengthM / spec.formation.length;
  const d = { ...spec, id: key, baseId: spec.id, formation: spec.formation.slice(0, 1 + keep), lengthM: Math.round((spec.lengthM - (nW - keep) * L1) * 10) / 10, phys: { ...p, massT: p.massT * f, payloadT: (p.payloadT || 0) * f }, note: _t('ingekort tot {n} wagens voor {g} % helling', { n: keep, g: (G * 100).toFixed(1) }) };
  catalog.byId[key] = d; return d;
}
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
// 9.7: dagtype voor patroondienstregelingen (gesimuleerd, geen echte weekenddienstregeling): zaterdag start later en minder
// goederenverkeer; zon- en feestdag halve frequentie op lijnen met ≤ 30 min, later begin, vroeger einde, veel minder goederen.
// Ritten uit echte GTFS-gegevens (dl.trips) blijven ongewijzigd: de meegeleverde gegevens bevatten één dienstdag.
export function dayPattern(line, dayType = 'weekday') {
  const fr = !!line.freight;
  if (dayType === 'saturday') return { everyMul: 1, firstShift: fr ? 0 : 1800, lastShift: 0, keep: fr ? 0.6 : 1 };
  if (dayType === 'sunday') return { everyMul: !fr && line.every <= 30 ? 2 : 1, firstShift: fr ? 0 : 3600, lastShift: fr ? 0 : 1800, keep: fr ? 0.3 : 1 };
  return { everyMul: 1, firstShift: 0, lastShift: 0, keep: 1 };
}
export function dayTypeOf(dayOfYear) { const dow = ((dayOfYear ?? 1) + 2) % 7; return dow === 5 ? 'saturday' : dow === 6 ? 'sunday' : 'weekday'; } // 1 jan = donderdag (2026)
export function generateTimetable(ctx, ttJson, catalog, opts = {}) {
  const { route, infra } = ctx; const rng = new Rng(opts.seed ?? 7);
  const runs = []; const cache = new Map();
  const stopPos = (stId, dir, loopPref) => { const st = infra.stationById[stId]; const trs = infra.tracksOf(st, dir); const tr = (loopPref && trs.find(x => !x.main)) || trs.find(x => x.main); return { st, tr, s: tr.stopS }; };
  for (const line of ttJson.lines) {
    // langzaamste materieel bepaalt de rijtijd
    const types = line.trains.map(id => fitForRoute(catalog, trainSpec(catalog, id), route));
    const slow = types.slice().sort((a, b) => (a.phys.powerKW / a.phys.massT) - (b.phys.powerKW / b.phys.massT) || a.phys.vmax - b.phys.vmax)[0];
    for (const dl of line.dirs) {
      const dir = dl.dir; const stops = dl.stops.map(id => stopPos(id, dir, line.loop));
      let sList = stops.map(x => x.s);
      // 9.7.1: aan een kopstation aan de routerand bestaat geen doorloop: de trein begint/eindigt aan het perron (de dienst
      // zelf kan verder gaan; dat toont run.dest, en de speler rijdt door via Continuous Journey)
      const firstSt = infra.stationById[dl.stops[0]], lastSt = infra.stationById[dl.stops[dl.stops.length - 1]];
      const termAt = (st, atStart) => !!st?.terminus && ((dir > 0) === atStart ? st.terminus === 'head' : st.terminus === 'tail');
      const startEdge = dl.start === 'edge' && !termAt(firstSt, true), endEdge = dl.end === 'edge' && !termAt(lastSt, false);
      const edgeStart = dir > 0 ? 300 : route.L - 300, edgeEnd = dir > 0 ? route.L - 260 : 260;
      if (startEdge) sList = [edgeStart, ...sList];
      const contEnd = !dl.noCont && (endEdge || (!termAt(lastSt, false) && dl.dest && dl.dest !== lastSt.name)); // noCont: eindigt aan een segmentgrens (samengestelde reis)
      const key = line.id + dir;
      if (!cache.has(key)) cache.set(key, simulateRun(ctx, slow, dir, sList, { dwell: line.dwell }));
      const prof = cache.get(key);
      // 9.0: echte dienstregeling (GTFS) – expliciete ritten met echte tijden per halte; de fysica-rit wordt per traject
      // in de tijd uitgerekt/ingekort zodat de AI-trein op de echte tijden aankomt en vertrekt.
      if (dl.trips) { for (const tr of dl.trips) runs.push(realRun(line, dl, tr, stops, prof, types, rng, startEdge, contEnd, edgeStart, edgeEnd)); continue; }
      const DT = dayPattern(line, opts.dayType); let tDep = parseTime(dl.first) + DT.firstShift; const last = parseTime(dl.last) - DT.lastShift; let n = 0;
      while (tDep <= last + 1) {
        if (DT.keep < 1 && ((n * 7 + String(line.id).length) % 10) >= DT.keep * 10) { tDep += line.every * 60 * DT.everyMul; n++; continue; } // 9.7: minder goederentreinen in het weekend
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
          id: (line.product === 'GC' ? 'GC ' : line.product + ' ') + num, num, product: line.product, line: line.label, lineId: line.id, typeId: type.id, baseTypeId: type.baseId || type.id, dir,
          origin: dl.origin, dest: dl.dest, stops: st, startEdge, endEdge: contEnd, freight: !!line.freight, loopPref: !!line.loop,
          spawnTime: startEdge ? base - 5 : tDep - (line.freight ? 120 : 300), edgeStart, edgeEnd,
          profile: prof.prof.map(([tt, s]) => [base + tt * 1.04, s]), cancelled: false
        });
        tDep += line.every * 60 * DT.everyMul; n++;
      }
    }
  }
  runs.sort((a, b) => a.spawnTime - b.spawnTime);
  return uniqueRunIds(dropDuplicateTrips(runs));
}
// rit uit een echte dienstregeling: tr = { num, origin, dest, t: [[arr|null, dep|null], ...] } (seconden na middernacht, per halte van dl.stops)
export function realRun(line, dl, tr, stops, prof, types, rng, startEdge, contEnd, edgeStart, edgeEnd) {
  const type = types[(tr.num + rng.int(0, 9)) % types.length], o = startEdge ? 1 : 0, P = prof.arr, dw = line.dwell ?? 60, nS = stops.length;
  const R = tr.t.map(([a, d], k) => [a ?? d, d ?? a]); // [aankomst, vertrek] echt
  // ankerpunten (fysicatijd -> echte tijd): per halte aankomst en vertrek
  const anc = []; for (let k = 0; k < nS; k++) { const pa = P[k + o], pd = k === nS - 1 ? pa : pa + (k === 0 ? 0 : dw); if (k > 0) anc.push([pa, R[k][0]]); anc.push([pd, R[k][1]]); }
  if (startEdge) anc.unshift([0, R[0][1] - P[1]]);
  const warp = (tt) => { if (tt <= anc[0][0]) return anc[0][1] + (tt - anc[0][0]); for (let i = 1; i < anc.length; i++) if (tt <= anc[i][0]) { const a = anc[i - 1], b = anc[i]; return a[1] + (b[1] - a[1]) * (tt - a[0]) / Math.max(1e-6, b[0] - a[0]); } const z = anc[anc.length - 1]; return z[1] + (tt - z[0]); };
  const st = stops.map((x, k) => ({ station: x.st.id, name: x.st.name, arr: k === 0 ? null : R[k][0], dep: k === nS - 1 && !contEnd ? null : R[k][1], track: x.tr.no, trackId: x.tr.id, s: x.s }));
  const base = R[0][1];
  return { id: line.product + ' ' + tr.num, num: tr.num, product: line.product, line: line.label, lineId: line.id, typeId: type.id, baseTypeId: type.baseId || type.id, dir: dl.dir,
    origin: tr.origin || dl.origin, dest: tr.dest || dl.dest, stops: st, startEdge, endEdge: contEnd, freight: !!line.freight, loopPref: !!line.loop, real: true,
    spawnTime: startEdge ? warp(0) - 5 : base - (line.freight ? 120 : 300), edgeStart, edgeEnd, profile: prof.prof.map(([tt, s]) => [warp(tt), s]), cancelled: false };
}
// positie volgens dienstregelingprofiel op tijd T
export function profilePos(run, T) { const p = run.profile; if (T <= p[0][0]) return { s: p[0][1], v: 0 }; for (let i = 1; i < p.length; i++) if (p[i][0] >= T) { const a = p[i - 1], b = p[i]; const f = (T - a[0]) / Math.max(1e-6, b[0] - a[0]); return { s: a[1] + (b[1] - a[1]) * f, v: Math.abs(b[1] - a[1]) / Math.max(1e-6, b[0] - a[0]) }; } return null; }

// 9.8: unieke trein-id's. In een samengestelde reis (continental.composeTimetable) kunnen twee segmentdienstregelingen
// hetzelfde treinnummer gebruiken (bv. ICE 15 Brussel–Köln en ICE 15 Köln–Frankfurt). Rijwegen, bezetting en de
// treindienstleider zoeken treinen op id; bij een dubbele id gaf releaseRoutes de rijweg van de verkeerde trein vrij en
// bleef een trein eindeloos voor een inrijsein staan (gemeten op Brussel → Frankfurt). Latere dubbels krijgen een achtervoegsel.
// zelfde treinnummer met exact dezelfde haltes en tijden = één trein met treindelen (bv. NJ 421 Amsterdam → Koblenz /
// Innsbruck: in de brondata twee ritten). Eén rit houden met beide bestemmingen; anders vertrekken twee treinen
// tegelijk van hetzelfde perron.
export function dropDuplicateTrips(runs) {
  const seen = new Map(), out = [];
  for (const r of runs) { const k = [r.id, r.lineId, r.dir, ...(r.stops || []).map(x => x.station + '@' + x.arr + '/' + x.dep)].join('|'); const f = seen.get(k);
    if (f) { if (r.dest && f.dest && !f.dest.split(' / ').includes(r.dest)) { f.dest = f.dest + ' / ' + r.dest; f.portions = (f.portions || 1) + 1; } continue; } seen.set(k, r); out.push(r); }
  if (out.length !== runs.length) { runs.length = 0; runs.push(...out); }
  return runs;
}
export function uniqueRunIds(runs) {
  const seen = new Map();
  for (const r of runs) { const n = seen.get(r.id) || 0; seen.set(r.id, n + 1); if (n) { r.idBase = r.id; r.id = r.id + '-' + (n + 1); } }
  return runs;
}
// eerstvolgend vrij treinnummer (eigen rit van de speler: 'GC 3101' mag geen bestaande goederentrein zijn)
export function freeRunId(runs, id) { const used = new Set(runs.map(r => r.id)); while (used.has(id)) id = /\d+$/.test(id) ? id.replace(/\d+$/, n => String(+n + 1)) : id + ' 2'; return id; }

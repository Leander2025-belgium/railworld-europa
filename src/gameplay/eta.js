// 9.7.1 Timetable 6.0 — dynamische verwachte aankomsttijden (ETA) voor de spelertrein.
// Vroeger: ETA = geplande tijd + huidige vertraging. Dat gaf onzin als de trein vlak voor het station stond of net hard
// inliep ("nog 2,7 km tot Frankfurt maar ETA een uur later"). Nu wordt de rijtijd vanaf de huidige plek berekend uit:
//   - huidige snelheid en positie, afstand tot elke halte;
//   - de werkelijk geldende snelheidsbeperking per 50 m (lijn/LZB, trein-vmax, wisselstraten, tijdelijke beperkingen);
//   - tractie (trekkracht + vermogen), rijweerstand (Davis), helling en massa incl. reizigers;
//   - remmen met een comfortabele bedrijfsremvertraging, adhesie (weer) verlaagt tractie en remmen;
//   - stops: halteertijd (minimaal + reizigersstroom) en nooit vroeger vertrekken dan gepland (vroeg = wachten).
// Onzekerheid wordt eerlijk aangegeven: staat de trein stil voor een rood sein of wacht hij op een aansluiting, dan is de
// ETA een ondergrens (`low: true`). Tijden worden op de halve minuut afgerond: geen schijnprecisie.
const G = 9.81;
export const ETA_RULES = { step: 50, brakeFrac: 0.55, minA: 0.02, margin: 1.08, approach: 0, minDwell: 30, maxCells: 8000 }; // marge/aanloop: gekalibreerd op de AI-machinisten (tests/cj971)

// rijtijd (s) vanaf s0 met snelheid v0 tot elk punt in `marks` (absolute s, in rijrichting oplopend), met stop (v=0) op elk mark
export function runTimes(o) {
  const R = ETA_RULES, dir = o.dir, p = o.spec.phys, adh = Math.max(0.3, Math.min(1, o.adhesion ?? 1)), m = o.mass || (p.massT + (p.payloadT || 0) * 0.5) * 1000;
  const sEnd = o.marks.length ? o.marks[o.marks.length - 1] : o.s0; const dist = Math.max(0, dir * (sEnd - o.s0));
  const step = Math.max(R.step, dist / R.maxCells), n = Math.max(1, Math.ceil(dist / step)), dx = dist / n;
  const vl = new Float64Array(n + 1), gr = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) { const s = o.s0 + dir * i * dx; vl[i] = Math.max(1, o.limit(s)) / 3.6; gr[i] = o.grade ? o.grade(s) * dir : 0; }
  const markIdx = o.marks.map(s => Math.min(n, Math.max(0, Math.round(dir * (s - o.s0) / dx)))); for (const k of markIdx) vl[k] = 0;
  // terugwaarts: op tijd remmen voor elke lagere beperking en elke halte
  const b = (p.serviceDecel || 0.8) * R.brakeFrac * adh; const v = new Float64Array(n + 1);
  v[n] = 0; for (let i = n - 1; i >= 0; i--) v[i] = Math.min(vl[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * b * dx));
  // voorwaarts: optrekken met de echte trekkracht-/vermogenskromme
  const Ft = (vv) => Math.min((p.tractiveKN || 200) * 1000 * (adh < 1 ? 0.6 + 0.4 * adh : 1), (p.powerKW || 3000) * 1000 / Math.max(vv, 0.5));
  const res = (vv) => { const D = p.davis || [2, 0.02, 0.0005], vk = vv * 3.6; return (D[0] + D[1] * vk + D[2] * vk * vk) * 1000; };
  const rho = p.rotFactor ?? 1.08; let cur = Math.max(0, Math.min(Math.abs(o.v0 || 0), v[0])); const tAt = new Float64Array(n + 1); let t = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(R.minA, (Ft(cur) - res(cur) - m * G * gr[i]) / (m * rho)); const nxt = Math.min(v[i + 1], Math.sqrt(cur * cur + 2 * a * dx));
    const vm = Math.max(0.6, (cur + nxt) / 2); t += dx / vm * R.margin; tAt[i + 1] = t; cur = nxt;
    if (vl[i + 1] === 0) cur = 0; // halte
  }
  return markIdx.map(k => tAt[k]);
}

// ETA per resterende halte van de spelertrein. game: { time, ctx, infra }, sim: spelertrein. limit/grade: functies (s).
export function estimateStops(game, sim, limit) {
  const run = sim.run, d = sim.dir, now = game.time; const R = ETA_RULES; const out = [];
  const idx = []; for (let i = sim.stopIdx; i < run.stops.length; i++) if (!sim.served?.has(i)) idx.push(i); if (!idx.length) return out;
  const posOf = (x) => { const st = game.infra?.stationById?.[x.station]; const tr = sim.assign?.[x.station]; return tr?.stopS ?? x.s ?? st?.s; };
  const dwelling = sim.state === 'dwell'; const first = idx[0]; let tDep = now, low = false;
  // staat de trein aan zijn huidige halte: vertrek niet vóór de geplande vertrektijd en de resterende halteertijd
  let fromK = 0;
  if (dwelling && run.stops[first] && Math.abs((posOf(run.stops[first]) ?? 1e9) - sim.sFront) < 400) {
    const x = run.stops[first]; const ready = Math.max(now + 5, sim.dwellUntil || 0); tDep = x.dep != null ? Math.max(ready, x.dep) : ready;
    out.push({ i: first, station: x.station, name: x.name, arr: null, dep: tDep, low: false, atStop: true }); fromK = 1;
  }
  const rest = idx.slice(fromK); if (!rest.length) return out;
  const marks = rest.map(i => posOf(run.stops[i])).filter(s => s != null && d * (s - sim.sFront) > -50);
  if (marks.length !== rest.length) return out; // posities onbekend: geen ETA i.p.v. een verzonnen ETA
  // stilstand buiten een halte (rood sein, wachten): ETA is een ondergrens
  if (!dwelling && Math.abs(sim.phys.v) < 0.3 && game.infra?.mainSignalsAhead) { const sg = game.infra.mainSignalsAhead(sim.sFront, d, sim.assign, 600)[0]; if (sg && /Hp0|stop|red|rood/i.test(sg.sg.aspect || '')) low = true; }
  const times = runTimes({ spec: sim.spec, mass: sim.phys.mass, s0: sim.sFront, v0: dwelling && fromK ? 0 : sim.phys.v, dir: d, marks, limit, grade: game.ctx?.route?.grade ? (s) => game.ctx.route.grade(s) : null, adhesion: game.ctx?.adhesion ?? 1 });
  // halteertijden: rijtijd tussen haltes + minimale halteertijd, nooit vroeger vertrekken dan gepland
  let t = tDep, prevRun = 0;
  rest.forEach((i, k) => { const x = run.stops[i]; const arr = t + (times[k] - prevRun) + R.approach; prevRun = times[k];
    const sched = x.dep != null && x.arr != null ? Math.max(R.minDwell, Math.min(x.dep - x.arr, 120)) : R.minDwell;
    const dep = x.dep == null ? null : Math.max(arr + sched, x.dep); out.push({ i, station: x.station, name: x.name, arr: round30(arr), dep: dep == null ? null : round30(dep), low, early: x.arr != null && arr < x.arr - 60 });
    t = dep ?? arr; });
  return out;
}
const round30 = (x) => Math.round(x / 30) * 30;

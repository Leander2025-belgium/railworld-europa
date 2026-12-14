#!/usr/bin/env node
// Statistiek van de baanvaksnelheden per route (voor de vergelijking vóór/na Speed Engine 5.0).
// Gebruik: node tools/speed/profile-stats.mjs [--json out.json] [id ...]
import fs from 'node:fs';
import { Route, LB } from '../../src/world/routeCore.js';
const args = process.argv.slice(2), jo = args.indexOf('--json'), OUT = jo >= 0 ? args[jo + 1] : null;
const IDS = args.filter((a, i) => !a.startsWith('--') && (jo < 0 || i !== jo + 1));
const files = fs.readdirSync('data/routes').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(id => !IDS.length || IDS.includes(id)).sort();
const res = {};
for (const id of files) {
  const data = JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8')); let R; try { R = new Route(data); } catch (e) { continue; }
  const L = R.limLine; let changes = 0, short = 0, below = 0, runLen = 0, runs = []; const nom = new Float32Array(L.length);
  const segs = (data.speedProfile || []).map(p => ({ s0: Math.min(R.stationById[p.from].s, R.stationById[p.to].s), s1: Math.max(R.stationById[p.from].s, R.stationById[p.to].s), kmh: p.kmh }));
  for (let b = 0; b < L.length; b++) { const s = b * LB; nom[b] = (segs.find(g => s >= g.s0 && s <= g.s1) || { kmh: 80 }).kmh; if (L[b] < nom[b] - 0.5) below++;
    if (b && L[b] !== L[b - 1]) { changes++; runs.push(runLen); runLen = 0; } runLen += LB; }
  runs.push(runLen); short = runs.filter(r => r < 1000).length;
  const km = R.L / 1000; let tmin = 0; for (let b = 0; b < L.length; b++) tmin += LB / (L[b] / 3.6); // ideale rijtijd bij de limiet (s)
  res[id] = { km: +km.toFixed(1), changes, perHundredKm: +(changes / km * 100).toFixed(1), zonesUnder1km: short, belowNominalPct: +(below / L.length * 100).toFixed(1), idealMin: +(tmin / 60).toFixed(1), meanKmh: +(km / (tmin / 3600)).toFixed(0), osmPct: data.speedZonesSource?.coveragePct ?? 0 };
}
if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
const v = Object.values(res), sum = k => v.reduce((a, x) => a + x[k], 0);
console.log(`${v.length} routes, ${sum('km').toFixed(0)} km; wisselingen ${sum('changes')} (${(sum('changes') / sum('km') * 100).toFixed(1)}/100 km); zones < 1 km: ${sum('zonesUnder1km')}; gem. onder nominaal ${(v.reduce((a, x) => a + x.belowNominalPct * x.km, 0) / sum('km')).toFixed(1)} %`);
for (const id of IDS.length ? IDS : []) console.log(id, res[id]);

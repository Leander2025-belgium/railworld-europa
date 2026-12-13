#!/usr/bin/env node
// 9.2: echte overloopwissels tussen de twee hoofdsporen, uit de spoorweggraaf (OSM-bijdragers via Overture, ODbL).
// Er wordt niets verzonnen. Een overloopwissel is een echte, korte graafrand (25–180 m) waarvan
//   • beide uiteinden knooppunten zijn waar een doorgaand spoor door loopt (≥ 2 andere randen per knooppunt),
//   • beide uiteinden binnen 5,8 m van de route-hartlijn liggen (de twee hoofdsporen) en
//   • de laterale verspringing 3,3–5,8 m is (één spoorafstand) over minstens 20 m.
// Buiten stationszones (daar is het spoorplan procedureel), tunnels en bruggen. Per route wordt `crossovers` in
// data/routes/<id>.json geschreven als geografische punten (lat/lon ×1e6), zodat samengestelde reizen ze opnieuw projecteren.
// Gebruik: node --import ./tests/three-loader.mjs tools/routegen/crossovers.mjs [--dry] [id ...]
import fs from 'node:fs';
import { Route } from '../../src/world/routeCore.js';

const args = process.argv.slice(2), DRY = args.includes('--dry'), IDS = args.filter(a => !a.startsWith('--'));
const NET = new Map(); const net = cc => { if (!NET.has(cc)) { const f = `data/world/network/${cc}.json`; NET.set(cc, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { edges: [] }); } return NET.get(cc); };
const decode = (g, q) => { const out = []; let x = g[0], y = g[1]; out.push([x * q, y * q]); for (let i = 2; i + 1 < g.length; i += 2) { x += g[i]; y += g[i + 1]; out.push([x * q, y * q]); } return out; };
const LEN_MIN = 25, LEN_MAX = 180, LAT_MAX = 5.8, DLAT_MIN = 3.3, DLAT_MAX = 5.8, DS_MIN = 20, ST_ZONE = 420;

const files = fs.readdirSync('data/routes').filter(f => f.endsWith('.json') && f !== 'index.json').map(f => f.slice(0, -5)).filter(id => !IDS.length || IDS.includes(id));
let tot = 0, nR = 0;
for (const id of files) {
  const path = `data/routes/${id}.json`, raw = fs.readFileSync(path, 'utf8'), data = JSON.parse(raw);
  if (!data.waypoints || (data.gauge && data.gauge < 1.4) || data.rack) continue;
  let R; try { R = new Route(data); } catch (e) { console.log(id, 'route fout', e.message); continue; }
  const ccs = [...new Set([data.country, ...(data.countries || []).map(c => c.cc || c)].filter(Boolean))];
  let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180; for (const w of data.waypoints) { const lat = w.lat ?? w[0], lon = w.lon ?? w[1]; if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue; la0 = Math.min(la0, lat); la1 = Math.max(la1, lat); lo0 = Math.min(lo0, lon); lo1 = Math.max(lo1, lon); }
  la0 -= 0.002; la1 += 0.002; lo0 -= 0.003; lo1 += 0.003;
  const bad = s => s < 200 || s > R.L - 200 || R.stations.some(st => Math.abs(st.s - s) < ST_ZONE) || R.tunnelAt?.(s) || R.bridgeAt?.(s, 25) || (R.levelCrossings || []).some(c => Math.abs(c.s - s) < 30);
  const E = [], byNode = new Map();
  for (const cc of ccs) { const N = net(cc), q = N.q || 1e-5;
    for (const e of N.edges) {
      if (e.c !== 'standard_gauge') continue; const g = e.g, lon = g[0] * q, lat = g[1] * q; if (lat < la0 - 0.05 || lat > la1 + 0.05 || lon < lo0 - 0.08 || lon > lo1 + 0.08) continue;
      const P = decode(g, q); if (!P.some(([lo, la]) => la > la0 && la < la1 && lo > lo0 && lo < lo1)) continue;
      const ent = { e, P, len: +e.len }; E.push(ent);
      for (const n of [e.a, e.b]) { if (!byNode.has(n)) byNode.set(n, []); byNode.get(n).push(ent); }
    } }
  const out = [];
  for (const x of E) {
    if (!(x.len >= LEN_MIN && x.len <= LEN_MAX)) continue;
    if ((byNode.get(x.e.a) || []).length < 3 || (byNode.get(x.e.b) || []).length < 3) continue; // eigen rand + ≥ 2 doorgaande
    const proj = ([lo, la]) => { const [px, pz] = R.project(la, lo); const r = R.nearest(px, pz, 3); return r && r.dist < 15 ? [r.s, r.lat] : null; };
    const A = proj(x.P[0]), B = proj(x.P[x.P.length - 1]); if (!A || !B) continue;
    const dLat = Math.abs(B[1] - A[1]), dS = Math.abs(B[0] - A[0]);
    if (Math.abs(A[1]) > LAT_MAX || Math.abs(B[1]) > LAT_MAX || dLat < DLAT_MIN || dLat > DLAT_MAX || dS < DS_MIN) continue;
    if (bad(A[0]) || bad(B[0])) continue;
    // de tussenpunten moeten monotoon in s lopen (geen lus)
    const mids = x.P.map(proj); if (mids.some(m => !m)) continue; const sg = Math.sign(B[0] - A[0]); if (mids.some((m, i) => i && sg * (m[0] - mids[i - 1][0]) < -0.5)) continue;
    if (out.some(o => Math.abs(o.sMid - (A[0] + B[0]) / 2) < 5 && Math.abs(o.dLat - (B[1] - A[1])) < 1)) continue; // dubbele rand
    out.push({ sMid: (A[0] + B[0]) / 2, dLat: B[1] - A[1], a: x.P[0], b: x.P[x.P.length - 1], A, B });
  }
  out.sort((p, q) => p.sMid - q.sMid); tot += out.length; if (out.length) nR++;
  console.log(id.padEnd(34), String(out.length).padStart(3), 'overloopwissels', out.map(o => (o.sMid / 1000).toFixed(1)).join(' '));
  const enc = out.map(o => ({ a: [Math.round(o.a[1] * 1e6), Math.round(o.a[0] * 1e6)], b: [Math.round(o.b[1] * 1e6), Math.round(o.b[0] * 1e6)] }));
  if (!DRY) { data.crossovers = enc; data.crossoversSource = 'OSM-bijdragers via Overture Maps (ODbL), tools/routegen/crossovers.mjs'; fs.writeFileSync(path, JSON.stringify(data) + (raw.endsWith('\n') ? '\n' : '')); }
}
console.log('totaal', tot, 'overloopwissels op', nR, 'routes');

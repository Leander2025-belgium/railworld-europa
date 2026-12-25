#!/usr/bin/env node
// Echte zij-, opstel- en emplacementsporen naast elke route, uit de spoorweggraaf (OSM-bijdragers via Overture, ODbL).
// Er wordt niets verzonnen: elk spoor is een echte graafrand die binnen 4–70 m naast de route ligt.
// Per route wordt `sidings` in data/routes/<id>.json geschreven: [{ sw: [wissel begin, wissel eind], g: [lat, lon, dlat, dlon, ...] ×1e6 }].
// Gebruik: node --import ./tests/three-loader.mjs tools/routegen/sidings.mjs [--dry] [id ...]
import fs from 'node:fs';
import { Route } from '../../src/world/routeCore.js';

const args = process.argv.slice(2), DRY = args.includes('--dry'), IDS = args.filter(a => !a.startsWith('--'));
const NET = new Map(); const net = cc => { if (!NET.has(cc)) { const f = `data/world/network/${cc}.json`; NET.set(cc, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { edges: [] }); } return NET.get(cc); };
const decode = (g, q) => { const out = []; let x = g[0], y = g[1]; out.push([x * q, y * q]); for (let i = 2; i + 1 < g.length; i += 2) { x += g[i]; y += g[i + 1]; out.push([x * q, y * q]); } return out; };
const MAIN_LAT = 2.25, LAT_MIN = 6.8, LAT_MAX = 45, STEP = 5, MIN_RUN = 60;

const files = fs.readdirSync('data/routes').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(id => !IDS.length || IDS.includes(id));
let tot = 0, totKm = 0;
for (const id of files) {
  const path = `data/routes/${id}.json`, raw = fs.readFileSync(path, 'utf8'), data = JSON.parse(raw);
  if (!data.waypoints || (data.gauge && data.gauge < 1.4) || data.rack) { continue; }
  let R; try { R = new Route(data); } catch (e) { console.log(id, 'route fout', e.message); continue; }
  const ccs = [...new Set([data.country, ...(data.countries || []).map(c => c.cc || c)].filter(Boolean))];
  // bbox van de route (lon/lat) + marge
  let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180; for (const w of data.waypoints) { const lat = w.lat ?? w[0], lon = w.lon ?? w[1]; if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue; la0 = Math.min(la0, lat); la1 = Math.max(la1, lat); lo0 = Math.min(lo0, lon); lo1 = Math.max(lo1, lon); }
  la0 -= 0.002; la1 += 0.002; lo0 -= 0.003; lo1 += 0.003;
  const stZones = R.stations.map(st => [st.s - 420, st.s + 420]); // stationssporen worden apart gebouwd
  const bad = s => s < 30 || s > R.L - 30 || stZones.some(([a, b]) => s > a && s < b) || R.tunnelAt?.(s) || R.bridgeAt?.(s, 25) || (R.levelCrossings || []).some(c => Math.abs(c.s - s) < 18) || (R.yards || []).some(y => Math.abs(y.s - s) < y.length / 2 + 80);
  const runs = [], seen = new Set();
  for (const cc of ccs) { const N = net(cc), q = N.q || 1e-5;
    for (const e of N.edges) {
      // 10.0: randen met een brug of tunnel niet meer volledig overslaan (dat waren vaak randen van 9–14 km, waardoor
      // echte derde/vierde sporen verdwenen). Bruggen: de brugzones van de route zelf vallen al weg via bad(); de
      // brugindices van deze sterk vereenvoudigde randen zijn te grof (1 segment ≈ 1 km). Tunnelsegmenten vallen wel weg.
      if (e.c !== 'standard_gauge') continue;
      const key = e.a + e.b; if (seen.has(key)) continue;
      const g = e.g; const lon = g[0] * q, lat = g[1] * q; if (lat < la0 - 0.05 || lat > la1 + 0.05 || lon < lo0 - 0.08 || lon > lo1 + 0.08) continue;
      const P = decode(g, q); if (!P.some(([lo, la]) => la > la0 && la < la1 && lo > lo0 && lo < lo1)) continue;
      seen.add(key);
      // verdichten tot STEP m en naar (s, lat) projecteren
      const BT = e.tun || [], onBT = i => BT.some(([a, b]) => i >= a && i <= b);
      const pts = [], ptSeg = []; for (let i = 0; i + 1 < P.length; i++) { const a = R.project(P[i][1], P[i][0]), b = R.project(P[i + 1][1], P[i + 1][0]); const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP)); for (let k = 0; k < n; k++) { const t = k / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); ptSeg.push(i); } }
      const L = P.length - 1; const z = R.project(P[L][1], P[L][0]); pts.push(z); ptSeg.push(L - 1);
      const sl = pts.map(([x, zz], j) => { if (BT.length && onBT(ptSeg[j])) return null; const r = R.nearest(x, zz, 3); return r && r.dist < LAT_MAX + 5 ? [r.s, r.lat] : null; });
      // aaneengesloten stukken met monotone s, aan één kant, buiten de hoofdsporen
      // aansluiting op het hoofdspoor: volg de echte rand tot ze binnen 3 m van de hartlijn komt (wissel), max. 90 m
      const tie = (i, step, sg, s0) => { const out = []; for (let j = i; j >= 0 && j < sl.length; j += step) { const q = sl[j]; if (!q || bad(q[0]) || Math.sign(q[1]) !== sg && Math.abs(q[1]) > 0.8 || Math.abs(q[0] - s0) > 90) return null;
          if (Math.abs(q[1]) <= 3.0) { out.push([q[0], sg * MAIN_LAT]); return out; } out.push([q[0], q[1]]); } return null; };
      let cur = null; const flush = (i) => { if (cur && cur.length >= 2) { const sg = Math.sign(cur[0][1]), dir = Math.sign(cur[cur.length - 1][0] - cur[0][0]);
          const t = tie(i, 1, sg, cur[cur.length - 1][0]); if (t && t.every((q, k) => (q[0] - (k ? t[k - 1][0] : cur[cur.length - 1][0])) * dir > 0.5)) { cur.push(...t); cur.sw1 = true; }
          runs.push(cur); } cur = null; };
      for (let i = 0; i < sl.length; i++) { const p = sl[i];
        const ok = p && Math.abs(p[1]) >= LAT_MIN && Math.abs(p[1]) <= LAT_MAX && !bad(p[0]);
        if (!ok) { flush(i); continue; }
        if (cur) { const l = cur[cur.length - 1], ds = p[0] - l[0]; const dir = cur.length > 1 ? Math.sign(cur[1][0] - cur[0][0]) : Math.sign(ds);
          if (Math.sign(p[1]) !== Math.sign(l[1]) || ds * dir <= 0.5 || Math.abs(ds) > STEP * 3 || Math.abs(p[1] - l[1]) > Math.abs(ds) * 0.35) flush(i); }
        if (!cur) { cur = []; const t = tie(i - 1, -1, Math.sign(p[1]), p[0]); if (t && i + 1 < sl.length && sl[i + 1]) { const dir = Math.sign(sl[i + 1][0] - p[0]); const tt = t.reverse(); if (tt.every((q, k) => ((k + 1 < tt.length ? tt[k + 1][0] : p[0]) - q[0]) * dir > 0.5)) { cur.push(...tt); cur.sw0 = true; } } }
        cur.push(p); }
      flush(sl.length);
    } }
  // oplopend in s, lengte-eis, afronden; overlappende dubbele randen (zelfde lat ±1 m) verwijderen
  const out = [];
  for (let r of runs) { let sw = [!!r.sw0, !!r.sw1]; if (r[0][0] > r[r.length - 1][0]) { r = r.reverse(); sw = sw.reverse(); } const len = r[r.length - 1][0] - r[0][0]; if (len < MIN_RUN) continue;
    const dup = out.some(o => o.side === Math.sign(r[r.length >> 1][1]) && o.pts[0][0] < r[r.length - 1][0] && o.pts[o.pts.length - 1][0] > r[0][0] && Math.abs(latAt(o.pts, (Math.max(o.pts[0][0], r[0][0]) + Math.min(o.pts[o.pts.length - 1][0], r[r.length - 1][0])) / 2) - latAt(r, (Math.max(o.pts[0][0], r[0][0]) + Math.min(o.pts[o.pts.length - 1][0], r[r.length - 1][0])) / 2)) < 2.5);
    if (dup) continue;
    // dunnen tot ±10 m (behoud vorm)
    const thin = [r[0]]; for (let i = 1; i < r.length - 1; i++) if (r[i][0] - thin[thin.length - 1][0] >= 10) thin.push(r[i]); thin.push(r[r.length - 1]);
    out.push({ side: Math.sign(r[r.length >> 1][1]), sw: sw.map(Number), pts: thin.map(([s, l]) => [Math.round(s * 10) / 10, Math.round(l * 10) / 10]) }); }
  out.sort((a, b) => a.pts[0][0] - b.pts[0][0]);
  const km = out.reduce((a, o) => a + o.pts[o.pts.length - 1][0] - o.pts[0][0], 0) / 1000; tot += out.length; totKm += km;
  console.log(id.padEnd(34), String(out.length).padStart(4), 'sporen', km.toFixed(1).padStart(6), 'km');
  if (process.env.HIST) for (const o of out) { const m = Math.abs(o.pts[o.pts.length >> 1][1]); const b = m < 10 ? "7-10" : m < 15 ? "10-15" : m < 25 ? "15-25" : m < 45 ? "25-45" : "45-70"; (globalThis.H ||= {})[b] = ((globalThis.H[b]) || 0) + (o.pts[o.pts.length - 1][0] - o.pts[0][0]) / 1000; }
  // geografisch opslaan (lat/lon ×1e6, delta-gecodeerd), zodat samengestelde reizen ze opnieuw op hun eigen tracé projecteren
  const enc = out.map(o => { const g = []; let pa = 0, po = 0; for (const [ss, l] of o.pts) { const p = R.pos(ss, l, 0, {}); const [la, lo] = R.unproject(p.x, p.z); const a = Math.round(la * 1e6), b = Math.round(lo * 1e6); g.push(a - pa, b - po); pa = a; po = b; } return { sw: o.sw, g }; });
  if (!DRY) { data.sidings = enc; data.sidingsSource = 'OSM-bijdragers via Overture Maps (ODbL), tools/routegen/sidings.mjs'; fs.writeFileSync(path, JSON.stringify(data) + (raw.endsWith('\n') ? '\n' : '')); }
}
if (globalThis.H) console.log(globalThis.H);
console.log('totaal', tot, 'sporen', totKm.toFixed(1), 'km');
function latAt(pts, s) { for (let i = 0; i + 1 < pts.length; i++) if (s >= pts[i][0] && s <= pts[i + 1][0]) { const t = (s - pts[i][0]) / ((pts[i + 1][0] - pts[i][0]) || 1); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; } return pts[0][1]; }

#!/usr/bin/env node
// 10.1 Connected Europe: spoor onder zee (Kanaaltunnel). build_network.py knipt de graaf per land op de landsgrenzen, waardoor
// het deel van een tunnel onder zee (buiten elk landpolygoon) wegvalt. Dit hulpmiddel neemt de echte Overture/OSM-segmenten
// van zulke tunnels (uitvoer van overture_rail.py, ODbL) en maakt randen die de bestaande knooppunten van beide landen verbinden.
// Er wordt geen spoor verzonnen: de geometrie is die van het segment; alleen de stukken tussen twee bestaande knooppunten die nog
// niet door een rand verbonden zijn, worden toegevoegd.
// Gebruik: node tools/import/sealinks101.mjs <raw.ndjson> <out.json> <naam-of-id-regex> <CC1,CC2> [--flag is_tunnel|is_bridge] [--min m] [--cc XM]
// Ook voor grensbruggen (bv. de Oderbrug Frankfurt (Oder) – Słubice): de landbestanden houden op aan de rivier/grens.
import fs from 'node:fs'; import { decodeLine, llDist } from '../../src/world/network.js';
const AR = process.argv.slice(2), opt = (k, d) => { const i = AR.indexOf(k); return i >= 0 ? AR[i + 1] : d; }; const [raw, out, nameRe, ccs] = AR.filter((a, i) => !a.startsWith('--') && !(i && AR[i - 1].startsWith('--')));
const FLAG = opt('--flag', 'is_tunnel'), MIN = +opt('--min', 500), OUTCC = opt('--cc', 'XM'); const RE = new RegExp(nameRe, 'i'); const CCS = ccs.split(',');
const nets = CCS.map(cc => JSON.parse(fs.readFileSync(`data/world/network/${cc}.json`, 'utf8')));
const pos = new Map(), deg = new Map(), pairs = new Set();
for (const f of nets) for (const e of f.edges) { const g = decodeLine(e.g, f.q); pos.set(e.a, { p: g[0], cc: f.cc }); pos.set(e.b, { p: g[g.length - 1], cc: f.cc }); for (const n of [e.a, e.b]) deg.set(n, (deg.get(n) || 0) + 1); pairs.add(e.a + '|' + e.b); pairs.add(e.b + '|' + e.a); }
const segs = fs.readFileSync(raw, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(s => (RE.test(s.n || '') || RE.test(s.id)) && (FLAG === 'any' || (s.f || []).includes(FLAG)));
const edges = []; const proj = (g, p) => { let best = null; for (let i = 0; i < g.length - 1; i++) { const a = g[i], b = g[i + 1], kx = 111320 * Math.cos(a[1] * Math.PI / 180), ky = 110540;
    const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, (((p[0] - a[0]) * kx) * dx + ((p[1] - a[1]) * ky) * dy) / L2));
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = llDist(p, q); if (!best || d < best.d) best = { d, i, t, q }; } return best; };
for (const s of segs) {
  const g = s.g; const hits = [];
  for (const [n, { p, cc }] of pos) { if (p[0] < Math.min(...g.map(x => x[0])) - 0.01 || p[0] > Math.max(...g.map(x => x[0])) + 0.01) continue; const h = proj(g, p); if (h.d < 6) hits.push({ n, cc, ...h, k: h.i + h.t }); }
  hits.sort((a, b) => a.k - b.k); const uniq = hits.filter((h, i) => !i || h.n !== hits[i - 1].n);
  for (let i = 0; i < uniq.length - 1; i++) { const A = uniq[i], B = uniq[i + 1]; if (pairs.has(A.n + '|' + B.n)) continue;
    const pts = [pos.get(A.n).p]; for (let j = A.i + 1; j <= B.i; j++) pts.push(g[j]); pts.push(pos.get(B.n).p); let len = 0; for (let j = 0; j < pts.length - 1; j++) len += llDist(pts[j], pts[j + 1]);
    if (len < MIN || A.cc === B.cc) continue; /* alleen echte gaten tussen twee landbestanden (onderzeese delen, grensbruggen) */
    const q = 1e-5; let x = 0, y = 0; const enc = []; for (const [lon, lat] of pts) { const X = Math.round(lon / q), Y = Math.round(lat / q); enc.push(X - x, Y - y); x = X; y = Y; }
    edges.push({ a: A.n, b: B.n, c: s.c || 'standard_gauge', len: Math.round(len), n: s.n, cc: A.cc, pax: 1, frt: 1, tun: (s.f || []).includes('is_tunnel') && FLAG !== 'any' ? [[0, pts.length - 1]] : [], bri: (s.f || []).includes('is_bridge') && FLAG !== 'any' ? [[0, pts.length - 1]] : [], g: enc, src: 'overture:' + s.id });
    console.log(`rand ${A.cc}:${A.n.slice(0, 8)} → ${B.cc}:${B.n.slice(0, 8)}  ${(len / 1000).toFixed(2)} km  (${s.n})`); }
}
fs.writeFileSync(out, JSON.stringify({ cc: OUTCC, q: 1e-5, note: 'Grensoverschrijdende delen van echte tunnels/bruggen die buiten de landbestanden vielen (Overture/OSM, ODbL), gemaakt met tools/import/sealinks101.mjs', edges }));
console.log(edges.length, 'randen →', out);

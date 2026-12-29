// 10.1 – aanvullende analyse van een vieruurstest (vervangt de criteria van eval.mjs NIET).
// Geometrieën, texturen en JS-heap hangen af van de plek op de route (een grote stad zoals Lyon laadt veel meer dan de LGV).
// eval.mjs vergelijkt het eerste en het laatste uur; bij weinig herstarts kan dat de plek meten in plaats van een lek.
// Dit script vergelijkt elke latere rit met de eerste rit op dezelfde routepositie (± tolKm) en geeft de mediaan van de
// verschillen. Een lek geeft bij elke volgende rit op dezelfde plek een hogere waarde.
// Gebruik: node tools/soak/posmatch.mjs <soak.jsonl> [tolKm=2]
import fs from 'node:fs';
const file = process.argv[2]; const tol = +(process.argv[3] || 2) * 1000;
const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } })
  .filter((x) => x && x.min && x.running && !x.bg && Number.isFinite(x.s));
const byStart = new Map(); for (const r of rows) { if (!byStart.has(r.starts)) byStart.set(r.starts, []); byStart.get(r.starts).push(r); }
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const first = byStart.get(Math.min(...byStart.keys())) || [];
const out = { file, tolKm: tol / 1000, rides: [] };
for (const [st, rs] of [...byStart.entries()].sort((a, b) => a[0] - b[0])) {
  const d = { heap: [], geo: [], tex: [] };
  if (st !== Math.min(...byStart.keys())) for (const r of rs) {
    let best = null; for (const f of first) { const dd = Math.abs(f.s - r.s); if (dd <= tol && (!best || dd < best.dd)) best = { f, dd }; }
    if (!best) continue; const f = best.f;
    d.heap.push((r.heapMB - f.heapMB) / f.heapMB * 100); d.geo.push((r.geo - f.geo) / f.geo * 100); d.tex.push((r.tex - f.tex) / f.tex * 100);
  }
  out.rides.push({ start: st, samples: rs.length, kmFrom: Math.round(Math.min(...rs.map((x) => x.s)) / 1000), kmTo: Math.round(Math.max(...rs.map((x) => x.s)) / 1000),
    matched: d.heap.length, heapMedianPct: d.heap.length ? +med(d.heap).toFixed(1) : null, geoMedianPct: d.geo.length ? +med(d.geo).toFixed(1) : null,
    texMedianPct: d.tex.length ? +med(d.tex).toFixed(1) : null, oldAliveMax: Math.max(...rs.map((x) => x.oldAlive || 0)) });
}
console.log(JSON.stringify(out, null, 1));

// 8.1 Station-navigatie: bereikbaarheid en routes over de échte loopgeometrie (dezelfde botsing/vloerlogica als de speler).
// Gebruikt door de navigatiehulp in het spel (pijl naar je perron) en door tools/stationcheck.mjs (bereikbaarheidsrapport).
import { Player } from '../passengers/player.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
// Breedte-eerst over een raster van `step` m; elke stap is een echte Player.tryMove (geen teleport, geen val > 0,65 m).
// goal(n) → true stopt vroeg; resultaat bevat de bezochte cellen met ouderverwijzing (voor het pad).
// 9.0: zoekbudget schaalt met de oppervlakte van het station (grote kopstations met 20-30 sporen zijn 3x breder dan vroeger)
export function navBudget(sv, step, base) { const e = sv.extent || { minZ: -40, maxZ: 40 }; const L = (sv.st?.platLen || 300) + 260, W = (e.maxZ - e.minZ) + 120; return Math.max(base, Math.round(L * W / (step * step) * 2.2)); }
export function reach(sv, start, { step = 0.5, max = null, goal = null } = {}) {
  max = max ?? navBudget(sv, step, 400000);
  const P = new Player(); P.enterStation(sv, start.x, start.y, start.z); const fy = P.floorAt(start.x, start.z, start.y + 0.3);
  if (fy == null) return { seen: new Map(), startOk: false, hit: null };
  const key = (x, y, z) => Math.round(x / step) + ',' + Math.round(z / step) + ',' + Math.round(y * 2);
  const seen = new Map(); const q = [{ x: start.x, y: fy, z: start.z, par: null }]; seen.set(key(start.x, fy, start.z), q[0]);
  let qi = 0, hit = null; const sub = Math.max(1, Math.ceil(step / 0.3)); // deelstappen: dunne wanden/leuningen (0,1 m) niet overslaan
  while (qi < q.length && seen.size < max) { const c = q[qi++]; if (goal && goal(c)) { hit = c; break; }
    for (const [dx, dz] of DIRS) { P.p.x = c.x; P.p.y = c.y; P.p.z = c.z; let ok = true; for (let k = 0; k < sub && ok; k++) { ok = P.tryMove(dx * step / sub, dz * step / sub, null); if (ok && k < sub - 1) { const f = P.floorAt(P.p.x, P.p.z, P.p.y); if (f != null) P.p.y = f; } } if (!ok) continue;
      const f = P.floorAt(P.p.x, P.p.z, P.p.y); if (f == null) continue; const n = { x: P.p.x, y: f, z: P.p.z, par: c }; const k = key(n.x, n.y, n.z); if (seen.has(k)) continue; seen.set(k, n); q.push(n); } }
  return { seen, startOk: true, hit };
}
export function canReach(R, pt, tol = 0.8) { for (const n of R.seen.values()) if (Math.abs(n.x - pt.x) < tol && Math.abs(n.z - pt.z) < tol && Math.abs(n.y - pt.y) < 0.6) return true; return false; }
// pad van start naar een perron (z-band van het perron, op perronhoogte); vereenvoudigd tot knikpunten
export function pathToPlatform(sv, from, pl, { step = 1.0, max = null } = {}) {
  max = max ?? navBudget(sv, step, 60000);
  const zc = (pl.lat0 + pl.lat1) / 2, hw = Math.max(0.6, Math.abs(pl.lat1 - pl.lat0) / 2 - 0.6), PH = 0.76;
  return pathTo(sv, from, n => Math.abs(n.z - zc) < hw && Math.abs(n.y - PH) < 0.08, { step, max }); // 8.1: echt op het perron (niet bovenaan de trap)
}
// algemeen pad naar het eerste punt dat aan goal(n) voldoet (bv. het stationsplein om te vertrekken of over te stappen)
export function pathTo(sv, from, goal, { step = 1.0, max = null } = {}) {
  max = max ?? navBudget(sv, step, 60000);
  const R = reach(sv, from, { step, max, goal });
  if (!R.hit) return null;
  const pts = []; for (let n = R.hit; n; n = n.par) pts.push({ x: n.x, y: n.y, z: n.z }); pts.reverse();
  return simplify(pts);
}
function simplify(pts) {
  if (pts.length < 3) return pts; const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) { const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
    const u = [b.x - a.x, b.y - a.y, b.z - a.z], v = [c.x - b.x, c.y - b.y, c.z - b.z]; const cx = u[1] * v[2] - u[2] * v[1], cy = u[2] * v[0] - u[0] * v[2], cz = u[0] * v[1] - u[1] * v[0];
    const cr = Math.hypot(cx, cy, cz) / (Math.hypot(...u) * Math.hypot(...v) || 1); if (cr > 0.05) out.push(b); } // 3D: ook knikken in hoogte (trapbegin/-einde) blijven
  out.push(pts[pts.length - 1]); return out;
}

// 9.3: voetgangersnavigatie in de stad – A* op een raster van 1,5 m over de echte stadsbodem (cityFloor: straten,
// stoepen, pleinen; geen gebouwen, geen zee). Lazy: een vak wordt pas getest als A* het bereikt. Daarna "string
// pulling" (zichtlijn-controle) voor natuurlijke, rechte stukken. Gebruikt door de RailPhone-routebegeleiding,
// voetgangers-NPC's en de e2e-tests (geen teleport: de speler loopt het pad zelf af).
import { cityFloor } from './cityWalk.js';

const G = 1.5, CLR = 0.45, MAXSTEP = 0.55;
let BLOCK = null; // optioneel: extra obstakels (stationsgebouwen in de stad)
export function okAt(L, x, z) { const y = cityFloor(L, x, z); if (y == null || (BLOCK && BLOCK(x, z, y))) return null; for (const [dx, dz] of [[CLR, 0], [-CLR, 0], [0, CLR], [0, -CLR]]) { const q = cityFloor(L, x + dx, z + dz); if (q == null || Math.abs(q - y) > MAXSTEP) return null; } return y; }
class Heap { constructor() { this.a = []; } push(n, f) { const a = this.a; a.push([f, n]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top[1]; }
  get size() { return this.a.length; } }
// pad van (x0,z0) naar (x1,z1); null als onbereikbaar binnen het budget. opts.margin: extra zoekgebied rond de rechte lijn (m)
export function cityPath(L, x0, z0, x1, z1, opts = {}) {
  BLOCK = opts.block || null; try { return search(L, x0, z0, x1, z1, opts); } finally { BLOCK = null; } }
function search(L, x0, z0, x1, z1, opts) {
  const margin = opts.margin ?? 150, maxN = opts.max ?? 120000, tol = opts.tol ?? 1.2;
  const bx0 = Math.min(x0, x1) - margin, bz0 = Math.min(z0, z1) - margin, W = Math.ceil((Math.abs(x1 - x0) + 2 * margin) / G) + 1, Hh = Math.ceil((Math.abs(z1 - z0) + 2 * margin) / G) + 1;
  const idx = (i, j) => j * W + i, cx = (i) => bx0 + (i + 0.5) * G, cz = (j) => bz0 + (j + 0.5) * G;
  const walk = new Int8Array(W * Hh), Y = new Float32Array(W * Hh), gS = new Float32Array(W * Hh).fill(Infinity), from = new Int32Array(W * Hh).fill(-1), closed = new Uint8Array(W * Hh);
  const ok = (k, i, j) => { if (walk[k] === 0) { const y = okAt(L, cx(i), cz(j)); walk[k] = y == null ? -1 : 1; if (y != null) Y[k] = y; } return walk[k] === 1; };
  const snap = (x, z) => { const i0 = Math.floor((x - bx0) / G), j0 = Math.floor((z - bz0) / G); for (let r = 0; r <= 4; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= W || j >= Hh) continue; if (ok(idx(i, j), i, j)) return [i, j]; } return null; };
  const s = snap(x0, z0), t = snap(x1, z1); if (!s || !t) return null; const ks = idx(s[0], s[1]), kt = idx(t[0], t[1]);
  const h = (i, j) => { const dx = Math.abs(i - t[0]), dz = Math.abs(j - t[1]); return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)) * G; };
  const open = new Heap(); gS[ks] = 0; open.push(ks, h(s[0], s[1])); let n = 0, found = false;
  const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  while (open.size && n < maxN) { const k = open.pop(); if (closed[k]) continue; closed[k] = 1; n++; if (k === kt) { found = true; break; } const i = k % W, j = (k - i) / W;
    for (const [di, dj, c] of N8) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= Hh) continue; const nk = idx(ni, nj); if (closed[nk] || !ok(nk, ni, nj)) continue; if (Math.abs(Y[nk] - Y[k]) > MAXSTEP) continue;
      if (di && dj && (!ok(idx(i + di, j), i + di, j) || !ok(idx(i, j + dj), i, j + dj))) continue; // geen hoeken afsnijden langs gevels
      const g2 = gS[k] + c * G; if (g2 < gS[nk]) { gS[nk] = g2; from[nk] = k; open.push(nk, g2 + h(ni, nj)); } } }
  if (!found) return null;
  const raw = []; for (let k = kt; k !== -1; k = from[k]) { const i = k % W, j = (k - i) / W; raw.push([cx(i), cz(j)]); } raw.reverse(); raw[0] = [x0, z0]; if (Math.hypot(raw[raw.length - 1][0] - x1, raw[raw.length - 1][1] - z1) < tol + G) raw.push([x1, z1]);
  // zichtlijnen: zo ver mogelijk rechtdoor
  const clear = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(d / 0.6); let py = null; for (let q = 1; q < m; q++) { const x = a[0] + (b[0] - a[0]) * q / m, z = a[1] + (b[1] - a[1]) * q / m, y = okAt(L, x, z); if (y == null || (py != null && Math.abs(y - py) > MAXSTEP)) return false; py = y; } return true; };
  const out = [raw[0]]; let a = 0; while (a < raw.length - 1) { let b = raw.length - 1; while (b > a + 1 && !clear(raw[a], raw[b])) b--; out.push(raw[b]); a = b; }
  return { pts: out, expanded: n, length: out.reduce((s, p, i) => i ? s + Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) : 0, 0) };
}

// Terreinhoogte en -kleur (puur; draait ook in een Web Worker).
// Spoordijk/insnijding met taluds 1:1,6, vlakke stations/emplacementen, rivierbeddingen, glooiend landschap.
import { clamp, lerp, smooth, fbm, vnoise, hash2 } from '../core/util.js';

const SEASON = {
  spring: { grass: [0.36, 0.56, 0.20], crops: [[0.86, 0.78, 0.16], [0.40, 0.62, 0.24], [0.45, 0.34, 0.22], [0.50, 0.66, 0.30]], forest: [0.22, 0.32, 0.14] },
  summer: { grass: [0.33, 0.50, 0.19], crops: [[0.80, 0.68, 0.36], [0.30, 0.48, 0.18], [0.74, 0.62, 0.30], [0.45, 0.58, 0.22]], forest: [0.20, 0.28, 0.13] },
  autumn: { grass: [0.40, 0.46, 0.22], crops: [[0.43, 0.33, 0.23], [0.66, 0.58, 0.40], [0.38, 0.30, 0.22], [0.52, 0.52, 0.30]], forest: [0.30, 0.24, 0.12] },
  winter: { grass: [0.40, 0.43, 0.31], crops: [[0.36, 0.30, 0.25], [0.44, 0.42, 0.33], [0.33, 0.28, 0.23], [0.40, 0.40, 0.30]], forest: [0.22, 0.22, 0.17] }
};
const lin = c => c.map(v => Math.pow(v, 2.2));

export class TerrainCore {
  constructor(route, stations) {
    this.r = route;
    this.st = stations; // [{s, half, len, layout, yard?:{side, lat0, lat1, len}}]
    this.rivers = route.rivers.map(rv => ({ ...rv, seg: rv.P.slice(0, -1).map((p, i) => { const q = rv.P[i + 1]; return { ax: p[0], az: p[1], bx: q[0], bz: q[1], minx: Math.min(p[0], q[0]) - rv.width, maxx: Math.max(p[0], q[0]) + rv.width, minz: Math.min(p[1], q[1]) - rv.width, maxz: Math.max(p[1], q[1]) + rv.width }; }) }));
    this.coarse = new Map();
  }
  near(x, z) {
    const r = this.r.nearest(x, z, 7); if (r) return r;
    const C = 600, k = Math.floor(x / C) + ',' + Math.floor(z / C);
    if (!this.coarse.has(k)) { const q = this.r.nearest((Math.floor(x / C) + 0.5) * C, (Math.floor(z / C) + 0.5) * C, 40) || { s: 0, lat: 9999, dist: 9999 }; this.coarse.set(k, { s: q.s, lat: q.lat, dist: 9999 }); }
    return this.coarse.get(k);
  }
  corridorHalf(s, side) {
    let h = 6.9;
    for (const st of this.st) {
      const d = Math.abs(s - st.s); if (d > st.len / 2 + 450) continue;
      const k = 1 - smooth(st.len / 2 + 120, st.len / 2 + 450, d);
      h = Math.max(h, lerp(6.9, st.half, k));
      if (st.yard && st.yard.side === side && d < st.yard.len / 2) h = Math.max(h, st.yard.lat1 * (1 - smooth(st.yard.len / 2 - 300, st.yard.len / 2, d)) + 6.9);
    }
    return h;
  }
  amp(s) { const km = s / 1000; let a = 7; if (km > 88 && km < 135) a = 16; if (km < 16 || km > 165) a = 2.5; for (const st of this.st) if (Math.abs(st.s - s) < 2500) a = Math.min(a, st.layout === 'hbf' ? 1 : 4); return a; }
  river(x, z) {
    let best = null;
    for (const rv of this.rivers) for (const g of rv.seg) {
      if (x < g.minx - 80 || x > g.maxx + 80 || z < g.minz - 80 || z > g.maxz + 80) continue;
      const dx = g.bx - g.ax, dz = g.bz - g.az, l2 = dx * dx + dz * dz; const t = clamp(((x - g.ax) * dx + (z - g.az) * dz) / l2, 0, 1);
      const d = Math.hypot(x - g.ax - dx * t, z - g.az - dz * t); if (!best || d < best.d) best = { d, rv };
    }
    return best;
  }
  natural(x, z, n) {
    const base = this.r.elev(n.s) - 0.7;
    const a = this.amp(n.s);
    const hills = (fbm(x * 0.00055 + 31, z * 0.00055 - 7, 4) - 0.5) * 2 * a * 1.6 + (fbm(x * 0.004, z * 0.004, 2) - 0.5) * 2.2;
    return base + hills * smooth(40, 650, Math.abs(n.lat));
  }
  height(x, z) {
    const n = this.near(x, z), lat = n.lat, al = Math.abs(lat);
    let h = this.natural(x, z, n);
    const rv = this.river(x, z);
    let water = false;
    if (rv && rv.d < rv.rv.width / 2 + 70) { const bed = rv.rv.level - 2.8; const k = smooth(rv.rv.width / 2 - 4, rv.rv.width / 2 + 70, rv.d); h = lerp(bed, Math.max(h, rv.rv.level + 0.8), k); water = rv.d < rv.rv.width / 2; }
    if (al < 900) {
      const half = this.corridorHalf(n.s, Math.sign(lat) || 1);
      const fy = this.r.elev(n.s) - 0.7;
      if (!(water || (rv && rv.d < rv.rv.width / 2 + 12))) {
        if (al < half) h = fy;
        else { const diff = h - fy, k = al - half, need = Math.abs(diff) * 1.6; if (k < need) h = fy + Math.sign(diff) * k / 1.6; }
      }
    }
    return h;
  }
  color(x, z, h, season, snow) {
    const P = SEASON[season] || SEASON.summer; const n = this.near(x, z), al = Math.abs(n.lat);
    let c = P.grass.slice();
    const v = fbm(x * 0.01, z * 0.01, 3); c = c.map((q, i) => q * (0.82 + v * 0.36));
    // akkers (gedraaid raster)
    const ang = vnoise(x * 0.00025, z * 0.00025) * 3.1, ca = Math.cos(ang), sa = Math.sin(ang);
    const u = x * ca - z * sa, w = x * sa + z * ca; const fx = Math.floor(u / 170), fz = Math.floor(w / 120);
    const fh = hash2(fx, fz); const isField = al > 25 && fh < 0.55 && fbm(x * 0.0009 + 5, z * 0.0009, 2) > 0.42;
    if (isField) { const crop = P.crops[Math.floor(hash2(fx + 7, fz - 3) * 4)]; const edge = Math.min((u / 170 - fx), 1 - (u / 170 - fx), (w / 120 - fz), 1 - (w / 120 - fz)); const rows = 0.93 + 0.07 * Math.sin(u * 2.2); c = crop.map(q => q * rows * (edge < 0.03 ? 0.85 : 1)); }
    const forest = this.forestDensity(x, z, al);
    if (forest > 0.5) c = c.map((q, i) => lerp(q, P.forest[i], smooth(0.5, 0.7, forest)));
    // spoorwegterrein: grind/aarde
    if (al < this.corridorHalf(n.s, Math.sign(n.lat) || 1) + 1.5) c = [0.36, 0.33, 0.29];
    // oevers
    const rv = this.river(x, z); if (rv && rv.d < rv.rv.width / 2 + 14) c = c.map((q, i) => lerp(q, [0.55, 0.5, 0.38][i], 0.6));
    // stedelijk
    for (const st of this.st) { if (st.layout === 'hbf' && Math.abs(st.s - n.s) < 2200 && al < 1500) c = c.map((q, i) => lerp(q, [0.42, 0.42, 0.40][i], 0.45)); }
    if (snow > 0) { const s = clamp(snow * (0.85 + v * 0.3), 0, 1); c = c.map(q => lerp(q, 0.92, s)); }
    return lin(c);
  }
  forestDensity(x, z, al) { if (al < 18) return 0; const f = fbm(x * 0.0016 + 11, z * 0.0016 - 4, 4); const heath = 1; return clamp((f - 0.45) * 3.2 * heath, 0, 1); }
  // laterale dekking van een nabije chunk (binnenbocht beperkt)
  coverage(s0, s1, side, W) {
    let rmin = 1e9; for (let s = s0; s <= s1; s += 25) { if (this.r.curveSign(s) === side) rmin = Math.min(rmin, this.r.radiusAt(s)); }
    return Math.min(W, rmin * 0.55);
  }
}
export const LAT_COLS = [0, 2.3, 4.6, 6.9, 9, 12, 16, 22, 30, 40, 55, 75, 100, 130, 170, 220, 280, 350, 440, 550, 680, 820, 1000, 1200, 1400];

export function chunkCols(covL, covR) {
  const cols = []; for (let i = LAT_COLS.length - 1; i > 0; i--) if (LAT_COLS[i] <= covL) cols.push(-LAT_COLS[i]); cols.push(0); for (let i = 1; i < LAT_COLS.length; i++) if (LAT_COLS[i] <= covR) cols.push(LAT_COLS[i]);
  if (cols[0] > -covL + 1) cols.unshift(-covL); if (cols[cols.length - 1] < covR - 1) cols.push(covR); return cols;
}

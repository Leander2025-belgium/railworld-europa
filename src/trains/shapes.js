// Doorsneden en neusvormen voor procedurele treinbakken.
import * as THREE from 'three';
import { lerp } from '../core/util.js';

export function sectionPts(W, H, r, tumble = 0.06) {
  const pts = [], hw = W / 2;
  const sideZ = (y) => y > 0.55 * H ? hw - tumble * (y - 0.55 * H) / (0.45 * H) : hw;
  const seg = (z0, y0, z1, y1, n0) => { const n = n0 || Math.max(1, Math.ceil(Math.hypot(z1 - z0, y1 - y0) / 0.2)); for (let i = 0; i < n; i++) { const t = i / n; pts.push([lerp(z0, z1, t), lerp(y0, y1, t)]); } };
  const hr = hw - tumble;
  const arc = (cz, cy, a0, a1) => { for (let i = 0; i < 9; i++) { const a = lerp(a0, a1, i / 9); pts.push([cz + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  seg(-hw + 0.15, 0, hw - 0.15, 0); seg(hw - 0.15, 0, hw, 0.15);
  for (let y = 0.15; y < H - r; y += 0.2) pts.push([sideZ(y), y]);
  arc(hr - r, H - r, 0, Math.PI / 2); seg(hr - r, H, -hr + r, H); arc(-hr + r, H - r, Math.PI / 2, Math.PI);
  for (let y = H - r; y > 0.15; y -= 0.2) pts.push([-sideZ(y), y]);
  seg(-hw, 0.15, -hw + 0.15, 0, 1);
  return pts;
}
export function loftGeo(sec, K, fn, flip, colorFn, caps = {}) {
  const P = sec.length, pos = [], col = [], idx = [];
  for (let k = 0; k <= K; k++) { const t = k / K; for (let j = 0; j < P; j++) { const p = fn(t, sec[j][0], sec[j][1]); pos.push(p[0], p[1], p[2]); if (colorFn) { const c = colorFn(t, sec[j][0], sec[j][1]); col.push(c.r, c.g, c.b); } } }
  for (let k = 0; k < K; k++) for (let j = 0; j < P; j++) { const j1 = (j + 1) % P, a = k * P + j, b = (k + 1) * P + j, c = k * P + j1, d = (k + 1) * P + j1; if (!flip) idx.push(a, b, c, c, b, d); else idx.push(a, c, b, c, d, b); }
  const cap = (k, plus) => {
    const st = pos.length / 3; let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < P; j++) { const q = (k * P + j) * 3; pos.push(pos[q], pos[q + 1], pos[q + 2]); cx += pos[q]; cy += pos[q + 1]; cz += pos[q + 2]; if (colorFn) col.push(col[q], col[q + 1], col[q + 2]); }
    const ci = pos.length / 3; pos.push(cx / P, cy / P, cz / P); if (colorFn) { const c = colorFn(k / K, 0, 0.3); col.push(c.r, c.g, c.b); }
    for (let j = 0; j < P; j++) { const a = st + j, b = st + (j + 1) % P; if (plus) idx.push(ci, b, a); else idx.push(ci, a, b); }
  };
  if (caps.start) cap(0, flip); if (caps.end) cap(K, !flip);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const C = (h) => new THREE.Color(h);
export const DARK = C(0x0e141b), GREY = C(0x7d8086);
const P = Math.pow;
// shape(t, z, y, W, H) -> [z', y'] ; color(t, z, y, W, H, base, acc, front) -> Color ; light [t, zf, yf]
export const NOSES = {
  ice1: { len: 6.2, K: 20, light: [0.78, 0.3, 0.28], shape: (t, z, y, W, H) => { const tip = 0.25 * H; const sz = P(Math.max(0, 1 - P(t, 2.5)), 0.55); const sy = y > tip ? P(Math.max(0, 1 - P(t, 1.15)), 0.9) : P(Math.max(0, 1 - P(t, 3)), 0.5); return [z * sz, tip + (y - tip) * sy]; }, color: (t, z, y, W, H, b, a) => (t > 0.12 && t < 0.5 && y > 0.66 * H && Math.abs(z) < 0.46 * W) ? DARK : y < 0.09 * H ? GREY : (y > 0.13 * H && y < 0.2 * H && t < 0.55 ? a : b) },
  ice3: { len: 7.2, K: 22, light: [0.68, 0.29, 0.31], shape: (t, z, y, W, H) => { const tip = 0.3 * H; const sz = P(Math.max(0, 1 - P(t, 2.2)), 0.6); const sy = y > tip ? P(Math.max(0, 1 - P(t, 1.4)), 0.85) : P(Math.max(0, 1 - P(t, 3)), 0.5); return [z * sz, tip + (y - tip) * sy]; }, color: (t, z, y, W, H, b) => (t > 0.07 && t < 0.56 && y > 0.7 * H && Math.abs(z) < 0.47 * W) ? DARK : y < 0.1 * H ? GREY : b },
  // TGV-motorwagen: lange, lage wigneus met hoog liggende voorruit; koplampen laag in de neus (5.0)
  tgv: { len: 8.2, K: 26, light: [0.86, 0.36, 0.16], shape: (t, z, y, W, H) => { const tip = 0.16 * H; const sz = P(Math.max(0, 1 - P(t, 2.1)), 0.62); const sy = y > tip ? P(Math.max(0, 1 - P(t, 1.05)), 1.05) : P(Math.max(0, 1 - P(t, 3.2)), 0.45); return [z * sz, tip + (y - tip) * sy]; }, color: (t, z, y, W, H, b, a) => (t > 0.2 && t < 0.52 && y > 0.6 * H && Math.abs(z) < 0.44 * W) ? DARK : y < 0.07 * H ? GREY : (t > 0.62 && y < 0.34 * H) ? a : (y > 0.2 * H && y < 0.29 * H) ? a : b },
  // NMBS M7-stuurstandrijtuig (Bxd): steile, licht gebogen kop met grote voorruit en gele frontpartij
  m7: { len: 2.6, K: 10, cap: true, light: [1, 0.3, 0.1], shape: (t, z, y, W, H) => { const k = 0.48 * H; let yy = y; if (y > k) yy = k + (y - k) * (1 - 0.55 * P(t, 1.4)); const sz = 1 - 0.32 * P(t, 2.2) * (0.4 + 0.6 * Math.abs(y / H - 0.45)); return [z * sz, yy]; }, color: (t, z, y, W, H, b, a, f) => (t > 0.25 && y > 0.5 * H && y < 0.86 * H && Math.abs(z) < 0.45 * W) ? DARK : t > 0.55 ? (f || a) : b },
  iceT: { len: 5.0, K: 18, light: [0.62, 0.3, 0.34], shape: (t, z, y, W, H) => { const tip = 0.36 * H; const sz = P(Math.max(0, 1 - P(t, 2)), 0.5); const sy = y > tip ? P(Math.max(0, 1 - P(t, 1.6)), 0.7) : P(Math.max(0, 1 - P(t, 2.5)), 0.5); return [z * sz, tip + (y - tip) * sy]; }, color: (t, z, y, W, H, b) => (t > 0.06 && t < 0.52 && y > 0.6 * H && Math.abs(z) < 0.46 * W) ? DARK : y < 0.1 * H ? GREY : b },
  ice4: { len: 4.6, K: 18, light: [0.62, 0.3, 0.3], shape: (t, z, y, W, H) => { const tip = 0.33 * H; const sz = P(Math.max(0, 1 - P(t, 3)), 0.45); const sy = y > tip ? P(Math.max(0, 1 - P(t, 1.25)), 0.75) : P(Math.max(0, 1 - P(t, 4)), 0.5); return [z * sz, tip + (y - tip) * sy]; }, color: (t, z, y, W, H, b, a) => (t > 0.03 && t < 0.5 && y > 0.62 * H && Math.abs(z) < 0.47 * W) ? DARK : y < 0.1 * H ? GREY : ((y > 0.06 * H && y < 0.18 * H && t < 0.3) ? a : b) },
  traxx: { len: 1.5, K: 6, cap: true, light: [1, 0.32, 0.2], shape: (t, z, y, W, H) => { const k = 0.55 * H; return [z * (1 - 0.12 * t * t), y < k ? y : k + (y - k) * (1 - 0.5 * t)]; }, color: (t, z, y, W, H, b, a) => (y > 0.8 * H && Math.abs(z) < 0.45 * W && t > 0.05) ? DARK : y < 0.1 * H ? GREY : (y < 0.34 * H && t > 0.3 ? a : b) },
  br101: { len: 1.7, K: 7, cap: true, light: [1, 0.3, 0.2], shape: (t, z, y, W, H) => { const k = 0.5 * H; const sz = 1 - 0.2 * t * t - (y > 0.8 * H ? 0.1 * t : 0); return [z * sz, y < k ? y : k + (y - k) * (1 - 0.42 * t)]; }, color: (t, z, y, W, H, b, a) => (y > 0.74 * H && Math.abs(z) < 0.43 * W && t > 0.06) ? DARK : y < 0.1 * H ? GREY : b },
  vectron: { len: 1.3, K: 5, cap: true, light: [1, 0.33, 0.2], shape: (t, z, y, W, H) => { const k = 0.56 * H; return [z * (1 - 0.06 * t), y < k ? y : k + (y - k) * (1 - 0.55 * t)]; }, color: (t, z, y, W, H, b, a) => (y > 0.7 * H && Math.abs(z) < 0.46 * W && t > 0.05) ? DARK : y < 0.1 * H ? GREY : (t > 0.6 && y < 0.5 * H ? a : b) },
  taurus: { len: 2.3, K: 8, cap: true, light: [1, 0.3, 0.22], shape: (t, z, y, W, H) => { const k = 0.45 * H; let yy = y < k ? y : k + (y - k) * (1 - 0.55 * P(t, 1.2)); if (y < 0.25 * H) yy = y + (0.25 * H - y) * 0.45 * t; return [z * (1 - 0.3 * t * t), yy]; }, color: (t, z, y, W, H, b, a) => (y > 0.68 * H && Math.abs(z) < 0.44 * W && t > 0.08) ? DARK : (y < 0.12 * H ? GREY : (y > 0.3 * H && y < 0.38 * H ? a : b)) },
  br103: { len: 3.4, K: 12, cap: true, light: [1, 0.3, 0.15], shape: (t, z, y, W, H) => { const k = 0.35 * H; let yy = y < k ? y : k + (y - k) * (1 - 0.62 * P(t, 0.8)); if (y < 0.2 * H) yy = y + (0.2 * H - y) * 0.5 * t; return [z * (1 - 0.35 * P(t, 1.5)), yy]; }, color: (t, z, y, W, H, b, a) => (t > 0.5 && t < 0.92 && y > 0.6 * H && Math.abs(z) < 0.44 * W) ? DARK : (y < 0.42 * H ? a : b) },
  icctrl: { len: 2.0, K: 7, cap: true, light: [1, 0.3, 0.2], shape: (t, z, y, W, H) => { const k = 0.55 * H; return [z * (1 - 0.15 * t * t), y < k ? y : k + (y - k) * (1 - 0.32 * t)]; }, color: (t, z, y, W, H, b, a) => (y > 0.68 * H && Math.abs(z) < 0.44 * W && t > 0.06) ? DARK : y < 0.1 * H ? GREY : (y > 0.12 * H && y < 0.2 * H ? a : b) },
  dosto: { len: 1.8, K: 6, cap: true, light: [1, 0.32, 0.13], shape: (t, z, y, W, H) => { const k = 0.6 * H; return [z * (1 - 0.14 * t * t), y < k ? y : k + (y - k) * (1 - 0.45 * t)]; }, color: (t, z, y, W, H, b) => (y > 0.82 * H && Math.abs(z) < 0.44 * W && t > 0.05) ? DARK : b },
  // 9.5: Velaro e320 – langer en lager dan ICE 3, vlakkere flanken, donker masker over voorruit en lampen
  e320: { len: 8.0, K: 24, light: [0.74, 0.24, 0.34], shape: (t, z, y, W, H) => { const tip = 0.24 * H; const sz = P(Math.max(0, 1 - P(t, 2.6)), 0.5); const sy = y > tip ? P(Math.max(0, 1 - P(t, 1.25)), 0.95) : P(Math.max(0, 1 - P(t, 3.2)), 0.45); return [z * sz, tip + (y - tip) * sy]; }, color: (t, z, y, W, H, b, a) => (t > 0.05 && t < 0.62 && y > 0.55 * H && Math.abs(z) < 0.5 * W) ? DARK : (t > 0.6 && y < 0.42 * H && y > 0.3 * H) ? a : y < 0.1 * H ? GREY : b },
  // 9.5: NS VIRM – loodrechte onderfront, grote naar achter hellende voorruit, licht versmald
  virm: { len: 2.3, K: 10, cap: true, light: [1, 0.26, 0.14], shape: (t, z, y, W, H) => { const k = 0.46 * H; return [z * (1 - 0.12 * t * t), y < k ? y : k + (y - k) * (1 - 0.42 * t)]; }, color: (t, z, y, W, H, b, a) => (y > 0.52 * H && y < 0.9 * H && Math.abs(z) < 0.47 * W && t > 0.08) ? DARK : (y < 0.14 * H ? a : b) },
  kiss: { len: 3.2, K: 10, cap: true, light: [1, 0.32, 0.12], shape: (t, z, y, W, H) => { const k = 0.5 * H; return [z * (1 - 0.25 * t * t), y < k ? y : k + (y - k) * (1 - 0.5 * t)]; }, color: (t, z, y, W, H, b, a) => (y > 0.6 * H && y < 0.93 * H && Math.abs(z) < 0.45 * W && t > 0.1) ? DARK : (y < 0.2 * H ? a : b) },
  smooth: { len: 2.4, K: 8, cap: true, light: [1, 0.32, 0.2], shape: (t, z, y, W, H) => { const k = 0.45 * H; let yy = y < k ? y : k + (y - k) * (1 - 0.48 * t); if (y < 0.2 * H) yy = y + (0.2 * H - y) * 0.4 * t; return [z * (1 - 0.25 * t * t), yy]; }, color: (t, z, y, W, H, b, a) => (y > 0.52 * H && Math.abs(z) < 0.45 * W && t > 0.06) ? DARK : (t > 0.04 && y < 0.24 * H ? a : b) },
  flirt: { len: 2.6, K: 9, cap: true, light: [1, 0.3, 0.24], shape: (t, z, y, W, H) => { const k = 0.42 * H; let yy = y < k ? y : k + (y - k) * (1 - 0.5 * t); return [z * (1 - 0.3 * P(t, 1.5) * (y > 0.2 * H ? 1 : 0.4)), yy]; }, color: (t, z, y, W, H, b, a) => (y > 0.5 * H && Math.abs(z) < 0.44 * W && t > 0.08) ? DARK : (y < 0.2 * H ? a : b) },
  talent2: { len: 3.0, K: 12, light: [0.86, 0.32, 0.3], shape: (t, z, y, W, H) => { const c = 0.55 * H; return [z * P(Math.max(0, 1 - P(t, 3)), 0.3), c + (y - c) * P(Math.max(0, 1 - P(t, 2.2)), 0.45)]; }, color: (t, z, y, W, H, b, a) => (y > 0.55 * H && t > 0.1 && t < 0.78 && Math.abs(z) < 0.46 * W) ? DARK : b },
  lint: { len: 1.6, K: 6, cap: true, light: [1, 0.32, 0.22], shape: (t, z, y, W, H) => { const k = 0.6 * H; return [z * (1 - 0.1 * t), y < k ? y : k + (y - k) * (1 - 0.35 * t)]; }, color: (t, z, y, W, H, b, a) => (y > 0.56 * H && Math.abs(z) < 0.45 * W && t > 0.05) ? DARK : (y < 0.3 * H ? a : b) },
  sb423: { len: 2.0, K: 8, cap: true, light: [1, 0.3, 0.3], shape: (t, z, y, W, H) => { const k = 0.5 * H; let yy = y; if (y > k) yy = k + (y - k) * (1 - 0.38 * t); else if (y < 0.25 * H) yy = y + (0.25 * H - y) * 0.4 * t; return [z * (1 - 0.22 * t * t), yy]; }, color: (t, z, y, W, H, b, a, f) => (y > 0.58 * H && Math.abs(z) < 0.46 * W && t > 0.05) ? DARK : (t > 0.04 ? f : b) },
  sb430: { len: 2.3, K: 9, cap: true, light: [1, 0.3, 0.3], shape: (t, z, y, W, H) => { const k = 0.45 * H; let yy = y; if (y > k) yy = k + (y - k) * (1 - 0.45 * t); else if (y < 0.22 * H) yy = y + (0.22 * H - y) * 0.45 * t; return [z * (1 - 0.3 * t * t), yy]; }, color: (t, z, y, W, H, b, a, f) => (y > 0.5 * H && Math.abs(z) < 0.46 * W && t > 0.07) ? DARK : (t > 0.05 ? f : b) },
  sb474: { len: 1.4, K: 5, cap: true, light: [1, 0.3, 0.26], shape: (t, z, y, W, H) => { const k = 0.55 * H; return [z * (1 - 0.1 * t), y > k ? k + (y - k) * (1 - 0.25 * t) : y]; }, color: (t, z, y, W, H, b, a, f) => (y > 0.55 * H && Math.abs(z) < 0.46 * W && t > 0.05) ? DARK : (t > 0.04 ? f : b) },
  sb490: { len: 2.5, K: 9, cap: true, light: [1, 0.32, 0.26], shape: (t, z, y, W, H) => { const k = 0.42 * H; let yy = y < k ? y : k + (y - k) * (1 - 0.5 * t); if (y < 0.2 * H) yy = y + (0.2 * H - y) * 0.45 * t; return [z * (1 - 0.28 * t * t), yy]; }, color: (t, z, y, W, H, b, a, f) => (y > 0.48 * H && Math.abs(z) < 0.46 * W && t > 0.06) ? DARK : (t > 0.03 ? f : b) },
};

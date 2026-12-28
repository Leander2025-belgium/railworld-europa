// Geometrie-hulpmiddelen: profielen langs het spoor vegen, samenvoegen per materiaal, balken, daken.
import { compactNormals, freeAfterUpload } from './gpuOnly.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _F = {};
// Veeg een 2D-profiel [[dx, dy], ...] langs de route. latFn(s) = laterale positie; yFn(s) = basis-hoogte (default spoorhoogte)
export function sweep(route, base, profile, latFn, s0, s1, step, vScale = 1, opts = {}) {
  const P = profile.length, n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / step));
  const pos = new Float32Array((n + 1) * P * 3), uv = new Float32Array((n + 1) * P * 2), idx = [];
  const cum = [0]; for (let i = 1; i < P; i++) cum.push(cum[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  const tot = cum[P - 1] || 1;
  for (let k = 0; k <= n; k++) {
    const s = s0 + (s1 - s0) * k / n; route.frame(s, _F); const lat0 = typeof latFn === 'function' ? latFn(s) : latFn; const y0 = opts.yFn ? opts.yFn(s) : _F.y;
    const sx = -_F.tz, sz = _F.tx;
    for (let j = 0; j < P; j++) { const lat = lat0 + profile[j][0]; const q = (k * P + j); pos[q * 3] = _F.x + sx * lat - base.x; pos[q * 3 + 1] = y0 + profile[j][1]; pos[q * 3 + 2] = _F.z + sz * lat - base.z; uv[q * 2] = opts.uAlong ? s / vScale : cum[j] / tot * (opts.uScale || 1); uv[q * 2 + 1] = opts.uAlong ? cum[j] / tot : s / vScale; }
  }
  const flip = s1 < s0;
  for (let k = 0; k < n; k++) for (let j = 0; j < P - 1; j++) { const a = k * P + j, b = a + P; if (!flip) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const PROFILE = {
  ballastDouble: [[-6.4, -0.75], [-4.9, -0.24], [4.9, -0.24], [6.4, -0.75]],
  ballastSingle: [[-2.4, -0.75], [-1.85, -0.18], [1.85, -0.18], [2.4, -0.75]],
  sleepers: [[-1.3, -0.16], [1.3, -0.16]],
  rail: [[-0.075, -0.17], [-0.035, -0.15], [-0.012, -0.13], [-0.012, -0.04], [-0.036, -0.03], [-0.036, 0], [0.036, 0], [0.036, -0.03], [0.012, -0.04], [0.012, -0.13], [0.035, -0.15], [0.075, -0.17]],
  railHead: [[-0.0355, 0.001], [0.0355, 0.001]],
  duct: [[-0.3, -0.62], [-0.3, -0.42], [0.3, -0.42], [0.3, -0.62]],
};
// collector: geometrieën per materiaal samenvoegen
export const NAN_DROPPED = { n: 0 };
// 10.0: box met per vlak een materiaal (volgorde BoxGeometry: +x, -x, +y, -y, +z, -z), maar de indexbuffer per materiaal
// gegroepeerd: één draw call per uniek materiaal i.p.v. zes (borden: 2 i.p.v. 6). Zelfde beeld, zelfde UV's.
export function boxByMat(sx, sy, sz, faceMats) {
  const g = new THREE.BoxGeometry(sx, sy, sz), uniq = [...new Set(faceMats)], idx = g.index.array, out = []; g.clearGroups();
  uniq.forEach((m, mi) => { const s0 = out.length; faceMats.forEach((fm, f) => { if (fm === m) for (let k = 0; k < 6; k++) out.push(idx[f * 6 + k]); }); g.addGroup(s0, out.length - s0, mi); });
  g.setIndex(out); if (uniq.length === 1) g.clearGroups(); return new THREE.Mesh(g, uniq.length === 1 ? uniq[0] : uniq);
}
export class Batch {
  constructor() { this.m = new Map(); }
  add(mat, geo) { if (!geo) return; if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(geo); }
  box(mat, cx, cy, cz, sx, sy, sz, yaw = 0, rx = 0, rz = 0) { const g = new THREE.BoxGeometry(sx, sy, sz); if (rx || rz) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz))); if (yaw) g.rotateY(yaw); g.translate(cx, cy, cz); this.add(mat, g); return g; }
  beam(mat, a, b, t, t2) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); const d = B.clone().sub(A), len = d.length(); const g = new THREE.BoxGeometry(len, t, t2 ?? t); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); this.add(mat, g); }
  // 10.1: doos met een materiaal per zijde (volgorde +x,-x,+y,-y,+z,-z) in de batch: elke zijde komt bij de batch van haar materiaal
  // (zelfde beeld als boxByMat, maar geen eigen mesh/draw calls per doos)
  boxSides(mats, cx, cy, cz, sx, sy, sz, yaw = 0) { const g = new THREE.BoxGeometry(sx, sy, sz); if (yaw) g.rotateY(yaw); g.translate(cx, cy, cz); const idx = g.index.array;
    for (const gr of g.groups) { const sub = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) sub.setAttribute(k, g.attributes[k]); sub.setIndex(Array.from(idx.subarray(gr.start, gr.start + gr.count))); this.add(mats[gr.materialIndex], sub); } }
  cyl(mat, cx, cy, cz, r0, r1, h, seg = 10, axis = 'y') { const g = new THREE.CylinderGeometry(r0, r1, h, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(cx, cy, cz); this.add(mat, g); }
  build(parent, opts = {}) {
    const meshes = [];
    for (const [mat, list] of this.m) {
      const keep = ['position', 'normal', 'uv'].concat(mat.vertexColors ? ['color'] : []);
      const clean = list.map(g => { const ng = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(ng.attributes)) if (!keep.includes(k)) ng.deleteAttribute(k); if (mat.vertexColors && !ng.attributes.color) { const c = new Float32Array(ng.attributes.position.count * 3).fill(1); ng.setAttribute('color', new THREE.BufferAttribute(c, 3)); } if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2)); if (!ng.attributes.normal) ng.computeVertexNormals(); return ng; });
      const ok = clean.filter(g => { const a = g.attributes.position.array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { NAN_DROPPED.n++; return false; } return true; }); // ongeldige maten (bijv. ontbrekende treinparameter) niet tekenen
      const merged = ok.length ? mergeGeometries(ok, false) : null; clean.forEach(g => g.dispose()); list.forEach(g => g.dispose());
      if (!merged) continue; merged.computeBoundingSphere();
      if (opts.compact) compactNormals(merged); if (opts.free) freeAfterUpload(merged); /* 10.1: free = geen latere CPU-toegang (geen raycast) */ // 10.1: statische batches (station, landschap, spoor): Int8-normalen
      const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = opts.cast ?? true; mesh.receiveShadow = opts.receive ?? true; parent.add(mesh); meshes.push(mesh);
    }
    this.m.clear(); return meshes;
  }
}
// zadeldak (nok langs x), breedte 1 (z), hoogte 1, lengte 1
export function gableGeo(overhang = 0) {
  const g = new THREE.BufferGeometry();
  const v = [-.5, 0, -.5, .5, 0, -.5, .5, 1, 0, -.5, 0, -.5, .5, 1, 0, -.5, 1, 0, .5, 0, .5, -.5, 0, .5, -.5, 1, 0, .5, 0, .5, -.5, 1, 0, .5, 1, 0, -.5, 0, -.5, -.5, 1, 0, -.5, 0, .5, .5, 0, -.5, .5, 0, .5, .5, 1, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const uv = []; for (let i = 0; i < v.length; i += 3) uv.push(v[i] + .5, Math.hypot(v[i + 1], v[i + 2]) * 1.5); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
// schilddak (hip roof)
export function hipGeo() {
  const g = new THREE.BufferGeometry(); const r = 0.28;
  const A = [-.5, 0, -.5], B = [.5, 0, -.5], C = [.5, 0, .5], D = [-.5, 0, .5], E = [-.5 + r, 1, 0], F = [.5 - r, 1, 0];
  const tri = [A, B, F, A, F, E, C, D, E, C, E, F, B, C, F, D, A, E]; const v = tri.flat();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const uv = []; for (let i = 0; i < v.length; i += 3) uv.push(v[i] + .5, v[i + 1] * 1.5); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
export { mergeGeometries };

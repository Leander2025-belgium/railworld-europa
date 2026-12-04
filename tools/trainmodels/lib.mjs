// Modelleerbibliotheek voor treinmodellen (6.0). Alles is eigen geometrie, in meter:
// x = langs het rijtuig (+x = voorkant), y = omhoog (0 = bovenkant spoorstaaf), z = opzij.
// - Loft: carrosserie als reeks dwarsdoorsneden (zijwand met tumblehome, dakboog, afgeronde hoeken) die
//   naar de neus overvloeit in een ronder, kleiner profiel; normalen analytisch glad.
// - Conforme vlakken: ruiten, rubberranden, deuren, lampen liggen exact op het carrosserieoppervlak
//   (afgeronde rechthoek in (x, y) of in (x, hoek) voor sterk gekromde neuzen).
// - Eigen GLB-schrijver (glTF 2.0, binaire buffer, PBR-materialen, KHR_materials_clearcoat).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)); export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---------- dwarsdoorsnede ----------
// bodyProfile: gesloten contour (tegen de klok in, start onderaan midden), n punten, gelijk verdeeld naar booglengte.
// p = { w (halve breedte), yb, yt, r (hoekstraal onder), rr (dakboog-hoogte), tumble (inkeer bovenaan zijwand), ys (schouderhoogte) }
export function bodyProfile(p, n) {
  const { w, yb, yt, r = 0.25, tumble = 0.06, ys = yb + (yt - yb) * 0.72, round = 0 } = p;
  // halve contour (z >= 0) als polylijn, fijn bemonsterd
  const pts = []; const push = (z, y) => pts.push([z, y]);
  const rb = Math.min(r, (yt - yb) * 0.3, w * 0.5);
  push(0, yb); push(w - rb, yb);
  for (let i = 1; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI / 2; push(w - rb + rb * Math.cos(a), yb + rb + rb * Math.sin(a)); }
  // zijwand: verticaal tot ~45 % en dan licht naar binnen (tumblehome) tot de schouder
  const yk = yb + (ys - yb) * 0.45; push(w, yk);
  for (let i = 1; i <= 10; i++) { const t = i / 10, y = lerp(yk, ys, t); push(w - tumble * t * t, y); }
  // dak: superellips van schouder (w - tumble, ys) naar (0, yt)
  const wz = w - tumble, hy = yt - ys, e = lerp(2.0, 3.4, 1 - round);
  for (let i = 1; i <= 40; i++) { const a = (i / 40) * Math.PI / 2; const c = Math.cos(a), s = Math.sin(a); push(wz * Math.pow(c, 2 / e), ys + hy * Math.pow(s, 2 / e)); }
  return resampleClosed(pts, n);
}
// rond neusprofiel (superellips) met dezelfde opbouw
export function roundProfile(p, n) {
  const { w, yb, yt, e = 2.6, eb = 3.2 } = p; const yc = yb + (yt - yb) * 0.42; const pts = [];
  for (let i = 0; i <= 60; i++) { const a = -Math.PI / 2 + (i / 60) * Math.PI; const c = Math.cos(a), s = Math.sin(a); const ee = s < 0 ? eb : e; const hy = s < 0 ? yc - yb : yt - yc; pts.push([w * Math.pow(Math.abs(c), 2 / ee), yc + Math.sign(s) * hy * Math.pow(Math.abs(s), 2 / ee)]); }
  pts[0] = [0, yb]; pts[pts.length - 1] = [0, yt]; return resampleClosed(pts, n);
}
// halve contour [z>=0] van onder-midden naar boven-midden -> volledige gesloten contour met n punten (n even)
function resampleClosed(half, n) {
  const L = [0]; for (let i = 1; i < half.length; i++) L.push(L[i - 1] + Math.hypot(half[i][0] - half[i - 1][0], half[i][1] - half[i - 1][1]));
  const tot = L[L.length - 1], m = n / 2, out = []; let j = 0;
  for (let i = 0; i <= m; i++) { const s = tot * i / m; while (j < L.length - 2 && L[j + 1] < s) j++; const t = (s - L[j]) / Math.max(1e-9, L[j + 1] - L[j]); out.push([lerp(half[j][0], half[j + 1][0], t), lerp(half[j][1], half[j + 1][1], t)]); }
  const full = out.slice(); for (let i = m - 1; i >= 1; i--) full.push([-out[i][0], out[i][1]]); return full; // n punten
}
export function blendProfile(a, b, k) { return a.map((p, i) => [lerp(p[0], b[i][0], k), lerp(p[1], b[i][1], k)]); }

// ---------- loft ----------
// stations: [{ x, prof: [[z,y]...] }] oplopend in x. Geeft BufferGeometry met positie, normaal, kleur (color(x,y,z)->[r,g,b]).
export function loft(stations, color, opts = {}) {
  const n = stations[0].prof.length, S = stations.length; const pos = [], col = [], idx = [];
  for (const st of stations) st.prof.forEach(([z, y], j) => { pos.push(st.x, y, z); col.push(...color(st.x, y, z, j / n)); });
  for (let i = 0; i < S - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = (i + 1) * n + j, d = (i + 1) * n + (j + 1) % n; idx.push(a, c, b, b, c, d); }
  const capAt = (k, flip) => { const base = pos.length / 3; const st = stations[k]; let cy = 0; for (const p of st.prof) cy += p[1]; cy /= n; pos.push(st.x, cy, 0); col.push(...color(st.x, cy, 0)); for (let j = 0; j < n; j++) { const a = k * n + j, b = k * n + (j + 1) % n; flip ? idx.push(base, a, b) : idx.push(base, b, a); } };
  if (opts.capStart) capAt(0, true); if (opts.capEnd) capAt(S - 1, false); // start kijkt naar -x, einde naar +x
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---------- oppervlakte-query op een loft ----------
// Surface: snelle opzoeking van het buitenoppervlak in (x, y) aan één zijde, en in (x, hoek) rond de neus.
export class Surface {
  constructor(stations) { this.st = stations; }
  _at(x) { const S = this.st; let i = 0; while (i < S.length - 2 && S[i + 1].x < x) i++; const t = clamp((x - S[i].x) / Math.max(1e-9, S[i + 1].x - S[i].x), 0, 1); return blendProfile(S[i].prof, S[i + 1].prof, t); }
  // punt op de zijde (side = +1/-1) op hoogte y; null als y buiten de contour valt
  side(x, y, side = 1) {
    const P = this._at(x), n = P.length; let best = null;
    for (let j = 0; j < n; j++) { const a = P[j], b = P[(j + 1) % n]; if (Math.sign(a[0] + b[0]) !== side || Math.abs(a[0] + b[0]) < 1e-6) continue; if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
      const t = (y - a[1]) / (b[1] - a[1]); const z = lerp(a[0], b[0], t); if (!best || Math.abs(z) > Math.abs(best.z)) { const nz = (b[1] - a[1]), ny = -(b[0] - a[0]); const l = Math.hypot(nz, ny) || 1; best = { z, nz: nz / l * side * Math.sign(nz * side || 1), ny: ny / l }; } }
    if (!best) return null; // normaal naar buiten richten
    const nn = new THREE.Vector3(0, best.ny, best.nz); if (nn.z * side < 0) nn.multiplyScalar(-1); return { p: new THREE.Vector3(x, y, best.z), n: nn.normalize() };
  }
  // punt op contour-parameter u (0..1 rond, 0 = onder-midden) -> buitenpunt en normaal (incl. x-helling)
  at(x, u) { const P = this._at(x), n = P.length; const f = ((u % 1) + 1) % 1 * n, j = Math.floor(f) % n, t = f - Math.floor(f); const a = P[j], b = P[(j + 1) % n]; const z = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t);
    const dx = 0.02; const Q = this._at(x + dx), Q0 = this._at(x - dx); const za = lerp(Q[j][0], Q[(j + 1) % n][0], t) - lerp(Q0[j][0], Q0[(j + 1) % n][0], t), ya = lerp(Q[j][1], Q[(j + 1) % n][1], t) - lerp(Q0[j][1], Q0[(j + 1) % n][1], t);
    const tx = new THREE.Vector3(2 * dx, ya, za).normalize(); const tu = new THREE.Vector3(0, b[1] - a[1], b[0] - a[0]).normalize(); const nn = new THREE.Vector3().crossVectors(tu, tx).normalize();
    const p = new THREE.Vector3(x, y, z); const c = this._center(P); if (nn.dot(new THREE.Vector3(0, y - c, z)) < 0 && Math.hypot(z, y - c) > 0.05) nn.multiplyScalar(-1); return { p, n: nn };
  }
  _center(P) { let a = 1e9, b = -1e9; for (const p of P) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } return (a + b) / 2; }
}

// ---------- conforme vlakken ----------
// afgeronde rechthoek in parameterruimte (u = x, v = y of hoek), rand met K punten, ringen naar het midden
export function rrect(u0, u1, v0, v1, r, K = 64) { const out = [], rx = Math.min(r, (u1 - u0) / 2), ry = Math.min(r, (v1 - v0) / 2); const C = [[u1 - rx, v1 - ry, 0], [u0 + rx, v1 - ry, 1], [u0 + rx, v0 + ry, 2], [u1 - rx, v0 + ry, 3]];
  const q = K / 4; for (const [cu, cv, k] of C) for (let i = 0; i < q; i++) { const a = (k + i / q) * Math.PI / 2; out.push([cu + rx * Math.cos(a), cv + ry * Math.sin(a)]); } return out; }
// patch: boundary (param-polygoon, convex), map(u,v) -> {p,n}; off = afstand naar buiten; rings = aantal ringen
export function patch(boundary, map, off, rings = 4, color = null) {
  let cu = 0, cv = 0; for (const [u, v] of boundary) { cu += u; cv += v; } cu /= boundary.length; cv /= boundary.length; const K = boundary.length;
  const pos = [], nor = [], idx = []; const put = (u, v) => { const s = map(u, v); if (!s) { pos.push(NaN, NaN, NaN); nor.push(0, 1, 0); return; } pos.push(s.p.x + s.n.x * off, s.p.y + s.n.y * off, s.p.z + s.n.z * off); nor.push(s.n.x, s.n.y, s.n.z); };
  put(cu, cv); for (let r = 1; r <= rings; r++) { const t = r / rings; for (const [u, v] of boundary) put(lerp(cu, u, t), lerp(cv, v, t)); }
  for (let j = 0; j < K; j++) idx.push(0, 1 + j, 1 + (j + 1) % K);
  for (let r = 1; r < rings; r++) { const a0 = 1 + (r - 1) * K, b0 = 1 + r * K; for (let j = 0; j < K; j++) { const a = a0 + j, b = a0 + (j + 1) % K, c = b0 + j, d = b0 + (j + 1) % K; idx.push(a, c, b, b, c, d); } }
  return finish(pos, nor, idx, map.flip);
}
// band (rand) tussen binnencontour en contour die 'grow' groter is (in parameterruimte)
export function band(boundary, map, off, grow, offOuter = off) {
  let cu = 0, cv = 0; for (const [u, v] of boundary) { cu += u; cv += v; } cu /= boundary.length; cv /= boundary.length; const K = boundary.length; const pos = [], nor = [], idx = [];
  const ar = Array.isArray(grow) ? grow[0] / grow[1] : 1; const outer = boundary.map(([u, v], i) => { const a = boundary[(i - 1 + K) % K], b = boundary[(i + 1) % K]; let nu = (b[1] - a[1]) * ar, nv = -(b[0] - a[0]) / ar; const l = Math.hypot(nu, nv) || 1; nu /= l; nv /= l; if (nu * (u - cu) + nv * (v - cv) < 0) { nu = -nu; nv = -nv; } const gu = Array.isArray(grow) ? grow[0] : grow, gv = Array.isArray(grow) ? grow[1] : grow; return [u + nu * gu, v + nv * gv]; });
  for (const [ring, o] of [[boundary, off], [outer, offOuter]]) for (const [u, v] of ring) { const s = map(u, v); if (!s) { pos.push(NaN, NaN, NaN); nor.push(0, 1, 0); continue; } pos.push(s.p.x + s.n.x * o, s.p.y + s.n.y * o, s.p.z + s.n.z * o); nor.push(s.n.x, s.n.y, s.n.z); }
  for (let j = 0; j < K; j++) { const a = j, b = (j + 1) % K, c = K + j, d = K + (j + 1) % K; idx.push(a, c, b, b, c, d); }
  return finish(pos, nor, idx, map.flip);
}
function finish(pos, nor, idx, flip) {
  // driehoeken met NaN-hoeken (buiten het oppervlak) weglaten
  const keep = []; for (let i = 0; i < idx.length; i += 3) { const t = [idx[i], idx[i + 1], idx[i + 2]]; if (t.some(k => Number.isNaN(pos[k * 3]))) continue; flip ? keep.push(t[0], t[2], t[1]) : keep.push(...t); }
  for (let i = 0; i < pos.length; i++) if (Number.isNaN(pos[i])) pos[i] = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(keep);
  // windingsorde afstemmen op de normaal
  const p = g.attributes.position, nn = g.attributes.normal, ix = g.index.array; const A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3(), N = new THREE.Vector3();
  if (ix.length >= 3) { let votes = 0; for (let i = 0; i < Math.min(ix.length, 300); i += 3) { A.fromBufferAttribute(p, ix[i]); B.fromBufferAttribute(p, ix[i + 1]); Cc.fromBufferAttribute(p, ix[i + 2]); N.crossVectors(B.sub(A), Cc.sub(A)); A.fromBufferAttribute(nn, ix[i]); votes += Math.sign(N.dot(A)); } if (votes < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
  return g;
}
// map-functies: zijkant (u = x, v = y) en rond (u = x, v = contourparameter)
export const sideMap = (S, side) => { const f = (u, v) => S.side(u, v, side); return f; };
export const wrapMap = (S) => (u, v) => S.at(u, v);
// boogmap: v = booglengte (m) vanaf het bovenmidden langs de contour; taper(x) schaalt de breedte (voor trapeziumvormige voorruiten)
Surface.prototype.perim = function (x) { const P = this._at(x); let l = 0; for (let j = 0; j < P.length; j++) { const a = P[j], b = P[(j + 1) % P.length]; l += Math.hypot(a[0] - b[0], a[1] - b[1]); } return l; };
export const arcMap = (S, taper = () => 1, centre = 0.5) => (u, v) => { const per = S.perim(u); return S.at(u, centre + clamp(v * taper(u) / per, -0.47, 0.47)); };

export function colorize(g, rgb) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(rgb, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// ---------- eenvoudige vaste vormen ----------
export function box(w, h, d, x, y, z, bevel = 0) { let g; if (bevel > 0) { const s = new THREE.Shape(); const hw = w / 2 - bevel, hh = h / 2 - bevel; s.moveTo(-hw, -h / 2); s.lineTo(hw, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -hh); s.lineTo(w / 2, hh); s.quadraticCurveTo(w / 2, h / 2, hw, h / 2); s.lineTo(-hw, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, hh); s.lineTo(-w / 2, -hh); s.quadraticCurveTo(-w / 2, -h / 2, -hw, -h / 2);
    g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: 0, bevelSegments: 2, curveSegments: 3 }); g.translate(0, 0, -(d - 2 * bevel) / 2); } else g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return clean(g); }
export function cyl(r0, r1, len, x, y, z, axis = 'y', seg = 16) { const g = new THREE.CylinderGeometry(r0, r1, len, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return clean(g); }
export function extrudeXY(shape, depth, z, bevel = 0.01, curveSegments = 6) { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments }); g.translate(0, 0, z - depth / 2); return clean(g); }
export function lathe(pts, seg, x, y, z, axis = 'z') { const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(-Math.PI / 2); g.translate(x, y, z); return clean(g); }
export function helix(r, rw, h, turns, x, y, z, seg = 10) { const pts = []; const N = Math.round(turns * 24); for (let i = 0; i <= N; i++) { const a = (i / N) * turns * Math.PI * 2; pts.push(new THREE.Vector3(x + r * Math.cos(a), y + h * i / N, z + r * Math.sin(a))); } return clean(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, rw, seg, false)); }
export function tube(points, rw, seg = 8) { return clean(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), points.length * 6, rw, seg, false)); }
function clean(g) { g = g.index ? g : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }

// ---------- bouwer: geometrie per materiaal ----------
export class Model {
  constructor() { this.parts = new Map(); }
  add(mat, g) { if (!g) return; const a = this.parts.get(mat) || []; a.push(g); this.parts.set(mat, a); return g; }
  meshes() { const out = []; for (const [mat, gs] of this.parts) { const norm = gs.map(g => { g = g.index ? g : mergeIndex(g); const hasC = !!g.attributes.color; const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); if (hasC) o.setAttribute('color', g.attributes.color); o.setIndex(g.index); return o; });
    const anyC = norm.some(g => g.attributes.color); if (anyC) for (const g of norm) if (!g.attributes.color) { const c = new Float32Array(g.attributes.position.count * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    const m = mergeGeometries(norm, false); if (!m) throw new Error('merge mislukt voor ' + mat); out.push({ mat, geo: m }); } return out; }
}
function mergeIndex(g) { const n = g.attributes.position.count; const ix = []; for (let i = 0; i < n; i++) ix.push(i); g.setIndex(ix); return g; }
export function tris(meshes) { return meshes.reduce((a, m) => a + m.geo.index.count / 3, 0); }

// ---------- GLB-schrijver ----------
// 8-bits kwantisatie met stride 4 (KHR_mesh_quantization): normalen als genormaliseerde int8, kleuren als uint8
function q8(src, signed) { const n = src.length / 3, out = signed ? new Int8Array(n * 4) : new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = src[i * 3 + k]; out[i * 4 + k] = signed ? Math.round(Math.max(-1, Math.min(1, v)) * 127) : Math.round(Math.max(0, Math.min(1, v)) * 255); } return out; }
// lods: [{ name, meshes: [{mat, geo}] }], mats: { name: { color:[r,g,b,a], metal, rough, emissive, clearcoat, alpha, doubleSided } }
export function writeGLB(lods, mats, extras, extraNodes = []) {
  const bufs = []; let off = 0; const views = [], accs = [];
  const pushBuf = (arr, target, stride) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (b.length % 4)) % 4; views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}), ...(stride ? { byteStride: stride } : {}) }); bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return views.length - 1; };
  const acc = (arr, type, comp, count, target, minmax, stride, normalized) => { const v = pushBuf(arr, target, stride); const a = { bufferView: v, componentType: comp, count, type }; if (normalized) a.normalized = true; if (minmax) Object.assign(a, minmax); accs.push(a); return accs.length - 1; };
  const matNames = Object.keys(mats), materials = matNames.map(n => { const m = mats[n]; const o = { name: n, pbrMetallicRoughness: { baseColorFactor: m.color || [1, 1, 1, 1], metallicFactor: m.metal ?? 0, roughnessFactor: m.rough ?? 0.6 } };
    if (m.emissive) o.emissiveFactor = m.emissive; if (m.alpha) o.alphaMode = 'BLEND'; if (m.doubleSided) o.doubleSided = true; if (m.clearcoat) o.extensions = { KHR_materials_clearcoat: { clearcoatFactor: m.clearcoat, clearcoatRoughnessFactor: m.clearcoatRough ?? 0.08 } }; return o; });
  const meshes = [], nodes = [], rootChildren = [];
  const addMeshNode = (name, ms) => { const prims = ms.map(({ mat, geo }) => { const p = geo.attributes.position.array, nr = geo.attributes.normal.array; const bb = new THREE.Box3().setFromBufferAttribute(geo.attributes.position);
      const attrs = { POSITION: acc(new Float32Array(p), 'VEC3', 5126, p.length / 3, 34962, { min: bb.min.toArray(), max: bb.max.toArray() }), NORMAL: acc(q8(nr, true), 'VEC3', 5120, nr.length / 3, 34962, null, 4, true) };
      if (geo.attributes.color) attrs.COLOR_0 = acc(q8(geo.attributes.color.array, false), 'VEC3', 5121, p.length / 3, 34962, null, 4, true);
      const big = p.length / 3 > 65535; const ix = big ? new Uint32Array(geo.index.array) : new Uint16Array(geo.index.array); return { attributes: attrs, indices: acc(ix, 'SCALAR', big ? 5125 : 5123, ix.length, 34963), material: matNames.indexOf(mat) }; });
    meshes.push({ name, primitives: prims }); nodes.push({ name, mesh: meshes.length - 1 }); return nodes.length - 1; };
  for (const L of lods) rootChildren.push(addMeshNode(L.name, L.meshes));
  for (const e of extraNodes) { const i = addMeshNode(e.name, e.meshes); if (e.translation) nodes[i].translation = e.translation; rootChildren.push(i); }
  nodes.push({ name: extras.id, children: rootChildren, extras }); const root = nodes.length - 1;
  const json = { asset: { version: '2.0', generator: 'RailWorld Europe tools/trainmodels', copyright: extras.copyright, extras: { license: extras.license } }, extensionsUsed: ['KHR_materials_clearcoat', 'KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [root] }], nodes, meshes, materials, accessors: accs, bufferViews: views, buffers: [{ byteLength: off }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]); const bin = Buffer.concat(bufs);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  return Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(bin.length, 0x004e4942), bin]);
}

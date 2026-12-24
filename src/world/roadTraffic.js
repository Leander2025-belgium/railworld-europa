// 9.0 Real World Quality: wegverkeer over de echte OSM-wegen (Overture/OSM, zelfde gegevens als de getekende wegen).
// - Alleen berijdbare klassen (autosnelweg … woonstraat), geen tunnels en geen bruggen (hoogte van het brugdek is onbekend).
// - Rechts rijden; snelheid per wegklasse; voertuigen houden afstand tot hun voorligger op dezelfde rijstrook.
// - Aan het einde van een weg keert het voertuig (er is geen wegennet met kruispunten in de gegevens; eerlijk eenvoudig gehouden).
// - Generieke voertuigen zonder merken (hatchback, sedan, stationwagen, bestelwagen, vrachtwagen, stadsbus) met vertexkleuren;
//   per chunk één InstancedMesh per type → enkele draw calls, ook met honderden voertuigen.
// - Dichtheid volgt het grafische profiel (gebouwendichtheid) en de wegklasse; alleen chunks dicht bij de camera worden bijgewerkt.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry } from '../core/util.js';

export const ROAD_CLASS = { // m/s, gemiddelde afstand tussen voertuigen per rijrichting (m), rijstrookbreedte
  motorway: { v: 31, gap: 160, lane: 3.6 }, trunk: { v: 25, gap: 170, lane: 3.5 }, primary: { v: 14, gap: 140, lane: 3.3 }, secondary: { v: 13, gap: 180, lane: 3.1 },
  tertiary: { v: 12, gap: 240, lane: 2.9 }, residential: { v: 8.3, gap: 380, lane: 2.5 }, unclassified: { v: 10, gap: 450, lane: 2.2 }, living_street: { v: 4.2, gap: 600, lane: 2.2 },
};
// lengte van een polylijn en punt/richting op afstand d (pure functies, getest)
export function polyLen(P) { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; }
export function polyAt(P, cum, d, out = {}) {
  d = Math.max(0, Math.min(cum[cum.length - 1], d)); let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  const sl = cum[hi] - cum[lo] || 1, t = (d - cum[lo]) / sl; out.x = P[lo][0] + (P[hi][0] - P[lo][0]) * t; out.z = P[lo][1] + (P[hi][1] - P[lo][1]) * t; out.i = lo; out.t = t;
  out.h = Math.atan2(P[hi][1] - P[lo][1], P[hi][0] - P[lo][0]); return out;
}

// ---------- generieke voertuigmodellen (lokaal +x = vooruit, y = 0 op het wegdek) ----------
const C = new THREE.Color();
function part(L, g, col, x, y, z) { g.translate(x, y, z); const n = g.attributes.position.count, c = new Float32Array(n * 3); C.set(col); for (let i = 0; i < n; i++) { c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); L.push(g); }
const T_DEF = [ // l, w, body-h, cabine [l, h, x-offset], kans
  { id: 'hatch', l: 3.9, w: 1.75, h: 0.75, cab: [2.1, 0.6, -0.3], p: 0.28 }, { id: 'sedan', l: 4.6, w: 1.8, h: 0.72, cab: [2.4, 0.58, -0.2], p: 0.26 },
  { id: 'estate', l: 4.7, w: 1.82, h: 0.75, cab: [3.1, 0.62, -0.5], p: 0.18 }, { id: 'van', l: 5.2, w: 2.0, h: 1.55, cab: [1.3, 0.5, 1.7], p: 0.14, box: true },
  { id: 'truck', l: 9.5, w: 2.5, h: 1.2, cab: [2.0, 1.4, 3.6], p: 0.07, cargo: [6.8, 2.6] }, { id: 'bus', l: 12, w: 2.55, h: 2.75, cab: null, p: 0.07, bus: true },
];
const COLS = ['#1d1d1f', '#e9e9e7', '#7e1b1b', '#24467a', '#6b6e72', '#2d5a3e', '#b8b9bb', '#3a3d42', '#8a6d3b', '#c8c4b8'];
const MODELS = new Map();
function model(T, col) {
  const key = T.id + col; if (MODELS.has(key)) return MODELS.get(key); const L = [], wh = 0.33, glass = '#1b232c', tyre = '#151515';
  part(L, new THREE.BoxGeometry(T.l, T.h, T.w), col, 0, wh + T.h / 2, 0);
  if (T.cab) part(L, new THREE.BoxGeometry(T.cab[0], T.cab[1], T.w * 0.92), T.box ? col : glass, T.cab[2], wh + T.h + T.cab[1] / 2 - (T.box ? T.h * 0.55 : 0), 0);
  if (T.cab && !T.box) part(L, new THREE.BoxGeometry(T.cab[0] * 0.98, 0.05, T.w * 0.94), col, T.cab[2], wh + T.h + T.cab[1], 0); // dak
  if (T.box) part(L, new THREE.BoxGeometry(0.05, 0.55, T.w * 0.85), glass, T.l / 2 + 0.01, wh + T.h * 0.8, 0); // voorruit bestelwagen
  if (T.cargo) part(L, new THREE.BoxGeometry(T.cargo[0], T.cargo[1], T.w), '#d9d6cf', -T.l / 2 + T.cargo[0] / 2 + 0.2, wh + T.h + T.cargo[1] / 2 - 0.9, 0);
  if (T.bus) { part(L, new THREE.BoxGeometry(T.l * 0.86, 1.0, T.w + 0.02), glass, -0.2, wh + 1.75, 0); part(L, new THREE.BoxGeometry(0.06, 1.4, T.w * 0.9), glass, T.l / 2 + 0.01, wh + 1.7, 0); }
  for (const sx of [1, -1]) for (const fx of T.bus || T.cargo ? [0.36, -0.3] : [0.33, -0.33]) part(L, new THREE.CylinderGeometry(wh, wh, 0.24, 10).rotateX(Math.PI / 2), tyre, fx * T.l, wh, sx * (T.w / 2 - 0.1));
  for (const sz of [1, -1]) { part(L, new THREE.BoxGeometry(0.06, 0.14, 0.32), '#f4f1e6', T.l / 2 + 0.01, wh + T.h * 0.55, sz * (T.w / 2 - 0.3)); part(L, new THREE.BoxGeometry(0.06, 0.14, 0.28), '#9a1010', -T.l / 2 - 0.01, wh + T.h * 0.6, sz * (T.w / 2 - 0.28)); }
  const g = mergeGeometries(L, false); L.forEach(x => x.dispose()); g.computeVertexNormals(); g.computeBoundingSphere(); g.userData.shared = true;
  const M = { g, T }; MODELS.set(key, M); return M;
}
let MAT = null;
const BUS_COLS = ['#f2f2f0', '#e8c534', '#2a6fb5', '#c8102e'];

// lines: [{ P: [[x,z]..] (wereld), cls, hts: [y per punt] }]
export function spawnRoadTraffic(W, ch, group, dyn, lines, density = 1) {
  if (!lines.length || density <= 0) return 0; MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
  const rnd = mulberry(ch.i * 7919 + 13), V = [];
  for (const ln of lines) { const K = ROAD_CLASS[ln.cls]; if (!K) continue; const len = polyLen(ln.P); if (len < 60) continue;
    const cum = [0]; for (let i = 1; i < ln.P.length; i++) cum.push(cum[i - 1] + Math.hypot(ln.P[i][0] - ln.P[i - 1][0], ln.P[i][1] - ln.P[i - 1][1]));
    const road = { P: ln.P, cum, len, hts: ln.hts, gh: ln.gh || null, K, cars: [] };
    for (const dir of [1, -1]) { const n = Math.floor((len / K.gap) * density + rnd()); for (let k = 0; k < n; k++) {
      let r = rnd(), T = T_DEF[0]; for (const t of T_DEF) { if (r < t.p) { T = t; break; } r -= t.p; }
      if (T.bus && !['primary', 'secondary', 'tertiary', 'residential'].includes(ln.cls)) T = T_DEF[1]; if (T.id === 'truck' && ln.cls === 'living_street') T = T_DEF[0];
      const col = T.bus ? BUS_COLS[Math.floor(rnd() * BUS_COLS.length)] : COLS[Math.floor(rnd() * COLS.length)];
      const car = { road, dir, d: rnd() * len, v: K.v * (0.8 + rnd() * 0.3), vmax: K.v * (0.85 + rnd() * 0.25), half: T.l / 2, M: model(T, col), wait: 0 }; road.cars.push(car); V.push(car); } }
  }
  if (!V.length) return 0;
  // per model één InstancedMesh
  const by = new Map(); for (const c of V) { if (!by.has(c.M)) by.set(c.M, []); by.get(c.M).push(c); }
  // 10.0: begrenzingsbol over alle gebruikte wegen (chunklokaal) → frustum culling werkt ondanks bewegende voertuigen
  const bb = new THREE.Box3(); for (const rd of new Set(V.map(c => c.road))) rd.P.forEach(([x, z], i) => bb.expandByPoint(new THREE.Vector3(x - ch.bx, rd.hts?.[i] ?? 0, z - ch.bz)));
  const bs = bb.getBoundingSphere(new THREE.Sphere()); bs.radius += 12;
  const meshes = []; for (const [M, cars] of by) { const im = new THREE.InstancedMesh(M.g, MAT, cars.length); im.castShadow = true; im.receiveShadow = true; im.name = 'roadTraffic'; im.boundingSphere = bs.clone(); im.frustumCulled = true;
    cars.forEach((c, i) => { c.im = im; c.ii = i; }); group.add(im); meshes.push(im); dyn.disposables?.push({ dispose: () => im.dispose() }); }
  dyn.road = { V, meshes, bx: ch.bx, bz: ch.bz, roads: [...new Set(V.map(c => c.road))], o: {}, m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), e: new THREE.Euler() };
  updateRoadTraffic(dyn.road, 0); return V.length;
}
const UP = new THREE.Vector3(0, 1, 0);
// 10.0: verkeer verder dan ~1,5 km langs het spoor niet tekenen (voertuig < 3 px; simulatie stopt toch op 2,5 km)
export function roadTrafficVisible(R, d, dist = 1500) { const v = d < dist; if (R.vis !== v) { R.vis = v; for (const m of R.meshes) m.visible = v; } return v; }
export function updateRoadTraffic(R, dt) {
  // volgafstand: per weg en rijrichting de voertuigen op volgorde; versnellen/remmen naar de toegestane snelheid
  for (const rd of R.roads) for (const dir of [1, -1]) { const cs = rd.cars.filter(c => c.dir === dir).sort((a, b) => dir * (a.d - b.d));
    for (let i = 0; i < cs.length; i++) { const c = cs[i], nx = cs[i + 1]; let tv = c.vmax;
      if (c.wait > 0) { c.wait -= dt; tv = 0; if (c.wait <= 0) { c.dir = -c.dir; continue; } }
      if (nx) { const gap = dir * (nx.d - c.d) - c.half - nx.half; tv = Math.min(tv, Math.max(0, (gap - 6) * 0.5)); }
      const endGap = dir > 0 ? rd.len - c.half - c.d : c.d - c.half; tv = Math.min(tv, Math.max(0, endGap * 0.4));
      c.v += Math.max(-6 * dt, Math.min(2.5 * dt, tv - c.v)); c.d += dir * c.v * dt; if (endGap < 1.5 && c.wait <= 0) c.wait = 6 + (c.ii % 5); } }
  const o = R.o, m = R.m;
  for (const c of R.V) { const rd = c.road; polyAt(rd.P, rd.cum, c.d, o); const nx = -Math.sin(o.h), nz = Math.cos(o.h), off = c.dir * rd.K.lane * 0.5; // rechts rijden
    const px = o.x + nx * off, pz = o.z + nz * off; let y;
    // 10.0: terreinhoogte op de eigen positie (opnieuw per 2 m), zoals het wegdek dat elke 8 m volgt; lineair tussen de OSM-hoekpunten
    // zweefden voertuigen in dips tot ~1 m boven de weg
    if (rd.gh) { if (c.gd == null || Math.abs(c.d - c.gd) > 2 || c.gdir !== c.dir) { c.gy = rd.gh(px, pz); c.gd = c.d; c.gdir = c.dir; } y = c.gy; }
    else y = rd.hts ? rd.hts[o.i] + (rd.hts[Math.min(rd.hts.length - 1, o.i + 1)] - rd.hts[o.i]) * o.t : 0;
    R.p.set(px - R.bx, y + 0.07, pz - R.bz); R.q.setFromAxisAngle(UP, -o.h + (c.dir < 0 ? Math.PI : 0)); m.compose(R.p, R.q, R.s); c.im.setMatrixAt(c.ii, m); }
  for (const im of R.meshes) im.instanceMatrix.needsUpdate = true;
}
// 9.3: gedeeld met het stadsverkeer (src/city/cityLife.js)
export const VEHICLE_TYPES = T_DEF, CAR_COLOURS = COLS, BUS_COLOURS = BUS_COLS;
export function vehicleModel(T, col) { return model(T, col); }
export function vehicleMaterial() { return MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 }); }

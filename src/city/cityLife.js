// 9.3 Living city: wegverkeer en voetgangers in de open-wereldstad, op het ECHTE Overture-wegennet.
// Wegverkeer (Road Traffic 3.0):
//  - graaf uit de wegsegmenten en hun connectoren (kruispunten); voertuigen kiezen op elk kruispunt een vervolgweg
//    (bij voorkeur rechtdoor), respecteren eenrichtingsverkeer (Overture 'forward'/'backward'), rijden rechts,
//    remmen voor bochten/kruispunten, houden afstand tot hun voorligger en stoppen voor de speler op de rijbaan;
//  - hoogte = hetzelfde wegdek als de weergave (bilineaire stadsbodem, brugdek via bridgeDeckY) → geen wegduiken;
//  - geen tunnels (hoogte onbekend), generieke voertuigen zonder merken, generieke stadsbussen zonder lijnnummer
//    (echte buslijnen worden niet verzonnen).
// Voetgangers (Living Population, eenvoudige routines):
//  - lopen over voetpaden/voetgangersgebieden en over de stoepen langs de wegen (zelfde hoogte als de getekende stoep);
//  - elk heeft een doel volgens het uur (spits: station; overdag: winkels/horeca; avond: horeca; 's nachts weinig mensen),
//    kiest op elk kruispunt de vervolgweg die het dichter bij het doel brengt, gaat bij aankomst 'naar binnen' (verdwijnt)
//    en elders komt iemand naar buiten. Wijken uit voor de speler.
// Alles rond de speler (straal ~450 m), aantallen volgens het grafische profiel en het uur.
import * as THREE from 'three';
import { ORIGIN } from '../world/origin.js';
import { mulberry } from '../core/util.js';
import { CAR_ROADS, SIDEWALK, ROAD_W, bridgeDeckY } from './cityData.js';
import { ROAD_CLASS, VEHICLE_TYPES, CAR_COLOURS, BUS_COLOURS, vehicleModel, vehicleMaterial } from '../world/roadTraffic.js';

const DRIVE = { ...ROAD_CLASS, service: { v: 4.5, lane: 2.2 }, unknown: { v: 7, lane: 2.4 } };
const WALK_CLS = new Set(['footway', 'pedestrian', 'path', 'living_street', 'steps']);
const plen = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; };
function cut(P, a, b) { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (d) => { let i = 1; while (i < S.length - 1 && S[i] < d) i++; const t = (d - S[i - 1]) / ((S[i] - S[i - 1]) || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]; };
  const out = [at(a)]; for (let i = 0; i < P.length; i++) if (S[i] > a && S[i] < b) out.push(P[i]); out.push(at(b)); return out; }
// graaf: knoop = connector-id + plaats (≤ 3 m), kant = stuk weg tussen twee opeenvolgende connectoren
export function roadGraph(city, accept) {
  const nodes = new Map(), pos = new Map(), adj = new Map(), E = [];
  const keyOf = (id, p) => { const L = nodes.get(id) || nodes.set(id, []).get(id); for (const o of L) if (Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < 3) return o.k; const k = id + '#' + L.length; L.push({ p, k }); pos.set(k, p); return k; };
  for (const r of city.roads) { if (!accept(r) || r.P.length < 2) continue; const L = plen(r.P); if (L < 1) continue; const cn = r.cn.length >= 2 ? r.cn.slice().sort((a, b) => a[1] - b[1]) : [[r.id + ':a', 0], [r.id + ':b', 1]];
    if (cn[0][1] > 0.001) cn.unshift([r.id + ':a', 0]); if (cn[cn.length - 1][1] < 0.999) cn.push([r.id + ':b', 1]);
    for (let i = 0; i + 1 < cn.length; i++) { const a = cn[i][1] * L, b = cn[i + 1][1] * L; if (b - a < 0.3) continue; const P = cut(r.P, a, b); const cum = [0]; for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
      const e = { id: E.length, u: keyOf(cn[i][0], P[0]), v: keyOf(cn[i + 1][0], P[P.length - 1]), P, cum, len: cum[cum.length - 1], r, a0: a, cls: r.cls, one: r.one, cars: [[], []] };
      E.push(e); (adj.get(e.u) || adj.set(e.u, []).get(e.u)).push(e); (adj.get(e.v) || adj.set(e.v, []).get(e.v)).push(e); } }
  return { E, adj, pos };
}
function at(e, d, o) { d = Math.max(0, Math.min(e.len, d)); const c = e.cum; let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d) lo = m; else hi = m; }
  const P = e.P, t = (d - c[lo]) / ((c[hi] - c[lo]) || 1); o.x = P[lo][0] + (P[hi][0] - P[lo][0]) * t; o.z = P[lo][1] + (P[hi][1] - P[lo][1]) * t; o.h = Math.atan2(P[hi][1] - P[lo][1], P[hi][0] - P[lo][0]); return o; }
const headAt = (e, end) => { const P = e.P, n = P.length; return end ? Math.atan2(P[n - 1][1] - P[n - 2][1], P[n - 1][0] - P[n - 2][0]) : Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]); };
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const allowed = (e, dir) => !e.one || (e.one === 'forward' && dir > 0) || (e.one === 'backward' && dir < 0);
// mogelijke vervolgkanten aan het einde van kant e (rijrichting dir); geeft [{e, dir, turn}]
function nexts(G, e, dir, ok) { const n = dir > 0 ? e.v : e.u, hin = headAt(e, dir > 0) + (dir > 0 ? 0 : Math.PI), out = [];
  for (const f of G.adj.get(n) || []) { if (f === e) continue; const fd = f.u === n ? 1 : -1; if (!ok(f, fd)) continue; const hout = headAt(f, fd < 0) + (fd > 0 ? 0 : Math.PI); out.push({ e: f, dir: fd, turn: Math.abs(angDiff(hout, hin)) }); }
  return out; }

export class CityLife {
  constructor(layer, scene, opts = {}) {
    this.layer = layer; this.scene = scene; this.rnd = mulberry(9301); this.R = opts.radius || 450; this.carsMax = opts.cars ?? 90; this.pedMax = opts.peds ?? 140; this.crowd = opts.crowd || null;
    // grafen pas opbouwen wanneer de speler in die stad komt (zes steden met elk duizenden wegen)
    this.cities = layer.cities.map(c => this.entry(c)); this.layerVer = layer.ver;
    this.cars = []; this.peds = []; this.meshes = new Map(); this.mat = vehicleMaterial(); this.o = {}; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1);
    this.goals = this.cities.map(C => this.goalsOf(C.c)); this.cityList = this.cities; this.t = 0; this.stats = { spawnedCars: 0, spawnedPeds: 0, junctions: 0, arrived: 0, playerStops: 0 };
  }
  entry(c) { const C = { c, H: c.ctx.H }; let road = null, walk = null;
    Object.defineProperty(C, 'road', { get: () => road || (road = roadGraph(c, r => r.t === 'road' && CAR_ROADS.has(r.cls) && !r.tunnel && DRIVE[r.cls])) });
    Object.defineProperty(C, 'walk', { get: () => walk || (walk = roadGraph(c, r => r.t === 'road' && !r.tunnel && (WALK_CLS.has(r.cls) || (CAR_ROADS.has(r.cls) && SIDEWALK[r.cls])))) });
    Object.defineProperty(C, 'built', { get: () => !!road }); return C; }
  // RC2 Memory Engine 2.0: de stadslaag laat verre steden slapen; grafen/doelen van die steden loslaten, nieuwe opnemen
  sync() { const keep = this.cities.filter(C => this.layer.cities.includes(C.c)); const gone = this.cities.length !== keep.length;
    for (const c of this.layer.cities) if (!keep.some(C => C.c === c)) keep.push(this.entry(c));
    if (gone) this.hide(); this.cities = keep; this.cityList = keep; this.goals = keep.map(C => this.goalsOf(C.c)); this.layerVer = this.layer.ver; }
  goalsOf(city) { const out = { shop: [], food: [], station: [], any: [] };
    for (const p of city.places) { const k = p.kind; const g = { x: p.x, z: p.z, n: p.name }; if (k === 'cafe' || k === 'restaurant' || k === 'bar') out.food.push(g); else if (k) out.shop.push(g); out.any.push(g); }
    for (const i of city.infra) if (i.c === 'stop_position' || i.c === 'station' || i.c === 'platform') out.station.push({ x: i.x, z: i.z, n: i.n }); return out; }
  // ------------------------------------------------------------------ voertuigen
  meshFor(T, col) { const k = T.id + col; let im = this.meshes.get(k); if (!im) { im = new THREE.InstancedMesh(vehicleModel(T, col).g, this.mat, this.carsMax); im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'cityTraffic'; this.scene.add(im); this.meshes.set(k, im); } return im; }
  pickType() { let r = this.rnd(), T = VEHICLE_TYPES[0]; for (const t of VEHICLE_TYPES) { if (r < t.p) { T = t; break; } r -= t.p; } return T; }
  edgesNear(G, x, z, rmin, rmax) { const out = []; for (const e of G.E) { const m = e.P[e.P.length >> 1], d = Math.hypot(m[0] - x, m[1] - z); if (d < rmax && d > rmin && e.len > 12) out.push(e); } return out; }
  spawnCar(C, px, pz, near) { const cand = this.edgesNear(C.road, px, pz, near ? 40 : 160, this.R); if (!cand.length) return null; const e = cand[Math.floor(this.rnd() * cand.length)]; let dir = this.rnd() < 0.5 ? 1 : -1; if (!allowed(e, dir)) dir = -dir; if (!allowed(e, dir)) return null;
    let T = this.pickType(); if (T.bus && !['primary', 'secondary', 'tertiary'].includes(e.cls)) T = VEHICLE_TYPES[1]; if (T.id === 'truck' && (e.cls === 'living_street' || e.cls === 'residential')) T = VEHICLE_TYPES[0];
    const pal = T.bus ? BUS_COLOURS : CAR_COLOURS.slice(0, 6), col = pal[Math.floor(this.rnd() * pal.length)], K = DRIVE[e.cls];
    const car = { C, e, dir, d: this.rnd() * e.len, v: K.v * 0.6, vmax: K.v * (0.85 + this.rnd() * 0.25), half: T.l / 2, T, col, next: null }; this.cars.push(car); this.stats.spawnedCars++; return car; }
  carY(C, e, d, x, z) { return e.r.bridge ? bridgeDeckY(e.r, e.a0 + d, C.H) : C.H(x, z) + 0.11; }
  chooseNext(car) { const G = car.C.road; const opts = nexts(G, car.e, car.dir, allowed).filter(o => o.turn < 2.6); if (!opts.length) return null;
    const w = opts.map(o => (o.turn < 0.5 ? 4 : o.turn < 1.9 ? 1.4 : 0.3) * (DRIVE[o.e.cls].v / 10)); let r = this.rnd() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < opts.length; i++) { if ((r -= w[i]) <= 0) return opts[i]; } return opts[0]; }
  stepCars(dt, P) {
    for (const C of this.cities) if (C.built) for (const e of C.road.E) { e.cars[0].length = 0; e.cars[1].length = 0; }
    for (const c of this.cars) c.e.cars[c.dir > 0 ? 0 : 1].push(c);
    const o = this.o, pl = P && P.space?.kind === 'city' ? P.p : null;
    for (const c of this.cars) { const e = c.e, lane = e.cars[c.dir > 0 ? 0 : 1], K = DRIVE[e.cls]; let tv = c.vmax;
      // voorligger op dezelfde kant en rijrichting
      let gap = Infinity; for (const q of lane) { if (q === c) continue; const g = c.dir * (q.d - c.d); if (g > 0 && g < gap) gap = g - c.half - q.half; }
      // naar het einde van de kant: vervolg kiezen, afremmen voor een bocht
      const toEnd = c.dir > 0 ? e.len - c.d : c.d; if (!c.next) c.next = this.chooseNext(c) || 'uturn';
      if (c.next === 'uturn') tv = Math.min(tv, Math.max(0, (toEnd - 3) * 0.35)); else { const vt = c.next.turn < 0.5 ? K.v : c.next.turn < 1.9 ? 4.2 : 2.5; if (toEnd < 30) tv = Math.min(tv, vt + toEnd * 0.25);
        if (toEnd < 25) { const L2 = c.next.e.cars[c.next.dir > 0 ? 0 : 1]; for (const q of L2) { const qd = c.next.dir > 0 ? q.d : c.next.e.len - q.d; gap = Math.min(gap, toEnd + qd - c.half - q.half); } } }
      if (gap < Infinity) tv = Math.min(tv, Math.max(0, (gap - 4) * 0.55));
      // speler op de rijbaan voor het voertuig: stoppen
      if (pl) { at(e, c.d, o); const hx = Math.cos(o.h) * c.dir, hz = Math.sin(o.h) * c.dir, dx = pl.x - o.x, dz = pl.z - o.z, fw = dx * hx + dz * hz, lat = Math.abs(-dx * hz + dz * hx - K.lane * 0.5); if (fw > 0 && fw < 14 + c.v * 1.2 && lat < 1.9 && Math.abs(pl.y - this.carY(c.C, e, c.d, o.x, o.z)) < 2) { tv = Math.min(tv, Math.max(0, (fw - c.half - 3) * 0.6)); if (fw < c.half + 6) c.blocked = true; } }
      c.v += Math.max(-7 * dt, Math.min(2.2 * dt, tv - c.v)); if (c.v < 0) c.v = 0; c.d += c.dir * c.v * dt;
      if ((c.dir > 0 && c.d >= e.len) || (c.dir < 0 && c.d <= 0)) { const over = c.dir > 0 ? c.d - e.len : -c.d;
        if (c.next === 'uturn') { if (allowed(e, -c.dir)) { c.dir = -c.dir; c.d = c.dir > 0 ? 0 : e.len; c.v = 0; } else c.gone = true; }
        else { const n = c.next; c.e = n.e; c.dir = n.dir; c.d = n.dir > 0 ? over : n.e.len - over; this.stats.junctions++; } c.next = null; } }
  }
  // ------------------------------------------------------------------ voetgangers
  pedGoal(C, h, x, z) { const G = this.goals[this.cities.indexOf(C)], r = this.rnd(); const pick = (L0) => { const L = L0.filter(g => Math.abs(g.x - x) < 350 && Math.abs(g.z - z) < 350); return L.length ? L[Math.floor(this.rnd() * L.length)] : null; }; // korte verplaatsing in de buurt
    const rush = (h > 7 && h < 9.3) || (h > 16.3 && h < 18.8); if (rush && r < 0.45) return pick(G.station); if (h >= 18.5 && r < 0.6) return pick(G.food) || pick(G.any); if (h >= 9 && h < 18.5 && r < 0.6) return pick(G.shop) || pick(G.any); return pick(G.any); }
  spawnPed(C, px, pz, h) { if (!this.crowd) return null; const cand = this.edgesNear(C.walk, px, pz, 15, this.R * 0.6); if (!cand.length) return null; const e = cand[Math.floor(this.rnd() * cand.length)], dir = this.rnd() < 0.5 ? 1 : -1;
    const m0 = e.P[e.P.length >> 1], goal = this.pedGoal(C, h, m0[0], m0[1]); const side = this.rnd() < 0.5 ? 1 : -1, sw = SIDEWALK[e.cls]; const off = WALK_CLS.has(e.cls) ? (this.rnd() - 0.5) * Math.min(2, (ROAD_W[e.cls] || 2) * 0.6) : side * ((ROAD_W[e.cls] || 6) / 2 + (sw || 2) / 2);
    const p = this.crowd.spawn({ pose: 'walk' }); const a = { C, e, dir, d: this.rnd() * e.len, v: 1.15 + this.rnd() * 0.45, off, side, goal, p, walkway: WALK_CLS.has(e.cls), born: this.t }; p.speed = a.v; this.peds.push(a); this.stats.spawnedPeds++; return a; }
  stepPeds(dt, P) { const o = this.o, pl = P && P.space?.kind === 'city' ? P.p : null;
    for (const a of this.peds) { const e = a.e; let v = a.v;
      if (pl) { at(e, a.d, o); const dx = pl.x - o.x, dz = pl.z - o.z; if (dx * dx + dz * dz < 2.2) { a.dodge = Math.min(1, (a.dodge || 0) + dt * 2); } else a.dodge = Math.max(0, (a.dodge || 0) - dt); }
      a.d += a.dir * v * dt;
      if ((a.dir > 0 && a.d >= e.len) || (a.dir < 0 && a.d <= 0)) { const opts = nexts(a.C.walk, e, a.dir, () => true);
        if (a.goal) { const n = a.dir > 0 ? a.C.walk.pos.get(e.v) : a.C.walk.pos.get(e.u); if (n && Math.hypot(n[0] - a.goal.x, n[1] - a.goal.z) < 30) { a.gone = 'arrived'; this.stats.arrived++; continue; } }
        if (!opts.length) { a.dir = -a.dir; continue; }
        // vervolg dat het dichtst bij het doel uitkomt (met wat willekeur)
        let best = null, bs = Infinity; for (const q of opts) { const end = q.dir > 0 ? q.e.P[q.e.P.length - 1] : q.e.P[0]; const s = (a.goal ? Math.hypot(end[0] - a.goal.x, end[1] - a.goal.z) : 0) + this.rnd() * 60; if (s < bs) { bs = s; best = q; } }
        const over = a.dir > 0 ? a.d - e.len : -a.d; a.e = best.e; a.dir = best.dir; a.d = best.dir > 0 ? over : best.e.len - over;
        if (!best.e.walkway && !WALK_CLS.has(best.e.cls)) { const sw = SIDEWALK[best.e.cls]; if (this.rnd() < 0.15) a.side = -a.side; a.off = a.side * ((ROAD_W[best.e.cls] || 6) / 2 + (sw || 2) / 2); } else a.off = (this.rnd() - 0.5) * Math.min(2, (ROAD_W[best.e.cls] || 2) * 0.6); } }
  }
  // ------------------------------------------------------------------ per frame
  update(dt, P, hour, gfxScale = 1, pw = null) {
    if (this.layerVer !== this.layer.ver) this.sync();
    this.t += dt; dt = Math.min(dt, 0.1); pw = pw || (P?.space?.kind === 'city' ? P.p : null); if (!pw) return;
    const C = this.cities.find(c => c.c.contains(pw.x, pw.z)); if (!C) { this.hide(); return; }
    const hf = hour < 5.5 ? 0.15 : hour < 7 ? 0.5 : hour < 22 ? 1 : 0.45, pf = hour < 6 ? 0.08 : hour < 8 ? 0.6 : hour < 21 ? 1 : hour < 23.5 ? 0.55 : 0.15;
    const nCar = Math.round(this.carsMax * hf * gfxScale), nPed = Math.round(this.pedMax * pf * gfxScale);
    // verwijderen buiten bereik, aanvullen
    const far = (x, z) => Math.hypot(x - pw.x, z - pw.z) > this.R + 120;
    this.cars = this.cars.filter(c => { if (c.gone || c.C !== C) return false; at(c.e, c.d, this.o); return !far(this.o.x, this.o.z); });
    for (const a of this.peds) { if (a.gone || a.C !== C) { this.crowd?.remove(a.p); a.gone = true; continue; } at(a.e, a.d, this.o); if (far(this.o.x, this.o.z)) { this.crowd?.remove(a.p); a.gone = true; } }
    this.peds = this.peds.filter(a => !a.gone);
    for (let k = 0; this.cars.length < nCar && k < 6; k++) this.spawnCar(C, pw.x, pw.z, this.t < 2);
    for (let k = 0; this.peds.length < nPed && k < 6; k++) this.spawnPed(C, pw.x, pw.z, hour);
    this.stepCars(dt, P); this.stepPeds(dt, P); this.render(C);
  }
  render(C) { const o = this.o, m = this.m, cnt = new Map(); for (const im of this.meshes.values()) cnt.set(im, 0);
    for (const c of this.cars) { at(c.e, c.d, o); const K = DRIVE[c.e.cls], nx = -Math.sin(o.h), nz = Math.cos(o.h), off = c.dir * K.lane * 0.5; const x = o.x + nx * off, z = o.z + nz * off;
      this.p.set(x - ORIGIN.x, this.carY(C, c.e, c.d, x, z), z - ORIGIN.z); this.q.setFromAxisAngle(UP, -o.h + (c.dir < 0 ? Math.PI : 0)); m.compose(this.p, this.q, this.s);
      const im = this.meshFor(c.T, c.col), i = cnt.get(im) || 0; if (i < this.carsMax) { im.setMatrixAt(i, m); cnt.set(im, i + 1); } }
    for (const [im, n] of cnt) { im.count = n; im.instanceMatrix.needsUpdate = true; }
    for (const a of this.peds) { at(a.e, a.d, o); const nx = -Math.sin(o.h), nz = Math.cos(o.h), off = a.off + (a.dodge || 0) * 0.9 * Math.sign(a.off || 1); const x = o.x + nx * off, z = o.z + nz * off;
      const y = a.e.r.bridge ? bridgeDeckY(a.e.r, a.e.a0 + a.d, C.H) : C.H(x, z) + (a.walkway || WALK_CLS.has(a.e.cls) ? 0.09 : 0.25);
      a.p.rx = x - ORIGIN.x; a.p.ry = y; a.p.rz = z - ORIGIN.z; a.p.yaw = Math.PI / 2 - (o.h + (a.dir < 0 ? Math.PI : 0)); a.p.pose = 'walk'; a.p.speed = a.v; a.wx = x; a.wz = z; a.wy = y; }
  }
  hide() { for (const im of this.meshes.values()) im.count = 0; for (const a of this.peds) this.crowd?.remove(a.p); this.peds = []; this.cars = []; }
  info() { return { cars: this.cars.length, peds: this.peds.length, ...this.stats, graphs: this.cities.map(C => ({ city: C.c.id, roadEdges: C.road.E.length, walkEdges: C.walk.E.length, built: C.built })) }; }
  dispose() { this.hide(); for (const im of this.meshes.values()) { im.parent?.remove(im); im.dispose(); } this.meshes.clear(); }
}
const UP = new THREE.Vector3(0, 1, 0);

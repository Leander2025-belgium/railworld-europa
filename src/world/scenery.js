// Kunstwerken en omgeving: spoorbruggen, viaducten, overwegen, rivieren, emplacementen, windturbines.
import { buildShadowProxies } from '../rendering/shadowProxy.js';
import * as THREE from 'three';
import { Batch } from '../rendering/geo.js';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { canvasTexture } from '../rendering/textures.js';
import { mulberry, hash2, clamp } from '../core/util.js';
import { MAIN_LAT } from './routeCore.js';
import { buildTunnels, buildBridges } from './structures.js';

const P = (R, s, lat, dy, base) => { const p = R.pos(s, lat, dy, {}); return [p.x - base.x, p.y, p.z - base.z]; };
export function overpassList(W) {
  const out = []; const R = W.route; let last = -9e9;
  for (let s = 3000; s < R.L - 3000; s += 600) {
    const nearSt = W.infra.stations.find(st => Math.abs(st.s - s) < st.platLen / 2 + st.maxTrans + 200);
    const nearX = R.crossings.some(c => Math.abs(c.s - s) < 400) || R.levelCrossings.some(c => Math.abs(c.s - s) < 800);
    if (nearSt || nearX || s - last < 4200) continue;
    if (hash2(Math.floor(s / 600), 3) < 0.55) continue;
    if (R.radiusAt(s) < 2500) continue;
    if (R.tunnelAt?.(s) || R.bridgeAt?.(s, 120) || R.tunnelAt?.(s + 150) || R.tunnelAt?.(s - 150)) continue;
    out.push({ s }); last = s;
  }
  return out;
}
export function buildScenery(W, ch, group, dyn) {
  const R = W.route, base = { x: ch.bx, z: ch.bz }, B = new Batch(); const ins = s => s >= ch.s0 && s < ch.s1;
  // --- spoorbruggen ---
  for (const c of R.crossings) if (ins(c.s)) buildRailBridge(W, c, base, B);
  // --- viaducten ---
  for (const o of W.overpasses) if (ins(o.s)) buildOverpass(W, ch, o, base, B, group);
  // --- overwegen ---
  for (const lc of R.levelCrossings) if (ins(lc.s)) dyn.crossings.push(buildLevelCrossing(W, ch, lc, base, B, group));
  // --- emplacementen ---
  for (const y of R.yards) if (Math.abs(y.s - (ch.s0 + ch.s1) / 2) < y.length / 2 + 300) buildYardContent(W, ch, y, base, B, group, dyn);
  // --- echte tunnels en bruggen (OSM) ---
  dyn._B = B; buildTunnels(W, ch, group, dyn); buildBridges(W, ch, group, dyn); delete dyn._B;
  // --- windturbines ---
  const rnd = mulberry(Math.floor(ch.s0 / 500) + 99);
  if (!R.dem && ch.s0 > 30000 && ch.s0 < 160000 && rnd() < 0.22) {
    const side = rnd() < 0.5 ? -1 : 1, cov = side > 0 ? ch.covR : ch.covL; if (cov > 700) { const lat = side * (600 + rnd() * (cov - 650)); const p = ch.sample(ch.s0 + rnd() * 400, lat); if (p) dyn.turbines.push(buildTurbine(p, group)); }
  }
  buildShadowProxies(group, { meshes: B.build(group, { compact: true, free: true }), cell: 160 }); /* 10.1: statische landschapsbatch → schaduwproxy's */
}
function buildRailBridge(W, c, base, B) {
  const R = W.route, len = c.width + 50, s0 = c.s - len / 2, s1 = c.s + len / 2, y0 = R.elev(c.s);
  // dek + pijlers
  const nSp = c.width > 100 ? Math.ceil(len / 115) : c.width > 35 ? Math.ceil(len / 60) : 1, sp = len / nSp;
  for (let k = 0; k < nSp; k++) {
    const a = s0 + k * sp, b = a + sp, m = (a + b) / 2;
    const pa = P(R, a, 0, -1.3, base), pb = P(R, b, 0, -1.3, base); const yaw = R.heading(m);
    B.beam(mat('concreteDark'), pa, pb, 1.2, 12.6);
    if (k > 0) { const pp = P(R, a, 0, 0, base); const h = y0 - (c.level - 4); B.box(mat('concrete'), pp[0], y0 - 1.9 - h / 2, pp[2], 4.5, h, 14, yaw); }
    if (c.width > 100) { // boogbrug (bowstring)
      for (const lat of [-6.4, 6.4]) {
        const N = 16; let prev = null;
        for (let i = 0; i <= N; i++) { const t = i / N, s = a + (b - a) * t, h = 4.5 + 16 * Math.sin(Math.PI * t); const q = P(R, s, lat, h - 0.6, base); if (prev) B.beam(mat('steelGreen'), prev, q, 0.85, 0.7); const bot = P(R, s, lat, -0.4, base); if (i > 0 && i < N) B.beam(mat('steelGreen'), bot, q, 0.14); prev = q; }
        B.beam(mat('steelGreen'), P(R, a, lat, -0.3, base), P(R, b, lat, -0.3, base), 0.9, 0.6);
      }
      for (let i = 2; i < 15; i += 2) { const t = i / 16, s = a + (b - a) * t, h = 4.5 + 16 * Math.sin(Math.PI * t) - 0.6; if (h > 12) B.beam(mat('steelGreen'), P(R, s, -6.4, h, base), P(R, s, 6.4, h, base), 0.35); }
    } else if (c.width > 35) { // vakwerk
      for (const lat of [-6.2, 6.2]) { const n = 6; for (let i = 0; i < n; i++) { const sa = a + (b - a) * i / n, sb = a + (b - a) * (i + 1) / n; B.beam(mat('steelGreen'), P(R, sa, lat, 8, base), P(R, sb, lat, 8, base), 0.5); B.beam(mat('steelGreen'), P(R, sa, lat, -0.3, base), P(R, sb, lat, -0.3, base), 0.6); B.beam(mat('steelGreen'), P(R, sa, lat, -0.3, base), P(R, sa, lat, 8, base), 0.3); B.beam(mat('steelGreen'), P(R, i % 2 ? sa : sb, lat, -0.3, base), P(R, i % 2 ? sb : sa, lat, 8, base), 0.32); } }
      for (let i = 0; i <= 6; i++) { const s = a + (b - a) * i / 6; B.beam(mat('steelGreen'), P(R, s, -6.2, 8, base), P(R, s, 6.2, 8, base), 0.25); }
    }
  }
  for (const lat of [-6.6, 6.6]) B.beam(mat('galv'), P(R, s0, lat, 0.4, base), P(R, s1, lat, 0.4, base), 0.06, 0.06);
  // landhoofden
  for (const s of [s0, s1]) { const p = P(R, s, 0, 0, base); B.box(mat('concrete'), p[0], y0 - 4.5, p[2], 5, 7, 15, R.heading(s)); }
}
function buildOverpass(W, ch, o, base, B, group) {
  const R = W.route, s = o.s, y = R.elev(s) + 7.4, yaw = R.heading(s);
  const deck = (l0, l1, ya, yb) => { const a = P(R, s, l0, 0, base), b = P(R, s, l1, 0, base); a[1] = ya; b[1] = yb; B.beam(mat('asphalt'), a, b, 0.25, 8.5); const ua = [...a], ub = [...b]; ua[1] -= 0.75; ub[1] -= 0.75; B.beam(mat('concrete'), ua, ub, 1.2, 9.2); for (const off of [-4.4, 4.4]) { const sa = P(R, s + off, l0, 0, base), sb = P(R, s + off, l1, 0, base); sa[1] = ya + 0.55; sb[1] = yb + 0.55; B.beam(mat('galv'), sa, sb, 0.08, 0.08); } };
  deck(-24, 24, y, y);
  for (const l of [-9, 9]) { const p = P(R, s, l, 0, base); B.box(mat('concrete'), p[0], (R.elev(s) - 1 + y - 0.9) / 2, p[2], 1.4, y - 0.9 - R.elev(s) + 1, 6, yaw); }
  for (const sd of [-1, 1]) {
    const cov = sd > 0 ? ch.covR : ch.covL; const end = Math.min(cov - 10, 160); const g = ch.sample(s, sd * end); if (!g) continue;
    deck(sd * 24, sd * end, y, g.y + 0.15);
    for (let l = 34; l < end; l += 14) { const pp = P(R, s, sd * l, 0, base); const k = (l - 24) / (end - 24), yy = y + (g.y + 0.15 - y) * k; const ground = ch.sample(s, sd * l); if (ground && yy - ground.y > 1) B.box(mat('concrete'), pp[0], (yy - 0.8 + ground.y) / 2, pp[2], 1.0, yy - 0.8 - ground.y, 5, yaw); }
    // weg verder over het terrein
    let prev = null; for (let l = end; l < cov - 5; l += 25) { const q = ch.sample(s, sd * l); if (!q) break; const pt = [q.x, q.y + 0.12, q.z]; if (prev) B.beam(mat('asphalt'), prev, pt, 0.2, 7.5); prev = pt; }
  }
}
function buildLevelCrossing(W, ch, lc, base, B, group) {
  const R = W.route, s = lc.s, yaw = R.heading(s), F = R.pos(s, 0, 0, {});
  const g = new THREE.Group(); g.position.set(F.x - base.x, F.y, F.z - base.z); g.rotation.y = yaw; group.add(g);
  // weg haaks op het spoor (lokale z = zijrichting)
  const road = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.2, 22), mat('asphalt')); road.position.y = -0.12; g.add(road);
  for (const sd of [-1, 1]) { let prev = null; for (let l = 11; l < 400; l += 20) { const q = ch.sample(s, sd * l); if (!q) break; const pt = [q.x, q.y + 0.12, q.z]; if (prev) B.beam(mat('asphalt'), prev, pt, 0.2, 6.5); prev = pt; } }
  const stripes = canvasTexture(128, 16, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#d9131c' : '#fff'; c.fillRect(i * 16, 0, 16, 16); } });
  const arms = [], lights = [];
  for (const sd of [1, -1]) {
    const px = sd * 4.3, pz = sd * -9.5;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.25, 0.28), mat('white')); post.position.set(px, 0.6, pz); g.add(post);
    const pv = new THREE.Group(); pv.position.set(px, 1.1, pz); g.add(pv);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.13, 0.09), new THREE.MeshStandardMaterial({ map: stripes })); arm.geometry.translate(-sd * 3.8, 0, 0); pv.add(arm); arms.push({ pv, sd });
    // Andreaskreuz + knipperlichten
    const ak = new THREE.Group(); ak.position.set(sd * 4.9, 2.4, pz - sd * 1.2); g.add(ak);
    const akm = new THREE.MeshStandardMaterial({ map: stripes }); for (const r of [0.62, -0.62]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 1.6), akm); b.rotation.x = r; ak.add(b); }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), mat('white')); pole.position.set(sd * 4.9, 1.3, pz - sd * 1.2); g.add(pole);
    const lm = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1000, emissiveIntensity: 0 }); const lt = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), lm); lt.position.set(sd * 4.75, 1.8, pz - sd * 1.2); g.add(lt); lights.push(lm);
  }
  const cars = []; const rnd = mulberry(Math.floor(s));
  for (const lane of [1, -1]) for (let i = 0; i < 3; i++) { const m = carMesh(rnd); m.rotation.y = lane > 0 ? 0 : Math.PI; g.add(m); cars.push({ m, lane, z: -lane * (25 + i * 120 + rnd() * 90), v: m.userData.vmax, vmax: m.userData.vmax, len: m.userData.len }); }
  return { s, g, arms, lights, cars, k: 0, cc: (R.countryAt && R.countryAt(s)) || 'DE', id: 'lc' + Math.round(s) };
}
const CARCOL = [0x1d1d1d, 0xe8e8e8, 0x8a1a1a, 0x24467a, 0x6b6e72, 0x2d6a3e, 0xd9b23a, 0x9aa4ad];
// 7.1: meerdere voertuigtypes (hatchback, sedan, stationwagen, bestelwagen, vrachtwagen, bus) met koplampen en achterlichten - geen merken
const VTYPES = [
  { w: 1.75, l: 3.9, h: 0.65, cab: [1.55, 0.55, 2.0, -0.35], p: 0.3 },
  { w: 1.82, l: 4.6, h: 0.62, cab: [1.6, 0.52, 2.2, -0.1], p: 0.25 },
  { w: 1.85, l: 4.8, h: 0.65, cab: [1.62, 0.55, 3.0, -0.5], p: 0.15 },
  { w: 2.0, l: 5.4, h: 1.9, cab: [1.9, 0.6, 0.9, 1.9], van: true, p: 0.15 },
  { w: 2.5, l: 9.5, h: 2.9, cab: [2.4, 1.3, 1.9, 3.6], truck: true, p: 0.1 },
  { w: 2.55, l: 12, h: 2.9, bus: true, p: 0.05 }];
const VMAT = {};
const vm = (k, f) => VMAT[k] || (VMAT[k] = f());
export function carMesh(rnd) {
  let r = rnd(), T = VTYPES[0]; for (const v of VTYPES) { if (r < v.p) { T = v; break; } r -= v.p; }
  const g = new THREE.Group(); const col = T.bus ? [0xf2f2f2, 0xd8c23a, 0x2a6fb5][Math.floor(rnd() * 3)] : CARCOL[Math.floor(rnd() * CARCOL.length)];
  const c = colorMat(col, 0.3, 0.6, { envMapIntensity: 1.2 }); const glass = mat('glassDark');
  const box = (m, w, h, l, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); o.position.set(x, y, z); g.add(o); return o; };
  const wr = T.truck || T.bus ? 0.5 : 0.33;
  if (T.bus) { box(c, T.w, T.h, T.l, 0, wr + T.h / 2 + 0.05, 0); for (const sd of [-1, 1]) box(glass, 0.04, 1.0, T.l - 1.5, sd * (T.w / 2 + 0.01), wr + 1.9, -0.2); box(glass, T.w - 0.2, 1.4, 0.04, 0, wr + 1.7, T.l / 2 + 0.01); }
  else if (T.truck) { box(colorMat(0xd9d9d9, 0.7), T.w, T.h, T.l - 2.4, 0, wr + T.h / 2 + 0.3, -1.2); box(c, T.w, 2.6, 2.2, 0, wr + 1.5, T.l / 2 - 1.1); box(glass, T.w - 0.2, 0.9, 0.04, 0, wr + 2.2, T.l / 2 + 0.01); }
  else { box(c, T.w, T.h, T.l, 0, wr + T.h / 2 - 0.05, 0); const [cw, ch, cl, cz] = T.cab; if (T.van) box(glass, cw, ch, 0.04, 0, wr + T.h - 0.45, T.l / 2 + 0.01); else box(glass, cw, ch, cl, 0, wr + T.h - 0.05 + ch / 2, cz); }
  const wheelG = vm('wg' + wr, () => new THREE.CylinderGeometry(wr, wr, 0.26, 12).rotateZ(Math.PI / 2));
  const ax = T.bus ? [T.l / 2 - 2.5, -T.l / 2 + 3] : T.truck ? [T.l / 2 - 1.3, -T.l / 2 + 2, -T.l / 2 + 3.3] : [T.l / 2 - 0.9, -T.l / 2 + 0.9];
  for (const z of ax) for (const x of [-T.w / 2 + 0.12, T.w / 2 - 0.12]) { const w = new THREE.Mesh(wheelG, mat('black')); w.position.set(x, wr, z); g.add(w); }
  const head = vm('head', () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 1.5 }));
  const tail = vm('tail', () => new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a10, emissiveIntensity: 1.2 }));
  const ly = wr + (T.truck ? 0.6 : 0.35);
  for (const sd of [-1, 1]) { box(head, 0.3, 0.12, 0.04, sd * (T.w / 2 - 0.3), ly, T.l / 2 + 0.02); box(tail, 0.3, 0.12, 0.04, sd * (T.w / 2 - 0.3), ly, -T.l / 2 - 0.02); }
  g.userData.len = T.l; g.userData.vmax = T.truck || T.bus ? 11 : 12 + rnd() * 4;
  return g;
}
export function updateCrossing(c, trains, dt, R, t) {
  let want = false;
  for (const tr of trains) { const d = tr.dir * (c.s - tr.sFront); if (d > -(tr.len + 20) && d < Math.max(700, Math.abs(tr.phys.v) * 32)) want = true; }
  c.k = clamp(c.k + (want ? 0.33 : -0.28) * dt, 0, 1);
  for (const a of c.arms) a.pv.rotation.z = -a.sd * Math.PI / 2 * (1 - clamp((c.k - 0.15) / 0.85, 0, 1));
  const on = want || c.k > 0.02; c.ring = want && c.k < 0.985; /* 9.0: bel/waarschuwingssignaal tijdens het sluiten (audio) */ c.lights.forEach((m, i) => m.emissiveIntensity = on && ((Math.floor(t * 1.6) + i) % 2) ? 4 : 0);
  for (const car of c.cars) {
    const vmax = car.vmax || 13, half = (car.len || 4.3) / 2, pz = car.lane * car.z;
    const dsl = -13 - pz - half; let tv = vmax; if (on && dsl > -1) tv = dsl > 0 ? Math.min(vmax, Math.sqrt(2 * 3 * Math.max(0, dsl - 1))) : 0;
    // volgen: afstand tot de voorligger op dezelfde rijstrook (7.1)
    let gap = 1e9; for (const o of c.cars) { if (o === car || o.lane !== car.lane) continue; const d = o.lane * o.z - pz; if (d > 0) gap = Math.min(gap, d - half - (o.len || 4.3) / 2); }
    if (gap < 1e8) tv = Math.min(tv, Math.sqrt(2 * 3 * Math.max(0, gap - 2.5)));
    car.v += clamp(tv - car.v, -6 * dt, 3 * dt); car.z += car.lane * car.v * dt;
    if (car.lane * car.z > 380) { let back = -380; for (const o of c.cars) if (o !== car && o.lane === car.lane) back = Math.min(back, o.lane * o.z - 15); car.z = car.lane * back; }
    car.m.position.set(car.lane * 1.7, 0.02, car.z);
  }
}
function buildYardContent(W, ch, y, base, B, group, dyn) {
  const R = W.route, rnd = mulberry(Math.floor(ch.s0) + 5);
  const lo = Math.max(y.s - y.length / 2 + 80, ch.s0), hi = Math.min(y.s + y.length / 2 - 80, ch.s1); if (hi <= lo) return;
  const cols = [0x6b3a2a, 0x3b4a5a, 0x8a5a2a, 0x2e5d3b, 0x7a7f86, 0x9a2a2a, 0x4a4a4a, 0xb7a06a];
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0); const L = []; const tmp = new THREE.Object3D(); const cc = new THREE.Color();
  for (let i = 0; i < y.tracks; i++) {
    const lat = y.side * (24 + i * 5);
    for (let s = lo + rnd() * 30; s < hi - 16; s += 16.5 + (rnd() < 0.2 ? 30 + rnd() * 60 : 0)) {
      if (rnd() < 0.25) continue; const p = R.pos(s + 8, lat, 0, {}); const yaw = R.heading(s + 8);
      const kind = y.kind === 'terminal' ? 'cont' : rnd() < 0.3 ? 'tank' : 'box';
      tmp.position.set(p.x - base.x, p.y + 0.95, p.z - base.z); tmp.rotation.set(0, yaw, 0); tmp.scale.set(15.5, kind === 'tank' ? 2.9 : 3.2, 2.9); tmp.updateMatrix(); cc.set(cols[Math.floor(rnd() * cols.length)]); L.push([tmp.matrix.clone(), cc.clone()]);
    }
  }
  if (L.length) { const im = new THREE.InstancedMesh(box, colorMat(0xffffff, 0.75, 0.2), L.length); L.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); }); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); }
  if (y.kind === 'depot' && Math.abs(y.s - (ch.s0 + ch.s1) / 2) < 260) { const p = R.pos(y.s, y.side * (24 + y.tracks * 2.5), 0, {}); B.box(mat('brick'), p.x - base.x, p.y + 4.5, p.z - base.z, 160, 10, y.tracks * 5 + 8, R.heading(y.s)); }
  if (y.kind === 'yard' && Math.abs(y.s - (ch.s0 + ch.s1) / 2) < 260) { const p = R.pos(y.s, y.side * (24 + y.tracks * 5 + 25), 0, {}); B.box(mat('concrete'), p.x - base.x, p.y + 12, p.z - base.z, 12, 24, 12, R.heading(y.s)); B.box(mat('glassDark'), p.x - base.x, p.y + 25, p.z - base.z, 16, 4, 16, R.heading(y.s)); }
}
function buildTurbine(p, group) {
  const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw + 1.2; group.add(g);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.6, 110, 16), colorMat(0xf2f3f4, 0.5)); tower.position.y = 55; g.add(tower);
  const nac = new THREE.Mesh(new THREE.BoxGeometry(9, 3.6, 3.6), colorMat(0xeeeeee, 0.5)); nac.position.set(1.5, 111, 0); g.add(nac);
  const rot = new THREE.Group(); rot.position.set(6.4, 111, 0); g.add(rot);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), colorMat(0xeeeeee, 0.4)); hub.scale.x = 1.4; rot.add(hub);
  const bl = new THREE.BoxGeometry(0.5, 52, 2.2); bl.translate(0, 26, 0); for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(bl, colorMat(0xf6f6f6, 0.45)); b.rotation.x = k * Math.PI * 2 / 3; rot.add(b); }
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), emissiveMat(0xff2010, 3)); red.position.set(1.5, 113.2, 0); g.add(red);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { rot, sp: 0.7 + Math.random() * 0.5, red };
}
// rivieren (globaal)
export function buildRivers(W, scene, anchor) {
  const out = [];
  for (const rv of W.route.rivers) {
    const pts = []; for (let i = 0; i < rv.P.length - 1; i++) { const a = rv.P[i], b = rv.P[i + 1]; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 60); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } pts.push(rv.P[rv.P.length - 1]);
    const bx = pts[0][0], bz = pts[0][1]; const pos = [], idx = [], uv = [];
    pts.forEach((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)]; let dx = q[0] - o[0], dz = q[1] - o[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const w = rv.width / 2 + 6; pos.push(p[0] - dz * w - bx, rv.level, p[1] + dx * w - bz, p[0] + dz * w - bx, rv.level, p[1] - dx * w - bz); uv.push(0, i * 0.3, 1, i * 0.3); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, mat('water')); m.receiveShadow = true; scene.add(m); anchor(m, bx, bz); out.push(m);
  }
  return out;
}

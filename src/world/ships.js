// 9.0 Levend Europa: binnenvaart. Schepen varen uitsluitend over echte OSM-waterlopen (klasse river/canal, Overture)
// op plaatsen waar het landgebruiksraster aan beide kanten van de as water toont (≥ ±40 m breed: Rijn, Main, Maas, Elbe,
// grote kanalen). Kleine rivieren en beken krijgen geen schepen. Snelheid 10–18 km/h; aan het einde van een vaarweg keert het schip.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry } from '../core/util.js';
import { LC } from './landcover.js';

export const SHIP = { halfWidth: 20, step: 40, minLane: 500 };

// Pure functie: welke stukken van een polylijn liggen in breed water? isWater(x,z) → bool. Geeft vaarbanen [{pts:[[x,z]..], len}].
export function wideLanes(P, isWater, o = SHIP) {
  const S = []; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue; const n = Math.max(1, Math.ceil(L / o.step));
    for (let k = 0; k < n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, nx = -(bz - az) / L, nz = (bx - ax) / L;
      S.push([x, z, isWater(x, z) && isWater(x + nx * o.halfWidth, z + nz * o.halfWidth) && isWater(x - nx * o.halfWidth, z - nz * o.halfWidth)]); } }
  if (P.length) { const q = P[P.length - 1]; S.push([q[0], q[1], S.length ? S[S.length - 1][2] : false]); }
  const lanes = []; let cur = null;
  const close = () => { if (cur && cur.length > 1) { let len = 0; for (let i = 1; i < cur.length; i++) len += Math.hypot(cur[i][0] - cur[i - 1][0], cur[i][1] - cur[i - 1][1]); if (len >= o.minLane) lanes.push({ pts: cur, len }); } cur = null; };
  for (const s of S) { if (s[2]) (cur || (cur = [])).push([s[0], s[1]]); else close(); } close();
  return lanes;
}
// positie en richting op afstand d langs een vaarbaan
export function laneAt(L, d, out = {}) {
  d = Math.max(0, Math.min(L.len, d)); let acc = 0; const p = L.pts;
  for (let i = 1; i < p.length; i++) { const sl = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (acc + sl >= d || i === p.length - 1) { const t = sl ? Math.min(1, (d - acc) / sl) : 0;
    out.x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t; out.z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t; out.h = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]); return out; } acc += sl; }
  out.x = p[0][0]; out.z = p[0][1]; out.h = 0; return out;
}

// ---------- scheepsmodellen (procedureel, gedeelde geometrie, vertexkleuren) ----------
const C = new THREE.Color();
function part(list, g, col, x = 0, y = 0, z = 0) { g.translate(x, y, z); const n = g.attributes.position.count, c = new Float32Array(n * 3); C.set(col); for (let i = 0; i < n; i++) { c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); list.push(g.index ? g.toNonIndexed() : g); }
function hull(len, wid, depth) { // romp met spitse boeg (lokaal: +x = vooruit), onderkant onder de waterlijn
  const s = new THREE.Shape(); const b = len / 2, bow = Math.min(9, len * 0.09);
  s.moveTo(-b, -wid / 2); s.lineTo(b - bow, -wid / 2); s.quadraticCurveTo(b, -wid / 2, b, 0); s.quadraticCurveTo(b, wid / 2, b - bow, wid / 2); s.lineTo(-b + 1.5, wid / 2); s.quadraticCurveTo(-b, wid / 2, -b, wid / 2 - 1.5); s.lineTo(-b, -wid / 2 + 1.5); s.quadraticCurveTo(-b, -wid / 2, -b + 1.5, -wid / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return g; }
const MODELS = {};
function model(kind) {
  if (MODELS[kind]) return MODELS[kind]; const L = [], len = kind === 'push' ? 76 : kind === 'tanker' ? 110 : 105, wid = 11.4, rnd = mulberry(kind.length * 977);
  part(L, hull(len, wid, 4.4), kind === 'tanker' ? '#7a1f1a' : '#1d2a3a', 0, -2.6, 0); // romp (2,6 m diepgang)
  part(L, new THREE.BoxGeometry(len - 2, 0.25, wid - 0.4), '#2c2f33', 0, 1.9, 0); // dekrand
  part(L, new THREE.BoxGeometry(len * 0.98, 0.12, 0.25), '#e8e4da', 0, 1.0, wid / 2 - 0.05); part(L, new THREE.BoxGeometry(len * 0.98, 0.12, 0.25), '#e8e4da', 0, 1.0, -wid / 2 + 0.05); // witte waterlijnstreep
  const hx = -len / 2 + 7; // stuurhuis + woning achteraan
  part(L, new THREE.BoxGeometry(11, 2.6, wid - 1.2), '#f1efe8', hx, 3.2, 0); part(L, new THREE.BoxGeometry(4.2, 2.4, 5), '#f6f4ee', hx + 1.5, 5.7, 0);
  part(L, new THREE.BoxGeometry(4.3, 0.9, 5.1), '#24303a', hx + 1.5, 6.1, 0); /* ramen */ part(L, new THREE.BoxGeometry(4.6, 0.15, 5.4), '#3a3f44', hx + 1.5, 7.0, 0);
  part(L, new THREE.CylinderGeometry(0.06, 0.06, 3, 6), '#cccccc', hx + 1.5, 8.5, 0); part(L, new THREE.BoxGeometry(1.2, 0.8, 1.6), '#1f4a8a', hx - 4, 5.0, 2.5); // mast, auto op het dek
  if (kind === 'barge' || kind === 'push') { const n = Math.floor((len - 22) / 7.5); for (let i = 0; i < n; i++) part(L, new THREE.BoxGeometry(7.0, 0.9, wid - 2.2), i % 2 ? '#5b6a72' : '#55636b', -len / 2 + 15 + i * 7.5 + 3.7, 2.4, 0); } // luiken
  if (kind === 'container') { const cols = ['#b5332a', '#1f5fa8', '#2f8a4c', '#d8a21c', '#7d7f83', '#e4e0d6', '#8a3d8f']; for (let x = -len / 2 + 15; x < len / 2 - 12; x += 6.25) for (let r = 0; r < 4; r++) for (let h = 0; h < 2 + (rnd() < 0.5 ? 1 : 0); h++) part(L, new THREE.BoxGeometry(6.0, 2.5, 2.4), cols[Math.floor(rnd() * cols.length)], x + 3, 3.2 + h * 2.55, -3.75 + r * 2.5); }
  if (kind === 'tanker') { part(L, new THREE.BoxGeometry(len - 26, 0.6, wid - 3), '#9a2a22', 4, 2.3, 0); for (let x = -len / 2 + 18; x < len / 2 - 12; x += 3) part(L, new THREE.CylinderGeometry(0.15, 0.15, wid - 4, 6).rotateX(Math.PI / 2), '#d9d6cf', x, 2.9, 0); part(L, new THREE.BoxGeometry(len - 30, 0.25, 0.25), '#d9d6cf', 4, 3.1, 1.2); }
  const g = mergeGeometries(L, false); L.forEach(x => x.dispose()); g.computeVertexNormals(); g.computeBoundingSphere(); g.userData.shared = true; // gedeeld tussen chunks: niet vrijgeven
  return (MODELS[kind] = { g, len });
}
let MAT = null;
const KINDS = ['barge', 'barge', 'container', 'tanker', 'push'];

// Per chunk: kandidaat-polylijnen (chunk-onafhankelijke wereldcoördinaten) → vaarbanen → schepen in de groep.
export function spawnShips(W, ch, group, dyn, lines) {
  const lc = W.lc, T = W.terrain; if (!lc || !lines.length) return 0;
  const R = W.route; const isWater = (x, z) => { if (lc.at(x, z) !== LC.water) return false; const nr = R.nearest(x, z, 8); return !nr || Math.abs(nr.lat) > (T.corridorHalf?.(nr.s, Math.sign(nr.lat) || 1) ?? 20) + 25; }; const rnd = mulberry((ch.i + 1) * 7919); let n = 0; // isWater: niet in de spoorcorridor (daar is geen wateroppervlak)
  MAT = MAT || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15 });
  for (const P of lines) for (const lane of wideLanes(P, isWater)) {
    const cnt = Math.min(3, Math.floor(lane.len / 1800) + (rnd() < 0.55 ? 1 : 0));
    for (let k = 0; k < cnt; k++) {
      const M = model(KINDS[Math.floor(rnd() * KINDS.length)]); if (M.len > lane.len * 0.6) continue;
      const mesh = new THREE.Mesh(M.g, MAT); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'ship'; group.add(mesh);
      const S = { mesh, lane, d: M.len / 2 + rnd() * (lane.len - M.len), dir: rnd() < 0.5 ? 1 : -1, v: 2.8 + rnd() * 2.2, half: M.len / 2, wait: 0, bx: ch.bx, bz: ch.bz, T, o: {} };
      updateShip(S, 0); dyn.ships = dyn.ships || []; dyn.ships.push(S); n++;
    }
  }
  return n;
}
export function updateShip(S, dt) {
  if (S.wait > 0) { S.wait -= dt; if (S.wait <= 0) S.dir = -S.dir; } else { S.d += S.dir * S.v * dt; if (S.d > S.lane.len - S.half || S.d < S.half) { S.d = Math.max(S.half, Math.min(S.lane.len - S.half, S.d)); S.wait = 40; } }
  const o = laneAt(S.lane, S.d, S.o), y = S.T ? S.T.natural(o.x, o.z, S.T.near(o.x, o.z)) - 0.55 : 0;
  S.mesh.position.set(o.x - S.bx, Number.isFinite(y) ? y : 0, o.z - S.bz); S.mesh.rotation.y = -o.h + (S.dir < 0 ? Math.PI : 0);
}

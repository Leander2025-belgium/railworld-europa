// 9.3 Reality World Engine 3.0 – straatmeubilair en bomen (instanced, echte geometrie).
// Bron van posities: OSM/Overture-infrastructuur (banken, afvalbakken, fietsenrekken, bushaltes, verkeerslichten,
// lantaarns, paaltjes, brievenbussen, fonteinen, kunstwerken, infoborden, voorrangsborden, laadpalen) en OSM-bomen.
// Lantaarns ook procedureel langs straten waar OSM geen lantaarns kent (gemarkeerd als benadering in LIMITATIONS).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cityAssets } from './cityAssets.js';
import { CAR_ROADS, SIDEWALK, CELL } from './cityData.js';
import { nearestRoadIn } from './streets.js';

let F = null;
const B = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return g; };
const C = (r0, r1, h, n = 10, x = 0, y = 0, z = 0) => { const g = new THREE.CylinderGeometry(r0, r1, h, n); g.translate(x, y + h / 2, z); return g; };
const M = (L) => { const g = mergeGeometries(L.map(g => g.index ? g.toNonIndexed() : g)); g.userData.shared = true; return g; };
function lib() {
  if (F) return F; const A = cityAssets(); F = {};
  const paint = (c, r = 0.5, m = 0.3) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  F.m = { pole: paint(0x2f3438, 0.45, 0.6), green: paint(0x1f3a2e, 0.5, 0.4), wood: new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.8 }), bin: paint(0x3b4046, 0.6, 0.3), red: paint(0xb3261e, 0.45, 0.2), white: paint(0xf2f2ee, 0.5, 0.1), blue: paint(0x1d4fa3, 0.4, 0.1), yellow: paint(0xf0c419, 0.45, 0.1), glass: A.balcGlass, stone: A.curb, bronze: paint(0x6c5a3a, 0.35, 0.85) };
  A.lampHead ||= new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.3 }); F.m.head = A.lampHead;
  F.sigMat = { r: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2010, emissiveIntensity: 2.2 }), a: new THREE.MeshStandardMaterial({ color: 0x302000, emissive: 0xffa000, emissiveIntensity: 0 }), g: new THREE.MeshStandardMaterial({ color: 0x002000, emissive: 0x20ff60, emissiveIntensity: 0 }) };
  // modellen: [[geometrie, materiaal], ...]
  F.lamp = [[M([C(0.08, 0.11, 6.2), B(0.06, 0.06, 1.1, 0, 6.05, 0.5)]), F.m.pole], [M([B(0.34, 0.1, 0.55, 0, 5.98, 1.0)]), F.m.pole], [M([B(0.28, 0.03, 0.46, 0, 5.95, 1.0)]), F.m.head]];
  F.lampClassic = [[M([C(0.07, 0.12, 4.2), C(0.14, 0.16, 0.5)]), F.m.green], [M([C(0.18, 0.12, 0.55, 8, 0, 4.2, 0), C(0.24, 0.05, 0.2, 8, 0, 4.75, 0)]), F.m.green], [M([C(0.13, 0.1, 0.45, 8, 0, 4.25, 0)]), F.m.head]];
  F.bench = [[M([B(1.8, 0.05, 0.12, 0, 0.44, -0.16), B(1.8, 0.05, 0.12, 0, 0.44, 0), B(1.8, 0.05, 0.12, 0, 0.44, 0.16), B(1.8, 0.12, 0.04, 0, 0.62, -0.24), B(1.8, 0.12, 0.04, 0, 0.78, -0.27)]), F.m.wood], [M([B(0.06, 0.44, 0.5, -0.75), B(0.06, 0.44, 0.5, 0.75), B(0.05, 0.42, 0.05, -0.75, 0.44, -0.25), B(0.05, 0.42, 0.05, 0.75, 0.44, -0.25)]), F.m.pole]];
  F.bin = [[M([C(0.24, 0.22, 0.9, 12)]), F.m.bin], [M([C(0.26, 0.26, 0.06, 12, 0, 0.9, 0)]), F.m.pole]];
  F.rack = [[M([0, 1, 2, 3, 4].map(i => M([B(0.04, 0.75, 0.04, -0.3, 0, (i - 2) * 0.8), B(0.04, 0.75, 0.04, 0.3, 0, (i - 2) * 0.8), B(0.64, 0.04, 0.04, 0, 0.75, (i - 2) * 0.8)]))), F.m.pole]];
  F.bollard = [[M([C(0.07, 0.08, 0.95, 8)]), F.m.pole], [M([C(0.075, 0.075, 0.06, 8, 0, 0.8, 0)]), F.m.white]];
  F.postbox = [[M([B(0.42, 1.05, 0.36, 0, 0.0, 0), B(0.46, 0.05, 0.4, 0, 1.05, 0)]), F.m.red]];
  F.hydrant = [[M([C(0.1, 0.12, 0.7, 8), C(0.13, 0.13, 0.08, 8, 0, 0.6, 0)]), F.m.red]];
  F.charger = [[M([B(0.45, 1.5, 0.3)]), F.m.white], [M([B(0.3, 0.25, 0.02, 0, 1.05, 0.16)]), F.m.blue]];
  F.info = [[M([B(0.08, 2.2, 0.08, -0.5), B(0.08, 2.2, 0.08, 0.5)]), F.m.pole], [M([B(1.1, 1.3, 0.06, 0, 0.9, 0)]), F.m.blue]];
  F.giveway = [[M([C(0.035, 0.035, 2.4, 6)]), F.m.pole], [M([(() => { const s = new THREE.Shape(); s.moveTo(-0.45, 0.39); s.lineTo(0.45, 0.39); s.lineTo(0, -0.39); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }); g.translate(0, 2.25, 0.04); return g; })()]), F.m.white]];
  F.signal = [[M([C(0.06, 0.07, 3.0, 8), B(0.32, 0.95, 0.22, 0, 2.2, 0.12)]), F.m.pole], [M([C(0.09, 0.09, 0.03, 10, 0, 0, 0).rotateX(Math.PI / 2).translate(0, 2.98, 0.24)]), F.sigMat.r], [M([C(0.09, 0.09, 0.03, 10).rotateX(Math.PI / 2).translate(0, 2.68, 0.24)]), F.sigMat.a], [M([C(0.09, 0.09, 0.03, 10).rotateX(Math.PI / 2).translate(0, 2.38, 0.24)]), F.sigMat.g]];
  F.shelter = [[M([B(0.08, 2.5, 0.08, -1.9, 0, -0.6), B(0.08, 2.5, 0.08, 1.9, 0, -0.6), B(0.08, 2.5, 0.08, -1.9, 0, 0.6), B(0.08, 2.5, 0.08, 1.9, 0, 0.6), B(4.1, 0.12, 1.6, 0, 2.5, 0), B(3.0, 0.06, 0.35, 0, 0.45, -0.45), C(0.04, 0.04, 2.8, 6, 2.6, 0, 0.75)]), F.m.pole], [M([B(3.8, 2.1, 0.02, 0, 0.3, -0.62), B(0.02, 2.1, 1.1, -1.92, 0.3, -0.05)]), F.m.glass], [M([B(0.5, 0.5, 0.03, 2.6, 2.4, 0.75)]), F.m.white]];
  F.fountain = [[M([C(2.2, 2.3, 0.5, 24), C(0.35, 0.45, 1.4, 12)]), F.m.stone]];
  F.art = [[M([B(1.0, 1.0, 1.0)]), F.m.stone], [M([C(0.05, 0.3, 2.2, 7, 0, 1.0, 0)]), F.m.bronze]];
  F.planter = [[M([B(1.4, 0.55, 1.4)]), F.m.stone]];
  return F;
}
export const LAMP_HEAD = () => lib().m.head;
// per cel: lijst plaatsingen [{t:'bench', x, y, z, yaw}] → instanced meshes in acc
export function buildFurniture(acc, city, cell, ctx, lod) {
  if (lod) return 0; const L = lib(); const H = ctx.H; const items = []; const put = (t, x, z, yaw = 0) => { if (ctx.inCorridor(x, z, 1.5) || ctx.inBuilding(x, z)) return; items.push({ t, x, z, yaw }); };
  const face = (x, z) => { const r = nearestRoadIn(city, x, z, 25); return r ? Math.atan2(r.x - x, r.z - z) : 0; };
  for (const o of cell.i) { if (o.line) continue; const c = o.c;
    if (c === 'bench') put('bench', o.x, o.z, face(o.x, o.z)); else if (c === 'waste_basket') put('bin', o.x, o.z); else if (c === 'bicycle_parking') put('rack', o.x, o.z, face(o.x, o.z));
    else if (c === 'bus_stop') { const r = nearestRoadIn(city, o.x, o.z, 20); if (r) { const sg = Math.sign((o.x - r.x) * -r.tz + (o.z - r.z) * r.tx) || 1, off = r.r.w / 2 + (SIDEWALK[r.r.cls] || 2) * 0.7; put('shelter', r.x - r.tz * sg * off, r.z + r.tx * sg * off, Math.atan2(r.tz * sg, -r.tx * sg)); } }
    else if (c === 'bollard') put('bollard', o.x, o.z); else if (c === 'post_box') put('postbox', o.x, o.z, face(o.x, o.z)); else if (c === 'fire_hydrant') put('hydrant', o.x, o.z);
    else if (c === 'charging_station') put('charger', o.x, o.z, face(o.x, o.z)); else if (c === 'information') put('info', o.x, o.z, face(o.x, o.z)); else if (c === 'fountain') put('fountain', o.x, o.z); else if (c === 'artwork') put('art', o.x, o.z);
    else if (c === 'give_way') { const r = nearestRoadIn(city, o.x, o.z, 12); if (r) put('giveway', r.x - r.tz * (r.r.w / 2 + 0.6), r.z + r.tx * (r.r.w / 2 + 0.6), Math.atan2(r.tx, r.tz)); }
    else if (c === 'traffic_signals') { const r = nearestRoadIn(city, o.x, o.z, 14); if (r) for (const sg of [1, -1]) { const off = r.r.w / 2 + 0.5; put('signal', r.x - r.tz * sg * off + r.tx * sg * 3, r.z + r.tx * sg * off + r.tz * sg * 3, Math.atan2(-r.tx * sg, -r.tz * sg)); } }
    else if (c === 'street_lamp') put('lampClassic', o.x, o.z);
  }
  // procedurele lantaarns langs autowegen (elke ~30 m, afwisselend links/rechts op het voetpad), 's nachts verlicht
  for (const r of cell.r) { if (r.t !== 'road' || !CAR_ROADS.has(r.cls) || r.cls === 'service' || r.tunnel) continue; const sw = SIDEWALK[r.cls] || 1.2, step = /primary|secondary/.test(r.cls) ? 28 : 34; let s = (r.id * 7) % step, k = 0;
    for (let i = 0; i + 1 < r.P.length; i++) { const [ax, az] = r.P[i], [bx, bz] = r.P[i + 1], Lg = Math.hypot(bx - ax, bz - az); if (Lg < 0.1) continue; const tx = (bx - ax) / Lg, tz = (bz - az) / Lg;
      for (; s < Lg; s += step, k++) { const sg = k % 2 ? 1 : -1, off = r.w / 2 + sw - 0.45; const x = ax + tx * s - tz * sg * off, z = az + tz * s + tx * sg * off; put(ctx.oldTown(x, z) ? 'lampClassic' : 'lamp', x, z, Math.atan2(tz * sg, -tx * sg)); } s -= Lg; } }
  // bundelen per type
  const by = new Map(); for (const it of items) { (by.get(it.t) || by.set(it.t, []).get(it.t)).push(it); }
  for (const [t, list] of by) { const parts = L[t]; for (let p = 0; p < parts.length; p++) { const [geo, mat] = parts[p]; for (const it of list) { const y = H(it.x, it.z) + (t === 'shelter' || t === 'bench' || t === 'bin' || t === 'rack' ? 0.25 : 0.2); const c = Math.cos(it.yaw), s = Math.sin(it.yaw);
    acc.putM('f' + t + p, geo, mat, [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, it.x, y, it.z, 1]); } } }
  return items.length;
}
// bomen: OSM-bomen en bomenrijen; soort per locatie (zeedijk: geen bomen op het strand, parken: gemengd)
const SP = ['chestnut', 'beech', 'oak', 'birch', 'poplar', 'willow', 'fruit'];
export function cityTrees(cell, ctx) {
  const out = []; for (const t of cell.t) { if (ctx.inCorridor(t.x, t.z, 3) || ctx.inBuilding(t.x, t.z)) continue; const h = (Math.imul((t.x * 13 | 0) ^ (t.z * 7 | 0), 2654435761) >>> 0) / 4294967296;
    out.push({ kind: t.row ? (h < 0.6 ? 'chestnut' : 'poplar') : SP[Math.floor(h * SP.length)], v: Math.floor(h * 3) % 3, x: t.x, y: ctx.H(t.x, t.z), z: t.z, rot: h * 6.28, scale: 0.75 + h * 0.4, sy: 1, col: [0.9 + h * 0.1, 0.95, 0.9] }); }
  return out;
}
export function setSignals(t) { if (!F) return; const ph = (t % 40) / 40; F.sigMat.r.emissiveIntensity = ph < 0.5 ? 2.2 : 0; F.sigMat.a.emissiveIntensity = ph >= 0.5 && ph < 0.58 ? 2.2 : 0; F.sigMat.g.emissiveIntensity = ph >= 0.58 ? 2.2 : 0; }
export { CELL };

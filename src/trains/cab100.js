// 10.0 Train Experience 5.0: stuurcabine-upgrade bovenop cab.js / cabVariants.js / cab98.js.
// - Blender-kit (tools/blender/cab100.py, eigen werk CC0): ergonomische machinistenstoel op schuifrails, plafondpaneel met spots,
//   ventilatieroosters en luidspreker, gestoffeerde lessenaarrand met stiknaad
// - daglicht in de cabine: wanden, plafond en lessenaar krijgen overdag een zachte terugkaatsing van het licht door de voorruit
//   (eigen kopieën van de materialen, verlichte/nachtgestuurde materialen blijven ongemoeid); 's nachts valt dit volledig weg
// Alle bediening blijft ongewijzigd. Zonder kit (laadfout, tests zonder browser) blijft de 9.8-cabine zoals ze was.
import * as THREE from 'three';
import { makeGLTFLoader } from '../rendering/gltf.js';

export const CAB_KIT_URL = 'assets/models/cab/cab100.glb';
export const CABKIT = { ready: false, geo: {} };
let pending = null;
export function loadCabKit(url = CAB_KIT_URL) {
  if (pending) return pending;
  if (typeof window === 'undefined') return (pending = Promise.resolve(false));
  pending = new Promise((res) => makeGLTFLoader().load(url, (gl) => {
    gl.scene.traverse(o => { if (o.isMesh) { o.geometry.userData.shared = true; CABKIT.geo[o.name] = o.geometry; } });
    CABKIT.ready = ['cab_seat_fab', 'cab_seat_shell', 'cab_ceil', 'cab_ceil_light', 'cab_edge'].every(k => CABKIT.geo[k]); res(CABKIT.ready);
  }, undefined, () => res(false)));
  return pending;
}
const SEATCOL = { BE: 0x2b3a55, NL: 0x2a3550, FR: 0x3a2a2e, DE: 0x2a3240 };
export function buildCab100(cab, o) {
  const { ex, ey, ez, CW } = o, S = cab.shell, g = cab.group; const out = { mats: [] };
  if (CABKIT.ready) {
    const K = CABKIT.geo, cc = cab.type === 'tgv' ? 'FR' : (cab.spec.country || 'DE');
    const mk = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.name = 'cab100'; parent.add(m); return m; };
    const fab = new THREE.MeshStandardMaterial({ vertexColors: true, color: SEATCOL[cc] || 0x2a3240, roughness: 0.92 }), shell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.08 });
    const lamp = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xfff2dc, emissiveIntensity: 0.6, roughness: 0.4 }); out.lamp = lamp;
    if (cab.seat) { for (const c of cab.seat.children) if (c.geometry?.type === 'BoxGeometry') c.visible = false; mk(K.cab_seat_fab, fab, 0, 0, 0, 1, 1, 1, cab.seat); mk(K.cab_seat_shell, shell, 0, 0, 0, 1, 1, 1, cab.seat); }
    const top = S ? S.top : ey + 0.76, xb = ex - 1.25, xf = S ? S.x0 : ex + 1.3; const len = Math.max(0.6, xf - xb - 0.15);
    const cp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }); out.ceil = cp; out.mats.push({ m: cp, k: 0.42 });
    mk(K.cab_ceil, cp, (xb + xf) / 2 - 0.05, top - 0.008, 0, len, 1, CW - 0.06); mk(K.cab_ceil_light, lamp, (xb + xf) / 2 - 0.05, top - 0.008, 0, len, 1, CW - 0.06);
    mk(K.cab_edge, shell, ex + 0.215, ey - 0.585, 0, 1, 1, CW - 0.16);
    out.kit = true;
  }
  // daglichtterugkaatsing: eigen kopie van elk mat oppervlak (niet de schermen, ruiten, lampen of de door cab98 gestuurde lessenaar)
  const skip = new Set([cab.panel98, ...(cab.night98 || []).map(L => L.m)].filter(Boolean)); const clones = new Map();
  g.traverse(m => { const mt = m.material; if (!m.isMesh || !mt?.isMeshStandardMaterial || m.name === 'cab100' || mt.transparent || mt.map?.isCanvasTexture || skip.has(mt)) return;
    if (mt.emissive && mt.emissive.getHex() !== 0) return; if (m.userData.ctl && mt.emissiveIntensity > 0) return;
    let c = clones.get(mt); if (!c) { c = mt.clone(); clones.set(mt, c); const L = c.color.r * 0.3 + c.color.g * 0.59 + c.color.b * 0.11; out.mats.push({ m: c, k: L > 0.4 ? 0.30 : 0.16 }); } m.material = c; });
  for (const e of out.mats) { e.base = e.m.color.clone(); e.m.emissive = new THREE.Color(0); }
  cab.cab100 = out; return out;
}
// overdag: emissief = basiskleur × k × daglicht; 's nachts 0 (lampen volgen cabinelicht)
export function nightCab100(cab, dark, dim, cabLight) {
  const o = cab.cab100; if (!o) return; const day = Math.max(0, 1 - dark * 1.15);
  if (Math.abs(day - (o._d ?? -1)) > 0.01) { o._d = day; for (const e of o.mats) e.m.emissive.copy(e.base).multiplyScalar(e.k * day); }
  if (o.lamp) o.lamp.emissiveIntensity = cabLight ? 1.6 : 0.15 + 0.35 * day;
}

// 10.0 Train Experience 5.0: interieurkit uit Blender (tools/blender/interior100.py, eigen werk CC0).
// Stoelen per klasse (regionaal, IC/HST, eerste klasse) met kuip, naden, hoofdsteunhoes, klaptafel en armleuningen, plus
// bagagerek, plafondmodule met lichtlijnen en raamomlijsting. Per rijtuig geïnstantieerd (InstancedMesh per deel), zodat een
// rijtuig met 80 stoelen 2 draw calls voor de stoelen kost. Zonder kit (laadfout, tests zonder browser) blijven de bestaande
// procedurele interieurs ongewijzigd in gebruik.
import * as THREE from 'three';
import { makeGLTFLoader } from '../rendering/gltf.js';
import { pbrMaterial, boxUV } from './interiorPBR.js';

export const KIT_URL = 'assets/models/interior/interior100.glb';
export const KIT = { ready: false, geo: {}, failed: false };
let pending = null;
export function loadInteriorKit(url = KIT_URL) {
  if (pending) return pending;
  if (typeof window === 'undefined') return (pending = Promise.resolve(false));
  pending = new Promise((res) => makeGLTFLoader().load(url, (gl) => {
    gl.scene.traverse(o => { if (o.isMesh) { const g = o.geometry; g.userData.shared = true; KIT.geo[o.name] = g; } });
    for (const [k, g] of Object.entries(KIT.geo)) if (k.endsWith('_fab')) boxUV(g, 0.27);
    KIT.ready = ['seat_reg_fab', 'seat_reg_shell', 'seat_ic_fab', 'seat_ic_shell', 'seat_first_fab', 'seat_first_shell', 'rack_metal', 'ceil_panel', 'ceil_light'].every(k => KIT.geo[k]);
    res(KIT.ready);
  }, undefined, () => { KIT.failed = true; res(false); }));
  return pending;
}
export const kitReady = () => KIT.ready;

const MC = {};
const shellMat = () => MC.shell || (MC.shell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05, emissive: 0x0d0e10 }));
const metalMat = () => MC.metal || (MC.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85 }));
const glassMat = () => MC.glass || (MC.glass = new THREE.MeshStandardMaterial({ color: 0xcfe2ea, transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false }));
const lightMat = () => MC.light || (MC.light = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, emissive: 0xfff4e2, emissiveIntensity: 1.5, roughness: 0.4 }));
const ceilMat = () => MC.ceil || (MC.ceil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0x3a3a38, side: THREE.DoubleSide }));
// bekleding: gescande zitstof (Poly Haven, CC0) getint in de klassekleur; vertexkleur geeft naden/biezen
export function fabricMat(color, first = false) {
  const k = 'fab' + color + first; if (MC[k]) return MC[k];
  const c = new THREE.Color(color); const m = pbrMaterial('seatFabric', { color: c.getHex(), emissive: c.clone().multiplyScalar(0.10).getHex(), normalScale: first ? 0.9 : 1.4 });
  m.vertexColors = true; m.name = 'kit:fab'; return (MC[k] = m);
}
export function seatKind(type, cls) { if (cls === 1) return 'first'; return /^(ice|ic)/.test(type) || type === 'restaurant' ? 'ic' : 'reg'; }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
function instanced(geo, mat, list, tf) {
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((it, i) => { tf(it); im.setMatrixAt(i, _m); }); im.instanceMatrix.needsUpdate = true; im.receiveShadow = true; im.castShadow = false; im.name = 'kit:' + (geo.name || ''); return im;
}
// seats: [{ x, y, z, f, kind, color }] → per (soort, kleur) één bekleding- en één kuip-InstancedMesh
export function addKitSeats(group, seats) {
  if (!KIT.ready || !seats.length) return 0; const by = new Map();
  for (const s of seats) { const k = s.kind + '|' + s.color; if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
  const tf = (s) => { _q.setFromAxisAngle(_up, s.f > 0 ? 0 : Math.PI); _m.compose(_v.set(s.x, s.y, s.z), _q, _s.set(1, 1, s.w || 1)); };
  let n = 0; for (const [k, list] of by) { const kind = k.split('|')[0];
    group.add(instanced(KIT.geo[`seat_${kind}_fab`], fabricMat(list[0].color, kind === 'first'), list, tf));
    group.add(instanced(KIT.geo[`seat_${kind}_shell`], shellMat(), list, tf)); n += 2; }
  return n;
}
// bagagerekken (modules van 1 m) langs beide wanden: [{ x, y, z, side }] ; z = wandpositie
export function addKitRacks(group, racks) {
  if (!KIT.ready || !racks.length) return; const tf = (r) => { _q.setFromAxisAngle(_up, r.side > 0 ? 0 : Math.PI); _m.compose(_v.set(r.x, r.y, r.z), _q, _s.set(r.len || 1, 1, 1)); };
  group.add(instanced(KIT.geo.rack_metal, metalMat(), racks, tf)); if (KIT.geo.rack_glass) group.add(instanced(KIT.geo.rack_glass, glassMat(), racks, tf));
}
// plafond: modules van 1 m, breedte genormaliseerd (z = -1..1 → ±hw)
export function addKitCeiling(group, mods) {
  if (!KIT.ready || !mods.length) return; const tf = (c) => { _q.identity(); _m.compose(_v.set(c.x, c.y, 0), _q, _s.set(c.len || 1, 1, c.hw)); };
  group.add(instanced(KIT.geo.ceil_panel, ceilMat(), mods, tf)); group.add(instanced(KIT.geo.ceil_light, lightMat(), mods, tf));
}
// raamomlijstingen: [{ x, y, z, side, w, h }] (raam w × h, midden op x,y; wand bij z)
export function addKitFrames(group, frames) {
  if (!KIT.ready || !KIT.geo.win_frame || !frames.length) return; const tf = (fr) => { _q.setFromAxisAngle(_up, fr.side > 0 ? 0 : Math.PI); _m.compose(_v.set(fr.x, fr.y, fr.z), _q, _s.set(fr.w, fr.h, 1)); };
  group.add(instanced(KIT.geo.win_frame, shellMat(), frames, tf));
}
export function kitInfo() { return { ready: KIT.ready, failed: KIT.failed, parts: Object.keys(KIT.geo) }; }

// 9.6 Graphics 6.0: PBR-materialen voor treininterieurs met echte gescande texturen (CC0, Poly Haven; zie assets/pbr/manifest.json).
// Albedo, normal en ARM (R = AO, G = ruwheid, B = metaal) als gewone kaarten (map/normalMap/aoMap/roughnessMap/metalnessMap),
// zodat WebGL2 en WebGPU dezelfde standaardshaders gebruiken. UV's worden in objectruimte (meters) geprojecteerd: de textuur
// beweegt mee met de trein (geen wereldruimte-triplanair, dat zou "zwemmen" tijdens het rijden) en heeft de echte tegelmaat.
// Profielen zonder fototexturen (Laag/Batterij: scanState.res = 0) → dezelfde materialen zonder kaarten (procedurele terugval).
import * as THREE from 'three';
import { scanState } from '../rendering/scanned.js';

const ROOT = new URL('../../', import.meta.url); const loader = new THREE.TextureLoader();
const SETS = new Map(); export const IPBR = { loaded: [], failed: [] };
// tegelmaat (m) van de scan; uit het manifest (dimensionsMM) als dat er is
const DIM = { seatFabric: 0.27, floorLino: 2, leather: 0.3 };
function loadSet(name) {
  if (SETS.has(name)) return SETS.get(name); const res = scanState.res ? (scanState.res === '1k' || scanState.res === 1 ? '1k' : '2k') : null;
  if (!res) { SETS.set(name, null); return null; }
  const dimMM = scanState.manifest?.materials?.[name]?.dimensionsMM; const dim = dimMM ? dimMM[0] / 1000 : DIM[name];
  const mk = (k, srgb) => loader.load(new URL(`assets/pbr/${res}/${name}_${k}.jpg`, ROOT).href, () => { if (k === 'diff') IPBR.loaded.push(name + '@' + res); }, undefined, () => IPBR.failed.push(name + '_' + k));
  const set = { diff: mk('diff', true), nor: mk('nor', false), arm: mk('arm', false), dim, res };
  for (const [k, t] of Object.entries(set)) if (t?.isTexture) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = k === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.userData.shared = true; }
  SETS.set(name, set); return set;
}
// Materiaal met kaarten. opts: color (tint, vermenigvuldigd met de albedo), useDiff (albedo gebruiken; anders alleen reliëf/ruwheid),
// normalScale, roughness, metalness, emissive, emissiveIntensity
export function pbrMaterial(name, opts = {}) {
  const s = loadSet(name); const m = new THREE.MeshStandardMaterial({ color: opts.color ?? 0xffffff, roughness: opts.roughness ?? 1, metalness: opts.metalness ?? 0, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 1 });
  if (s) { if (opts.useDiff !== false) m.map = s.diff; m.normalMap = s.nor; m.normalScale.setScalar(opts.normalScale ?? 1); m.aoMap = s.arm; m.aoMapIntensity = opts.ao ?? 1; m.roughnessMap = s.arm; if (opts.metalness) m.metalnessMap = s.arm; }
  m.userData.ipbr = { name, tile: (s?.dim || DIM[name] || 1) * (opts.scale || 1), maps: !!s }; m.name = 'ipbr:' + name; return m;
}
// UV in objectruimte per vlak (box-projectie): u,v = positie / tegelmaat langs de twee assen loodrecht op de dominante normaalas
export function boxUV(geo, tile = 1) {
  const p = geo.attributes.position, n = geo.attributes.normal; if (!p || !n) return geo; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
// na Batch.build: alle meshes met een interieur-PBR-materiaal krijgen box-UV's in hun eigen ruimte
export function applyInteriorUV(group) { group.traverse(o => { const t = o.isMesh && o.material?.userData?.ipbr; if (t && !o.geometry.userData.shared) boxUV(o.geometry, t.tile); }); }
export function interiorPbrInfo() { return { loaded: [...IPBR.loaded], failed: [...IPBR.failed], res: scanState.res || 0 }; }

// 9.7 (P1, Landscape 5.0): gewassen in 3D op akkers langs het spoor – maïs (hoog, in rijen), graan (goudgeel, dicht),
// bieten/aardappelen (laag, in rijen). Het gewas volgt het echte perceel (OSM-landgebruik + perceelvariant) en de rijrichting
// van dat perceel; seizoen bepaalt hoogte en kleur (lente jong graan, zomer alles, herfst alleen maïs, winter niets).
// Rijsegmenten zijn verticale vlakken (6 m) met een eigen, procedureel getekende textuur (alpha-test) – geen externe assets.
import * as THREE from 'three';
import { LC } from './landcover.js';
import { WIND } from './vegetation.js';

const SEG = 6; // lengte van één rijsegment (m)
export const SEG_LEN = SEG;
export const CROPS = {
  maize: { h: 2.3, sp: 0.75, lat: 120, col: [0.34, 0.52, 0.2] },
  maizeDry: { h: 2.2, sp: 0.75, lat: 120, col: [0.62, 0.55, 0.32] },
  wheat: { h: 0.9, sp: 0.55, lat: 70, col: [0.78, 0.66, 0.36] },
  wheatYoung: { h: 0.35, sp: 0.5, lat: 45, col: [0.36, 0.56, 0.22] },
  beet: { h: 0.45, sp: 0.5, lat: 50, col: [0.3, 0.48, 0.2] },
};
// perceelvariant (k = v % 8, zelfde index als terrainCore.LCS.crop) + seizoen → gewas (null = kale grond / stoppels)
export function cropFor(v, season) {
  const k = ((v % 8) + 8) % 8;
  if (season === 'summer') return k === 0 || k === 4 ? 'wheat' : k === 1 || k === 3 ? 'maize' : k === 2 || k === 5 || k === 7 ? 'beet' : null;
  if (season === 'spring') return k === 0 || k === 4 ? 'wheatYoung' : null;
  if (season === 'autumn') return k === 3 ? 'maizeDry' : k === 1 ? 'maize' : null;
  return null;
}
// rijrichting van het perceel (zelfde hoek als de geschilderde rijen in de landgebruikshader)
export function rowDir(v) { const ang = ((v % 32) + 32) % 32 / 32 * Math.PI; return { nx: Math.cos(ang), nz: Math.sin(ang), dx: -Math.sin(ang), dz: Math.cos(ang) }; }

const TEX = new Map();
function cropTexture(kind) {
  if (TEX.has(kind)) return TEX.get(kind); if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = kind.startsWith('maize') ? 128 : 64; const g = cv.getContext('2d'); const W = cv.width, H = cv.height;
  let seed = kind.length * 977; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const C = CROPS[kind].col, rgb = (k, a = 1) => `rgba(${Math.round(255 * Math.min(1, C[0] * k))},${Math.round(255 * Math.min(1, C[1] * k))},${Math.round(255 * Math.min(1, C[2] * k))},${a})`;
  if (kind.startsWith('maize')) { // stengels met lange, overhangende bladeren en een pluim
    for (let i = 0; i < 9; i++) { const x = (i + 0.5) / 9 * W + (rnd() - 0.5) * 8; g.strokeStyle = rgb(0.85); g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, H); g.lineTo(x + (rnd() - 0.5) * 4, H * 0.12); g.stroke();
      for (let j = 0; j < 6; j++) { const y = H * (0.85 - j * 0.12), s = j % 2 ? 1 : -1, L = 14 + rnd() * 10; g.strokeStyle = rgb(0.8 + rnd() * 0.4); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * L * 0.7, y - 10, x + s * L, y + 6); g.stroke(); }
      g.strokeStyle = rgb(1.35); g.lineWidth = 1.5; for (let j = 0; j < 3; j++) { g.beginPath(); g.moveTo(x, H * 0.13); g.lineTo(x + (j - 1) * 5, H * 0.02); g.stroke(); } }
  } else if (kind.startsWith('wheat')) { // dichte halmen met aren
    for (let i = 0; i < 150; i++) { const x = rnd() * W, top = H * (0.12 + rnd() * 0.2); g.strokeStyle = rgb(0.75 + rnd() * 0.45); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, H); g.lineTo(x + (rnd() - 0.5) * 6, top); g.stroke();
      if (kind === 'wheat') { g.fillStyle = rgb(1.1 + rnd() * 0.2); g.beginPath(); g.ellipse(x + (rnd() - 0.5) * 3, top, 1.6, 4.5, 0, 0, Math.PI * 2); g.fill(); } }
  } else { // bieten/aardappelen: lage, ronde bladpollen
    for (let i = 0; i < 26; i++) { const x = (i + 0.5) / 26 * W; for (let j = 0; j < 7; j++) { g.fillStyle = rgb(0.7 + rnd() * 0.6); g.beginPath(); g.ellipse(x + (rnd() - 0.5) * 9, H * (0.35 + rnd() * 0.55), 4 + rnd() * 4, 3 + rnd() * 3, rnd() * 3, 0, Math.PI * 2); g.fill(); } }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; TEX.set(kind, t); return t;
}
const MATS = new Map(), GEO = new Map();
function cropMat(kind) {
  if (MATS.has(kind)) return MATS.get(kind); const map = cropTexture(kind);
  const m = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : new THREE.Color(...CROPS[kind].col), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }); m.name = 'crop_' + kind;
  m.userData.wind = kind.startsWith('maize') ? 2.2 : 3; m.userData.windCrop = true; // WebGPU (nodeMats): buiging vanaf de grond
  m.onBeforeCompile = (sh) => { sh.uniforms.uTime = WIND.time; sh.uniforms.uWind = WIND.strength;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]); float hgt = max(position.y, 0.0);
      float ph = uTime * 1.9 + ip.x * 0.11 + ip.z * 0.07; float bend = hgt * hgt * 0.06 * uWind * ${m.userData.wind.toFixed(1)};
      transformed.z += sin(ph) * bend + sin(ph * 2.7 + position.x * 1.3) * bend * 0.35;`); };
  m.customProgramCacheKey = () => 'crop'; MATS.set(kind, m); return m;
}
function cropGeo(kind) {
  if (GEO.has(kind)) return GEO.get(kind); const g = new THREE.PlaneGeometry(SEG, CROPS[kind].h, 6, 1); g.translate(0, CROPS[kind].h / 2, 0); g.userData.shared = true;
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * SEG / (kind.startsWith('maize') ? 3 : 2)); GEO.set(kind, g); return g;
}
// plaatst rijsegmenten in een chunk; geeft de InstancedMeshes terug
export function buildCrops(W, ch, group, opts) {
  const lc = W.lc; if (!lc || !opts.density || opts.season === 'winter') return []; const seen = new Set(), by = new Map(), tmp = new THREE.Object3D();
  const STEP = 3 / Math.sqrt(Math.min(1, opts.density)), maxLat = 120;
  for (let s = ch.s0; s < ch.s1; s += STEP) for (const side of [-1, 1]) for (let l = 9; l < maxLat; l += STEP) {
    const lat = side * l, p = ch.sample(s, lat); if (!p || !lc.has(p.wx, p.wz) || lc.at(p.wx, p.wz) !== LC.farmland) continue;
    const v = lc.variant(p.wx, p.wz), kind = cropFor(v, opts.season); if (!kind || l > CROPS[kind].lat) continue; const C = CROPS[kind], D = rowDir(v);
    const r0 = (p.wx * D.nx + p.wz * D.nz) / C.sp, t0 = Math.round((p.wx * D.dx + p.wz * D.dz) / SEG);
    for (let ri = Math.round(r0 - STEP / 2 / C.sp); ri <= Math.round(r0 + STEP / 2 / C.sp); ri++) {
      const key = v + ':' + ri + ':' + t0; if (seen.has(key)) continue; seen.add(key);
      const wx = D.nx * ri * C.sp + D.dx * t0 * SEG, wz = D.nz * ri * C.sp + D.dz * t0 * SEG; if (Math.abs(wx - p.wx) > 6 || Math.abs(wz - p.wz) > 6) continue;
      if (lc.at(wx, wz) !== LC.farmland || lc.variant(wx, wz) !== v) continue;
      // 10.0: de rij ligt tot 6 m naast het monsterpunt en is zelf SEG lang → controleer de echte, spoorzijdige laterale afstand
      // (anders liepen rijen tot over het spoorbed, o.a. Oostende–Brussel km 102–108)
      const rl = lat + (wx - p.wx) * Math.sin(p.yaw) + (wz - p.wz) * Math.cos(p.yaw), near = Math.sign(rl) * Math.max(0, Math.abs(rl) - SEG / 2 * Math.abs(D.dx * Math.sin(p.yaw) + D.dz * Math.cos(p.yaw)));
      if (Math.sign(rl) !== side || opts.blocked(wx, wz, s, near || side * 0.01, true)) continue;
      if (!by.has(kind)) by.set(kind, []); by.get(kind).push([wx - ch.bx, p.y - 0.05, wz - ch.bz, Math.atan2(-D.dz, D.dx), 0.9 + ((ri * 7 + t0 * 13) % 10) / 45]); } }
  const out = [];
  for (const [kind, L] of by) { const im = new THREE.InstancedMesh(cropGeo(kind), cropMat(kind), L.length); im.name = 'crops_' + kind;
    L.forEach(([x, y, z, yaw, sy], i) => { tmp.position.set(x, y, z); tmp.rotation.set(0, yaw, 0); tmp.scale.set(1, sy, 1); tmp.updateMatrix(); im.setMatrixAt(i, tmp.matrix); });
    im.castShadow = kind.startsWith('maize'); im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); out.push(im); }
  ch.cropCount = out.reduce((a, m) => a + m.count, 0); return out;
}

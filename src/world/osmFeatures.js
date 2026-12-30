// Echte omgeving uit OpenStreetMap (via Overture Maps, ODbL): gebouwvoetafdrukken met regionale gevel-/dakstijl,
// wegen als linten op het terrein, waterlopen/vlakken met wateroppervlak, en een scherpe landgebruiktextuur per chunk.
// Hoogtes, dakvormen en gevelmaterialen zijn – waar OSM ze niet geeft – afgeleid (gemarkeerd in LIMITATIONS.md).
import { applySurfaceFx } from '../weather/surfaceFx.js';
import * as THREE from 'three';
import { F32 } from '../core/f32buf.js';
import { spawnShips } from './ships.js';
import { applyTerrainDetail } from '../rendering/terrainDetail.js';
import { mulberry, clamp } from '../core/util.js';
import { getSet } from '../rendering/textures.js';
import { waterNormal } from '../rendering/water98.js';
import { WIND } from './vegetation.js';
import { scannedMaterial } from '../rendering/scanned.js';
import { freeAfterUpload, compactNormals } from '../rendering/gpuOnly.js';
import { lightVolumeGeometry, lightVolumeMaterial } from '../rendering/lightVolume.js'; // 10.0
import { spawnRoadTraffic, ROAD_CLASS } from './roadTraffic.js';
import { LC, regionOf } from './landcover.js';
import { regionAtS } from './continental.js';

// ---------------------------------------------------------------- gevels (canvas, 2 traveeën × 2 verdiepingen per tegel)
const STY = {
  flBrickRed: { wall: '#7e4433', mortar: '#b9ab98', brick: true, frame: '#f2efe8', roof: 'tileDark' },
  flBrickBrown: { wall: '#6a4a3a', mortar: '#a89a88', brick: true, frame: '#f2efe8', roof: 'tileRed' },
  flBrickYellow: { wall: '#a88c62', mortar: '#cfc3ad', brick: true, frame: '#ffffff', roof: 'tileRed' },
  flWhite: { wall: '#e9e5dc', brick: false, frame: '#3a3d40', roof: 'tileDark' },
  deClinker: { wall: '#7c3a2a', mortar: '#a99c8c', brick: true, frame: '#ffffff', roof: 'tileRed' },
  dePlaster: { wall: '#ddd6c6', brick: false, frame: '#ffffff', roof: 'tileDark' },
  dkYellow: { wall: '#c2a265', mortar: '#e0d6c0', brick: true, frame: '#ffffff', roof: 'tileRed' },
  dkWhite: { wall: '#f0ede4', brick: false, frame: '#ffffff', roof: 'tileBlack' },
  ardStone: { wall: '#7a746a', stone: true, frame: '#e9e6df', roof: 'slate' },
  alpChalet: { wall: '#eeeae0', wood: '#6e4526', brick: false, frame: '#5a3a22', roof: 'slate' },
  apt: { wall: '#d8d2c6', brick: false, frame: '#2e3236', roof: 'flat', apt: true },
  ind: { wall: '#9aa2a8', metal: true, roof: 'flat' },
  shed: { wall: '#5a4a3a', woodBoard: true, roof: 'tileDark', noWin: true },
  station: { wall: '#d8cfbd', stone: true, frame: '#3c3f42', roof: 'slate', tall: true },
};
const REGION_STY = {
  flanders: ['flBrickRed', 'flBrickRed', 'flBrickBrown', 'flBrickYellow', 'flWhite'],
  'germany-north': ['deClinker', 'deClinker', 'dePlaster', 'flBrickBrown'],
  denmark: ['dkYellow', 'dkYellow', 'dkWhite', 'deClinker'],
  ardennes: ['ardStone', 'dePlaster', 'ardStone', 'flWhite'],
  alpine: ['alpChalet', 'alpChalet', 'dePlaster'], 'alpine-low': ['alpChalet', 'dePlaster', 'dePlaster'],
};
const PITCH = { flanders: 46, 'germany-north': 42, denmark: 40, ardennes: 38, alpine: 24, 'alpine-low': 28 };
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function facade(name) {
  const S = STY[name], W = 256, H = 256, c = cv(W, H), g = c.getContext('2d'), e = cv(W, H), ge = e.getContext('2d'), r = mulberry(name.length * 97 + 3);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H); g.fillStyle = S.wall; g.fillRect(0, 0, W, H);
  if (S.brick) { const bh = 5, bw = 14; for (let y = 0; y < H; y += bh) { for (let x = -((y / bh) % 2) * bw / 2; x < W; x += bw) { const k = 0.85 + r() * 0.3; g.fillStyle = shade(S.wall, k); g.fillRect(x + 1, y + 1, bw - 1, bh - 1); } g.fillStyle = S.mortar; g.globalAlpha = 0.55; g.fillRect(0, y, W, 1); g.globalAlpha = 1; } }
  if (S.stone) for (let i = 0; i < 260; i++) { g.fillStyle = shade(S.wall, 0.75 + r() * 0.5); const w = 10 + r() * 18, h = 7 + r() * 9; g.fillRect(r() * W, r() * H, w, h); }
  if (S.metal) for (let x = 0; x < W; x += 8) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x, 0, 2, H); g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x + 3, 0, 2, H); }
  if (S.woodBoard) for (let x = 0; x < W; x += 12) { g.fillStyle = shade(S.wall, 0.8 + r() * 0.35); g.fillRect(x, 0, 11, H); }
  if (!S.brick && !S.stone && !S.metal && !S.woodBoard) for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.05})`; g.fillRect(r() * W, r() * H, 3, 3); }
  if (S.wood) { g.fillStyle = S.wood; g.fillRect(0, 0, W, H / 2); for (let x = 0; x < W; x += 10) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 1, H / 2); } } // houten bovenverdieping
  // ramen: tegel = 2 traveeën (128 px) × 2 verdiepingen (128 px)
  if (!S.noWin) for (let fy = 0; fy < 2; fy++) for (let bx = 0; bx < 2; bx++) {
    const x0 = bx * 128, y0 = fy * 128; const ground = fy === 1;
    if (S.metal) { if (fy === 0) { g.fillStyle = '#3c4a56'; g.fillRect(x0 + 10, y0 + 30, 108, 26); } continue; }
    if (ground && bx === 0 && !S.apt) { g.fillStyle = '#3b2a20'; g.fillRect(x0 + 40, y0 + 34, 44, 94); g.fillStyle = S.frame; g.fillRect(x0 + 37, y0 + 31, 50, 4); continue; } // voordeur
    if (S.tall) { const wx = x0 + 30, wy = y0 + 14, ww = 68, wh = 100; g.fillStyle = shade(S.wall, 0.75); g.fillRect(wx - 6, wy - 6, ww + 12, wh + 12); g.fillStyle = '#2a333b'; g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx, wy + ww / 2); g.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0); g.lineTo(wx + ww, wy + wh); g.fill(); g.strokeStyle = S.frame; g.lineWidth = 3; for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(wx + ww * k / 3, wy + 10); g.lineTo(wx + ww * k / 3, wy + wh); g.stroke(); } if (r() < 0.6) { ge.fillStyle = 'hsl(42,70%,60%)'; ge.fillRect(wx, wy + ww / 2, ww, wh - ww / 2); } continue; }
    const ww = S.apt ? 80 : 56, wh = S.apt ? 62 : 72, wx = x0 + (128 - ww) / 2, wy = y0 + (ground ? 32 : 26);
    g.fillStyle = shade(S.wall, 0.8); g.fillRect(wx - 4, wy + wh, ww + 8, 6); // vensterbank
    g.fillStyle = S.frame; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
    const gl = g.createLinearGradient(wx, wy, wx + ww, wy + wh); gl.addColorStop(0, '#5d7183'); gl.addColorStop(0.5, '#27323c'); gl.addColorStop(1, '#3d4a56'); g.fillStyle = gl; g.fillRect(wx, wy, ww, wh);
    g.fillStyle = S.frame; g.fillRect(wx + ww / 2 - 2, wy, 4, wh); g.fillRect(wx, wy + wh * 0.32, ww, 3);
    if (S.wood && !ground) { g.fillStyle = '#4a2e18'; g.fillRect(wx - 14, wy - 2, 10, wh + 4); g.fillRect(wx + ww + 4, wy - 2, 10, wh + 4); } // luiken
    if (r() < 0.45) { ge.fillStyle = `hsl(${34 + r() * 16},80%,${48 + r() * 20}%)`; ge.fillRect(wx, wy, ww, wh); }
  }
  if (S.apt) { g.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < H; y += 128) g.fillRect(0, y + 120, W, 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const te = new THREE.CanvasTexture(e); te.colorSpace = THREE.SRGBColorSpace; te.wrapS = te.wrapT = THREE.RepeatWrapping; return [t, te];
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function roofTex(kind) {
  const W = 256, c = cv(W, W), g = c.getContext('2d'), r = mulberry(kind.length * 11);
  const base = { tileRed: '#8e4630', tileDark: '#3b3a3a', tileBlack: '#252628', slate: '#4a4d52', flat: '#5b5a57' }[kind];
  g.fillStyle = base; g.fillRect(0, 0, W, W);
  if (kind === 'flat') { for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},0.06)`; g.fillRect(r() * W, r() * W, 2, 2); } }
  else { const rh = kind === 'slate' ? 10 : 16, tw = kind === 'slate' ? 22 : 18; for (let y = 0; y < W; y += rh) for (let x = -((y / rh) % 2) * tw / 2; x < W; x += tw) { g.fillStyle = shade(base, 0.8 + r() * 0.4); g.fillRect(x + 1, y + 1, tw - 2, rh - 1); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, y + rh - 2, tw, 2); }
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(70,90,40,0.12)'; g.beginPath(); g.arc(r() * W, r() * W, 4 + r() * 10, 0, 7); g.fill(); } } // mos
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
let MATS = null;
export const OSM_NIGHT = { f: 0 };
function mats() {
  if (MATS) return MATS; MATS = { wall: {}, roof: {} };
  for (const k in STY) { const [t, te] = facade(k); MATS.wall[k] = new THREE.MeshStandardMaterial({ map: t, emissiveMap: te, emissive: 0xffffff, emissiveIntensity: OSM_NIGHT.f, roughness: 0.88, side: THREE.DoubleSide }); }
  // 9.0: daken met CC0-fotoscans (dakpannen/leisteen/beton: kleur, normal, ruwheid; triplanair) – canvas-textuur blijft de terugval
  const RS = { tileRed: ['roofTiles', 0xffffff, 1], tileDark: ['roofSlate', 0x8a8580, 1], tileBlack: ['roofSlate', 0x6a6a6e, 1], slate: ['roofSlate', 0xb4b8be, 1], flat: ['concrete', 0x8c8b86, 1.6] };
  for (const k of ['tileRed', 'tileDark', 'tileBlack', 'slate', 'flat']) MATS.roof[k] = scannedMaterial(RS[k][0], { tint: RS[k][1], scale: RS[k][2], side: THREE.DoubleSide, normalScale: 1.3 })
    || new THREE.MeshStandardMaterial({ map: roofTex(k), roughness: k === 'slate' ? 0.6 : 0.85, side: THREE.DoubleSide });
  const asp = getSet('asphalt'); MATS.road = new THREE.MeshStandardMaterial({ map: roadTex(true), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  MATS.roadMinor = new THREE.MeshStandardMaterial({ map: roadTex(false), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  // 9.6: veldwegen (grind) en fietspaden (rood asfalt) met CC0-fotoscans i.p.v. donker getinte asfalttextuur (zag eruit als een zwarte strook)
  const po = (m) => { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; return m; };
  MATS.track = po(scannedMaterial('ballast', { tint: 0xc8b89a, scale: 0.8, normalScale: 0.8 }) || new THREE.MeshStandardMaterial({ color: 0xa8987e, map: asp.map, roughness: 1 }));
  MATS.cycle = po(scannedMaterial('asphalt', { tint: 0xc0705e, scale: 1, normalScale: 0.6 }) || new THREE.MeshStandardMaterial({ color: 0xb8685a, map: asp.map, roughness: 0.9 }));
  MATS.water = waterMat();
  for (const k of ['road', 'roadMinor', 'track', 'cycle']) applySurfaceFx(MATS[k], { puddle: k === 'road' || k === 'roadMinor' }); for (const k in MATS.roof) applySurfaceFx(MATS.roof[k]); for (const k in MATS.wall) applySurfaceFx(MATS.wall[k]); // 9.7: nat, sneeuw, wolkenschaduw
  return MATS;
}
export function setOsmNight(f) { OSM_NIGHT.f = f; if (MATS) for (const k in MATS.wall) MATS.wall[k].emissiveIntensity = f; if (LAMP.head) { const k = Math.min(1, f / 0.6); LAMP.head.emissiveIntensity = 3 * k; LAMP.pool.opacity = 0.38 * k; LAMP.pool.visible = k > 0.03; } }
// 9.0: straatverlichting langs echte OSM-straten (bebouwde kom): mast + armatuur + lichtvlek op straat (additief, alleen 's nachts zichtbaar)
const LAMP = {};
function lampAssets() {
  if (LAMP.pole) return LAMP;
  LAMP.pole = new THREE.CylinderGeometry(0.06, 0.09, 6.2, 6); LAMP.pole.translate(0, 3.1, 0);
  LAMP.arm = new THREE.BoxGeometry(1.3, 0.08, 0.08); LAMP.arm.translate(0.6, 6.1, 0);
  LAMP.lum = new THREE.BoxGeometry(0.55, 0.12, 0.26); LAMP.lum.translate(1.15, 6.0, 0);
  LAMP.disc = new THREE.PlaneGeometry(11, 11); LAMP.disc.rotateX(-Math.PI / 2);
  LAMP.poleM = new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.6, metalness: 0.5 });
  LAMP.head = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffd9a0, emissiveIntensity: OSM_NIGHT.f * 3 });
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.45, 'rgba(255,200,130,0.35)'); gr.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  LAMP.pool = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: Math.min(0.55, OSM_NIGHT.f * 0.6), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); LAMP.pool.visible = OSM_NIGHT.f > 0.02;
  return LAMP;
}
const LIT = { primary: 34, secondary: 32, tertiary: 30, residential: 30, living_street: 26, pedestrian: 24 };
function streetLamps(R, P, w, cls, groundH, acc) {
  const step = LIT[cls]; if (!step || acc.length > 420) return; let carry = step * 0.5, side = 1;
  for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.1) continue; const tx = (bx - ax) / L, tz = (bz - az) / L;
    for (let d = carry; d < L; d += step) { const x = ax + tx * d - tz * side * (w / 2 + 0.7), z = az + tz * d + tx * side * (w / 2 + 0.7);
      const nr = R.nearest(x, z, 2); if (nr && nr.dist < 9) continue; // niet op het spoor
      const y = groundH(x, z); if (!Number.isFinite(y)) continue; acc.push([x, y, z, 0, side, tx, tz]); side = -side; if (acc.length > 420) return; carry = 0; }
    carry = Math.max(0, carry + step * Math.ceil((L - carry) / step) - L); }
}
function addLamps(group, acc, bx, bz) {
  if (!acc.length) return; const A = lampAssets(), n = acc.length, M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const mk = (geo, mat) => { const im = new THREE.InstancedMesh(geo, mat, n); im.name = 'streetlamps'; return im; };
  const pole = mk(A.pole, A.poleM), arm = mk(A.arm, A.poleM), lum = mk(A.lum, A.head), pool = mk(A.disc, A.pool); pool.renderOrder = 2; pool.frustumCulled = true;
  const vol = mk(lightVolumeGeometry(), lightVolumeMaterial()); vol.name = 'lightVolumes'; vol.renderOrder = 3; vol.castShadow = vol.receiveShadow = false; // 10.0 lichtkegels
  acc.forEach(([x, y, z, , side, tx, tz], i) => { const yaw = Math.atan2(side * tx, side * tz); // lokale +x (arm) wijst naar de straat
    e.set(0, yaw, 0); q.setFromEuler(e); M4.compose(v.set(x - bx, y, z - bz), q, one); pole.setMatrixAt(i, M4); arm.setMatrixAt(i, M4); lum.setMatrixAt(i, M4); vol.setMatrixAt(i, M4);
    M4.compose(v.set(x - bx + tz * side * 1.4, y + 0.08, z - bz - tx * side * 1.4), q, one); pool.setMatrixAt(i, M4); });
  for (const m of [pole, arm, lum, pool, vol]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere?.(); group.add(m); }
}

function roadTex(major) { // u: dwars (0..1), v: langs (per 12 m)
  const c = cv(128, 256), g = c.getContext('2d'), r = mulberry(major ? 5 : 9); g.fillStyle = '#3a3b3d'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 3000; i++) { const v = 40 + r() * 50; g.fillStyle = `rgba(${v},${v},${v + 3},0.5)`; g.fillRect(r() * 128, r() * 256, 1.5, 1.5); }
  g.fillStyle = 'rgba(20,20,20,0.35)'; g.fillRect(28, 0, 14, 256); g.fillRect(86, 0, 14, 256); // bandensporen
  if (major) { g.fillStyle = '#e8e6df'; g.fillRect(4, 0, 3, 256); g.fillRect(121, 0, 3, 256); g.fillRect(62, 0, 4, 120); }
  else { g.fillStyle = 'rgba(90,110,60,0.6)'; g.fillRect(0, 0, 3, 256); g.fillRect(125, 0, 3, 256); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
export const WATER_T = { value: 0 };
function waterMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0x23383a, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.93, envMapIntensity: 1.6 });
  const nm = waterNormal() || getSet('concrete').normalMap; m.normalMap = nm; m.normalScale.set(0.28, 0.28); // 9.8: eigen golfkaart, bewegend (windtijd)
  m.userData.water = true; // 9.0: WebGPU-omzetting (nodeMats)
  m.onBeforeCompile = (sh) => { sh.uniforms.uT = WIND.time; sh.fragmentShader = 'uniform float uT;\n' + sh.fragmentShader; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_NORMALMAP\nvNormalMapUv = (position.xz) * 0.06 + vec2(uT * 0.012, uT * 0.007);\n#endif'); };
  return m;
}
// ---------------------------------------------------------------- landgebruiktextuur per chunk (scherpe perceelgrenzen)
export function landTexture(W, ch, season) {
  const lc = W.lc; if (!lc) return null; const R = W.route, F = {}; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const LAT = 640;
  for (let s = ch.s0; s <= ch.s1 + 1; s += (ch.s1 - ch.s0) / 4) { R.frame(Math.min(s, ch.s1), F); for (const lat of [-LAT, 0, LAT]) { const x = F.x - F.tz * lat, z = F.z + F.tx * lat; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } }
  const C = lc.C; x0 = Math.floor(x0 / C) * C; z0 = Math.floor(z0 / C) * C; const nx = Math.ceil((x1 - x0) / C) + 1, nz = Math.ceil((z1 - z0) / C) + 1;
  const data = new Uint8Array(nx * nz * 4), o = [0, 0, 0, 0], T = W.terrain; let any = 0;
  const g = c => Math.round(255 * Math.pow(clamp(c, 0, 1), 1)); // waarden zijn al "sRGB-achtig" (lineair → sRGB gebeurt via colorSpace)
  const cor = corridorMask(W, ch, x0, z0, nx, nz, C), filled = new Uint8Array(nx * nz); data.filled = filled;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (cor[j * nx + i]) continue; // 9.0: spoorcorridor (ook stationssporen en bundels) blijft grind – geen gras tussen de sporen
    const x = x0 + (i + 0.5) * C, z = z0 + (j + 0.5) * C; const cls = lc.at(x, z); if (!cls) continue; const v = lc.variant(x, z); if (!T.lcColor(cls, v, season, o)) continue;
    const k = (j * nx + i) * 4; filled[j * nx + i] = 1; data[k] = g(o[0]); data[k + 1] = g(o[1]); data[k + 2] = g(o[2]); data[k + 3] = o[3] * 32 + (v % 32); any++;
  }
  if (!any) return null;
  dilateRgb(data, nx, nz, 3);
  const tex = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return { tex, x0: x0 - ch.bx, z0: z0 - ch.bz, w: nx * C, h: nz * C, n: [nx, nz], base: [((ch.bx % 900) + 900) % 900, ((ch.bz % 900) + 900) % 900] };
}
// 9.0: lege cellen (alfa 0) krijgen de RGB van een gevulde buur, zodat bilineaire filtering aan de rand van de corridor of
// van ontbrekend landgebruik niet naar zwart mengt (dat gaf een donkere golvende band op de grens)
export function dilateRgb(data, nx, nz, passes = 3) {
  const F = data.filled; if (!F) return data; const f = F.slice();
  for (let p = 0; p < passes; p++) { const add = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; if (f[c]) continue; let r = 0, g = 0, b = 0, n = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, bb = j + dj; if (a < 0 || bb < 0 || a >= nx || bb >= nz) continue; const q = bb * nx + a; if (!f[q]) continue; r += data[q * 4]; g += data[q * 4 + 1]; b += data[q * 4 + 2]; n++; }
      if (n) { data[c * 4] = Math.round(r / n); data[c * 4 + 1] = Math.round(g / n); data[c * 4 + 2] = Math.round(b / n); add.push(c); } }
    if (!add.length) break; for (const c of add) f[c] = 1; }
  return data;
}
// 9.0: cellen waarvan het midden binnen de spoorcorridor (corridorHalf, incl. stations, bundels en zijsporen) ligt
export function corridorMask(W, ch, x0, z0, nx, nz, C) {
  const M = new Uint8Array(nx * nz), R = W.route, T = W.terrain, F = {}, st = C * 0.4, L = R.L ?? Infinity;
  for (let s = Math.max(0, ch.s0 - 150); s <= Math.min(L, ch.s1 + 150); s += st) { R.frame(s, F);
    for (const side of [-1, 1]) { const half = (T.ballastHalf ? T.ballastHalf(s, side) : T.corridorHalf(s, side)) + 1.5 - C * 0.5;
      for (let l = 0; l <= half; l += st) { const lat = l * side, x = F.x - F.tz * lat, z = F.z + F.tx * lat; const i = Math.floor((x - x0) / C), j = Math.floor((z - z0) / C); if (i >= 0 && j >= 0 && i < nx && j < nz) M[j * nx + i] = 1; } } }
  return M;
}
// terreinmateriaal met landgebruiktextuur (één programma voor alle chunks; uniforms per chunk)
export function landMaterial(baseMat, lt) {
  const m = baseMat.clone(); m.userData.chunkOwned = true; const hadTd = !!baseMat.userData.td; delete m.userData.td; delete m.userData.fx;
  const U = { uLc: { value: lt.tex }, uLcBox: { value: new THREE.Vector4(lt.x0, lt.z0, lt.w, lt.h) }, uLcN: { value: new THREE.Vector2(lt.n[0], lt.n[1]) }, uBase: { value: new THREE.Vector2(lt.base[0], lt.base[1]) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec2 vLcP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLcP = position.xz;');
    sh.fragmentShader = 'uniform sampler2D uLc; uniform vec4 uLcBox; uniform vec2 uLcN; uniform vec2 uBase; varying vec2 vLcP;\nfloat tdHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat tdNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(tdHash(i), tdHash(i + vec2(1, 0)), f.x), mix(tdHash(i + vec2(0, 1)), tdHash(i + vec2(1, 1)), f.x), f.y); }\nfloat tdVarK(float a) { return mod(a, 32.0); }\n#ifndef TD_DECL\n#define TD_DECL\nfloat tdMt = 0.0, tdVar = 0.0;\n#endif\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 luv = (vLcP - uLcBox.xy) / uLcBox.zw;
      { vec2 wq = (vLcP + uBase) * (uLcN.x / uLcBox.z); vec2 wv = vec2(tdNoise(wq * 0.6) * 0.65 + tdNoise(wq * 2.3 + 3.1) * 0.35, tdNoise(wq * 0.6 + 17.3) * 0.65 + tdNoise(wq * 2.3 + 9.4) * 0.35) - 0.5;
        luv += wv * 1.5 / uLcN; } // 9.7: vervormde opzoeking – natuurlijke perceel-/oevergrenzen i.p.v. trapjes van de rastercellen
      if (luv.x > 0.0 && luv.y > 0.0 && luv.x < 1.0 && luv.y < 1.0) {
        vec4 lcs = texture2D(uLc, luv); float a = texelFetch(uLc, ivec2(luv * uLcN), 0).a * 255.0;
        float w = smoothstep(0.0, 0.12, lcs.a); // 9.0: overgang over een hele cel (geen zaagtand op 8 m-cellen)
        float mt = floor(a / 32.0 + 0.01); float ang = mod(a, 32.0) / 32.0 * 3.14159; tdMt = mt * step(0.5, w); tdVar = mod(a, 32.0);
        vec3 col = lcs.rgb;
        vec2 wp = vLcP + uBase;
        // 9.0: variatie binnen elk perceel (bodemvocht, groeiverschillen) + kleurverschil per perceel; rijen vervagen met de afstand (geen moiré)
        float vn = tdNoise(wp * 0.021) * 0.6 + tdNoise(wp * 0.11 + 7.3) * 0.4; float pj = fract(sin(tdVarK(a) * 12.9898) * 43758.5453);
        col *= 0.86 + 0.24 * vn; col *= mix(vec3(0.94, 1.0, 0.96), vec3(1.05, 0.99, 0.93), pj);
        float fw = length(fwidth(wp));
        if (mt > 3.5 && mt < 4.5) { float amp = 0.2 * (1.0 - smoothstep(0.08, 0.35, fw)); float rows = 1.0 - amp + amp * sin(dot(wp, vec2(cos(ang), sin(ang))) * 8.37); col *= rows; }
        vec3 det = diffuseColor.rgb / max(vColor.rgb, vec3(0.02)); float lum = dot(det, vec3(0.3, 0.59, 0.11));
        vec3 res = col * clamp(lum * 2.4, 0.72, 1.25); // 9.0: alleen helderheidsdetail – de tint van de (droge, geelbruine) grasscan kleurde voorheen alle weiden geel
        diffuseColor.rgb = mix(diffuseColor.rgb, res, w);
      }/*lcEnd*/`);
  };
  m.customProgramCacheKey = () => 'terrainLC'; m.userData.lt = lt; if (hadTd) applyTerrainDetail(m, true); applySurfaceFx(m, { puddle: true }); return m;
}
// ---------------------------------------------------------------- per-chunk index (gebouwen/wegen/water die bij deze chunk horen)
function tilesFor(W, ch) {
  const F = W.feat, R = W.route, T = F.tile, keys = new Set(), f = {};
  for (let s = ch.s0; s <= ch.s1; s += 100) { R.frame(s, f); for (let lat = -900; lat <= 900; lat += 150) { const x = f.x - f.tz * lat, z = f.z + f.tx * lat; keys.add(Math.floor(x / T) + ',' + Math.floor(z / T)); } }
  return [...keys];
}
const CI = (W, x, z) => { const n = W.route.nearest(x, z, 40); return n ? { i: Math.floor(n.s / 500), s: n.s, lat: n.lat, d: n.dist } : null; };
function indexTile(W, k) { // eenmalig per tegel: elk object krijgt één chunk (op basis van zijn zwaartepunt)
  const t = W.feat.tiles[k]; if (!t || t._ix) return t; t._ix = true; const u = W.feat.unit;
  for (const b of t.b) { let cx = 0, cz = 0; const p = b[0]; for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; } const n = p.length / 2; b._c = CI(W, cx / n * u, cz / n * u); }
  for (const r of [...t.r, ...t.w]) { const p = r[r.length - 1], m = Math.floor(p.length / 4) * 2; r._c = CI(W, p[m] * u, p[m + 1] * u); }
  return t;
}
// ---------------------------------------------------------------- bouwen
export function buildOsmChunk(W, ch, group, dyn, opts = {}) {
  const out = { buildings: 0, roads: 0, water: 0 }; if (!W.feat) return out;
  const M = mats(), u = W.feat.unit, R = W.route, region = regionOf(...regionAtS(R, (ch.s0 + ch.s1) / 2)), sty = REGION_STY[region] || REGION_STY.flanders, pitch = (PITCH[region] || 40) * Math.PI / 180;
  const bx = ch.bx, bz = ch.bz, T = W.terrain; const acc = new Map(); const A = (mat) => { if (!acc.has(mat)) acc.set(mat, { p: new F32(), n: new F32(), uv: new F32(1024) }); /* RC2: Float32-buffers */ return acc.get(mat); };
  const groundH = (x, z) => { const nr = R.nearest(x, z, 8); if (nr && ch.sample) { const q = ch.sample(nr.s, nr.lat) || opts.sampleAt?.(nr.s, nr.lat); if (q) return q.y; } return T.height(x, z) - 2.2 * (T.cityDip ? T.cityDip(x, z) : 0); }; // 9.6: zelfde stadsverlaging als het terreinmesh (anders zwevende lantaarns/gebouwen)
  const density = opts.density ?? 1; const lamps = [], shipLines = [], roadLines = [];
  for (const k of tilesFor(W, ch)) {
    const t = indexTile(W, k); if (!t) continue;
    // gebouwen
    for (const b of t.b) {
      const c = b._c; if (!c || c.i !== ch.i) continue; if (density < 1 && ((b[0][0] * 7 + b[0][1]) & 1023) / 1024 > density) continue;
      const P = []; for (let i = 0; i < b[0].length; i += 2) P.push([b[0][i] * u, b[0][i + 1] * u]);
      if (opts.skip) { let mx = 0, mz = 0; for (const p of P) { mx += p[0]; mz += p[1]; } if (opts.skip(mx / P.length, mz / P.length)) { out.skipped = (out.skipped || 0) + 1; continue; } } // 9.3: stadslaag bouwt hier zelf
      if (opts.blocked && opts.blocked(P, c, b[3])) continue;
      if (addBuilding(W, ch, A, M, P, b, sty, pitch, groundH, c)) out.buildings++;
    }
    // wegen
    for (const r of t.r) {
      const c = r._c; if (!c || c.i !== ch.i) continue; const [cls, br, tu] = r; if (tu) continue;
      const w = { motorway: 11, trunk: 9, primary: 7, secondary: 6.2, tertiary: 5.6, residential: 5, living_street: 4.5, unclassified: 4.2, service: 3.4, track: 2.8, cycleway: 2.2, pedestrian: 4, unknown: 3.6 }[cls] || 3.5;
      const mat = cls === 'track' ? M.track : cls === 'cycleway' ? M.cycle : ['motorway', 'trunk', 'primary', 'secondary'].includes(cls) ? M.road : M.roadMinor;
      const p = r[r.length - 1]; const P = []; for (let i = 0; i < p.length; i += 2) P.push([p[i] * u, p[i + 1] * u]);
      if (opts.skip && opts.skip(P[P.length >> 1][0], P[P.length >> 1][1])) { out.skipped = (out.skipped || 0) + 1; continue; }
      if (ribbon(W, ch, A(mat), P, w, br ? null : groundH, 0.07, true)) out.roads++;
      if (!br && opts.lamps !== false) streetLamps(R, P, w, cls, groundH, lamps);
      if (!br && opts.traffic > 0 && ROAD_CLASS[cls]) roadLines.push({ P, cls, hts: P.map(([x, z]) => groundH(x, z)), gh: groundH }); // 9.0 wegverkeer
    }
    // waterlopen (lijnen)
    for (const r of t.w) { const c = r._c; if (!c || c.i !== ch.i) continue; const p = r[r.length - 1]; const P = []; for (let i = 0; i < p.length; i += 2) P.push([p[i] * u, p[i + 1] * u]); if (ribbon(W, ch, A(M.water), P, Math.max(1.4, r[0] * 0.85), (x, z) => waterLevel(T, x, z), 0, true)) out.water++; if ((r[1] === 'river' || r[1] === 'canal') && opts.ships !== false) shipLines.push(P); }
  }
  addLamps(group, lamps, bx, bz); out.lamps = lamps.length;
  out.ships = spawnShips(W, ch, group, dyn, shipLines); // 9.0 binnenvaart op echte brede waterlopen
  out.cars = opts.traffic > 0 ? spawnRoadTraffic(W, ch, group, dyn, roadLines, opts.traffic) : 0; // 9.0 wegverkeer op echte OSM-wegen
  // watervlakken uit het raster (cellen van deze chunk, één cel verbreed; oever volgt het verlaagde terrein)
  out.water += waterCells(W, ch, A(M.water));
  for (const [mat, a] of acc) { dropNaN(a); if (!a.p.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a.p.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(a.n.done(), 3)); g.setAttribute('uv', new THREE.BufferAttribute(a.uv.done(), 2)); g.computeBoundingSphere();
    freeAfterUpload(compactNormals(g)); // 10.1: statisch, nooit geraycast → Int8-normalen en geen CPU-kopie na upload
    const m = new THREE.Mesh(g, mat); m.castShadow = mat !== M.water && !acc.get(mat).flat && mat !== M.road && mat !== M.roadMinor && mat !== M.track && mat !== M.cycle; m.receiveShadow = true; m.name = 'osm'; group.add(m); }
  acc.clear(); /* 10.2 Memory Engine 4.0: groundH (bewaard in road.gh voor het wegverkeer) deelt de V8-context met A en hield zo alle
     opbouwbuffers (F32, tot 2× de eindgrootte) van elk OSM-blok vast – gemeten ~40 MB op Keulen–Frankfurt */
  return out;
}
function waterLevel(T, x, z) { const n = T.near(x, z); return T.natural(x, z, n) - 0.55; }
function waterCells(W, ch, a) {
  const lc = W.lc; if (!lc) return 0; const R = W.route, C = lc.C, F = {}; let n = 0; const seen = new Set(); const wc = new Map();
  const isWet = (gx, gz) => { const k = gx * 1e6 + gz; let v = wc.get(k); if (v === undefined) { v = false; for (let i = -1; i <= 1 && !v; i++) for (let j = -1; j <= 1 && !v; j++) if (lc.at((gx + i + 0.5) * C, (gz + j + 0.5) * C) === LC.water && lc.variant((gx + i + 0.5) * C, (gz + j + 0.5) * C) === 0) v = true; wc.set(k, v); } return v; };
  const st = C * 0.65; /* 9.0: < C/√2, anders slaat de schuine bemonstering rastercellen over (dambordgaten in rivieren) */ for (let s = ch.s0; s < ch.s1; s += st) { R.frame(s, F); for (let lat = -900; lat <= 900; lat += st) { const x = F.x - F.tz * lat, z = F.z + F.tx * lat; const gx = Math.floor(x / C), gz = Math.floor(z / C); const key = gx * 1e6 + gz; if (seen.has(key)) continue; seen.add(key);
    if (!isWet(gx, gz)) continue;
    const nr = R.nearest((gx + 0.5) * C, (gz + 0.5) * C, 8); if (!nr || nr.s < ch.s0 || nr.s >= ch.s1 || Math.abs(nr.lat) < W.terrain.corridorHalf(nr.s, Math.sign(nr.lat) || 1) + 6) continue;
    // 9.7: hoeken zonder natte buren worden afgeschuind (diagonale oever i.p.v. trapjes); waaier vanuit het celmidden
    const X0 = gx * C, Z0 = gz * C, pts = [];
    for (const [cx, cz, dx, dz] of [[0, 0, -1, -1], [0, 1, -1, 1], [1, 1, 1, 1], [1, 0, 1, -1]]) { // hoeken in volgorde (zelfde winding als vroeger)
      const cut = !isWet(gx + dx, gz) && !isWet(gx, gz + dz);
      if (!cut) { pts.push([X0 + cx * C, Z0 + cz * C]); continue; }
      const a1 = [X0 + cx * C, Z0 + 0.5 * C], a2 = [X0 + 0.5 * C, Z0 + cz * C]; // middens van de twee aangrenzende zijden
      if (cx === cz) pts.push(a2, a1); else pts.push(a1, a2); } // in looprichting: eerst de aankomende zijde, dan de vertrekkende
    const cen = [X0 + 0.5 * C, Z0 + 0.5 * C], H = (p) => [p[0], p[1], waterLevel(W.terrain, p[0], p[1])]; const hc = H(cen), hp = pts.map(H);
    for (let k = 0; k < hp.length; k++) for (const q of [hc, hp[k], hp[(k + 1) % hp.length]]) { a.p.push(q[0] - ch.bx, q[2], q[1] - ch.bz); a.n.push(0, 1, 0); a.uv.push(q[0] * 0.05, q[1] * 0.05); }
    n++; } }
  return n;
}
// verwijdert driehoeken met ongeldige hoogtes (bijv. buiten het DEM-raster), anders faalt de bounding sphere
function dropNaN(a) {
  if (!a.p.hasNaN()) return; const P = a.p.a, N = a.n.a, U = a.uv.a, p = new F32(a.p.length), n = new F32(a.n.length), uv = new F32(a.uv.length);
  for (let t = 0; t < a.p.length / 9; t++) { let ok = true; for (let k = 0; k < 9; k++) if (!Number.isFinite(P[t * 9 + k])) { ok = false; break; } if (!ok) continue; for (let k = 0; k < 9; k++) { p.push(P[t * 9 + k]); n.push(N[t * 9 + k]); } for (let k = 0; k < 6; k++) uv.push(U[t * 6 + k]); }
  a.p = p; a.n = n; a.uv = uv;
}
function ribbon(W, ch, a, P, w, hf, dy, skipCorridor) {
  if (P.length < 2) return false; const R = W.route; const pts = [];
  for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx2, bz2] = P[i + 1]; const L = Math.hypot(bx2 - ax, bz2 - az), n = Math.max(1, Math.ceil(L / 8)); for (let k = 0; k < n; k++) pts.push([ax + (bx2 - ax) * k / n, az + (bz2 - az) * k / n]); }
  pts.push(P[P.length - 1]); let any = false;
  const H = pts.map(([x, z]) => { const nr = R.nearest(x, z, 8); const cor = nr && Math.abs(nr.lat) < W.terrain.corridorHalf(nr.s, Math.sign(nr.lat) || 1) + 3; const st = nr && W.infra.stations.some(s2 => Math.abs(s2.s - nr.s) < s2.platLen / 2 + 40 && Math.abs(nr.lat) < 40); return { cut: skipCorridor && (cor || st), y: hf ? hf(x, z) + dy : null }; });
  if (!hf) return false;
  for (let i = 0; i + 1 < pts.length; i++) {
    if (H[i].cut || H[i + 1].cut) continue; const [x0, z0] = pts[i], [x1, z1] = pts[i + 1]; const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1; const nx = -dz / L * w / 2, nz = dx / L * w / 2;
    const v0 = (a.vacc || 0) / 12, v1 = v0 + L / 12; a.vacc = (a.vacc || 0) + L;
    const q = [[x0 + nx, H[i].y, z0 + nz, 0, v0], [x0 - nx, H[i].y, z0 - nz, 1, v0], [x1 - nx, H[i + 1].y, z1 - nz, 1, v1], [x1 + nx, H[i + 1].y, z1 + nz, 0, v1]];
    for (const j of [0, 2, 1, 0, 3, 2]) { a.p.push(q[j][0] - ch.bx, q[j][1], q[j][2] - ch.bz); a.n.push(0, 1, 0); a.uv.push(q[j][3], q[j][4]); } any = true;
  }
  return any;
}
// ---------------------------------------------------------------- gebouw: muren + dak (zadeldak op georiënteerde rechthoek of plat)
function addBuilding(W, ch, A, M, P, b, sty, pitch, groundH, c) {
  if (P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.05) P.pop(); if (P.length < 3) return false;
  let area = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) area += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); area /= 2; if (Math.abs(area) < 6) return false;
  if (area < 0) P.reverse(); area = Math.abs(area);
  const [, hOsm, floors, cls, roofOsm] = b; const seed = Math.abs(Math.round(P[0][0] * 13 + P[0][1] * 7)); const r = mulberry(seed);
  const small = area < 30 || /shed|garage|hut|roof|carport|kiosk/.test(cls); const big = area > 700;
  const ind = /industrial|warehouse|commercial|retail|factory|barn|farm_auxiliary|hangar/.test(cls) || (big && !/apartments|church|school/.test(cls));
  let style = cls === 'train_station' ? 'station' : ind ? 'ind' : /apartments/.test(cls) || (floors >= 4) ? 'apt' : /shed|garage/.test(cls) ? 'shed' : sty[seed % sty.length];
  // hoogtes (OSM indien aanwezig, anders afgeleid uit klasse/oppervlak)
  let wallH = cls === 'train_station' && !(hOsm > 0) ? Math.max(10, (floors || 2) * 4.6) : hOsm > 0 ? hOsm : floors > 0 ? floors * 3 + 0.6 : small ? 2.6 : ind ? 7 + r() * 3 : style === 'apt' ? 12 : 5.6 + r() * 1.2;
  let roof = roofOsm || (small ? (r() < 0.5 ? 'flat' : 'gabled') : ind || style === 'apt' || area > 400 ? 'flat' : 'gabled');
  if (roof === 'roof') roof = 'flat'; if (cls === 'roof') { wallH = 3.2; roof = 'flat'; }
  // georiënteerde rechthoek (minimaal oppervlak over de randrichtingen)
  let best = null; for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; const ex = P[j][0] - P[i][0], ez = P[j][1] - P[i][1], L = Math.hypot(ex, ez); if (L < 0.5) continue; const ux = ex / L, uz = ez / L; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const p of P) { const a = p[0] * ux + p[1] * uz, bb = -p[0] * uz + p[1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, bb); b1 = Math.max(b1, bb); } const ar = (a1 - a0) * (b1 - b0); if (!best || ar < best.ar) best = { ar, ux, uz, a0, a1, b0, b1 }; }
  if (!best) return false; const rect = area / best.ar;
  if (roof !== 'flat' && rect < 0.78) roof = 'hipped_flat';
  if (roofOsm === 'gabled' || roofOsm === 'hipped') { if (rect < 0.6) roof = 'flat'; }
  const hs = P.map(p => groundH(p[0], p[1])); const g0 = Math.min(...hs) - 0.4, gTop = Math.max(...hs); const eave = gTop + (hOsm > 0 && roof !== 'flat' ? Math.max(2.5, wallH * 0.62) : wallH);
  // muren
  const wa = A(M.wall[style]); let acc = 0; const bay = style === 'ind' ? 8 : 6.2, fl = style === 'ind' ? 8 : 5.8;
  let ccx = 0, ccz = 0; for (const p of P) { ccx += p[0]; ccz += p[1]; } ccx /= P.length; ccz /= P.length;
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.05) continue; let nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L;
    const out = nx * ((p[0] + q[0]) / 2 - ccx) + nz * ((p[1] + q[1]) / 2 - ccz) >= 0; if (!out) { nx = -nx; nz = -nz; } const ORD = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const u0 = acc / bay, u1 = (acc + L) / bay; acc += L; const vb = (gTop - g0) / fl; // v=0 op maaiveld bovenste punt → ramen niet onder de grond
    const quad = [[p[0], g0, p[1], u0, -vb], [q[0], g0, q[1], u1, -vb], [q[0], eave, q[1], u1, (eave - gTop) / fl], [p[0], eave, p[1], u0, (eave - gTop) / fl]];
    for (const j of ORD) { wa.p.push(quad[j][0] - ch.bx, quad[j][1], quad[j][2] - ch.bz); wa.n.push(nx, 0, nz); wa.uv.push(quad[j][3], 1 - quad[j][4]); } }
  // dak
  const rs = STY[style].roof, rk = roof === 'flat' || roof === 'hipped_flat' ? 'flat' : rs === 'flat' ? 'flat' : rs; const ra = A(M.roof[rk]);
  if (rk === 'flat') { // plat dak: voetafdruk trianguleren
    const tri = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []); const y = eave + 0.15;
    for (const t of tri) for (const j of [t[0], t[2], t[1]]) { ra.p.push(P[j][0] - ch.bx, y, P[j][1] - ch.bz); ra.n.push(0, 1, 0); ra.uv.push(P[j][0] / 6, P[j][1] / 6); }
    // dakrand
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); const nx = (q[1] - p[1]) / L, nz = -(q[0] - p[0]) / L; const quad = [[p[0], eave, p[1]], [q[0], eave, q[1]], [q[0], y + 0.25, q[1]], [p[0], y + 0.25, p[1]]]; for (const j of [0, 1, 2, 0, 2, 3]) { ra.p.push(quad[j][0] - ch.bx, quad[j][1], quad[j][2] - ch.bz); ra.n.push(nx, 0, nz); ra.uv.push(j * 0.3, quad[j][1] * 0.3); } }
    return true;
  }
  // zadeldak over de georiënteerde rechthoek; nok langs de lange as
  let { ux, uz, a0, a1, b0, b1 } = best; if (a1 - a0 < b1 - b0) { [ux, uz] = [-uz, ux]; [a0, a1, b0, b1] = [b0, b1, -a1, -a0]; }
  const ov = 0.35; a0 -= ov; a1 += ov; b0 -= ov; b1 += ov; const half = (b1 - b0) / 2, ridgeH = Math.min(7, half * Math.tan(pitch)); const bm = (b0 + b1) / 2;
  const W2 = (a, bb, y) => [a * ux - bb * uz, y, a * uz + bb * ux];
  const e0 = eave - ov * Math.tan(pitch);
  const p1 = W2(a0, b0, e0), p2 = W2(a1, b0, e0), p3 = W2(a1, bm, eave + ridgeH), p4 = W2(a0, bm, eave + ridgeH), p5 = W2(a0, b1, e0), p6 = W2(a1, b1, e0);
  const slope = Math.hypot(half, ridgeH + ov * Math.tan(pitch));
  const pushQ = (q, uvs, n) => { for (const j of [0, 1, 2, 0, 2, 3]) { ra.p.push(q[j][0] - ch.bx, q[j][1], q[j][2] - ch.bz); ra.n.push(n[0], n[1], n[2]); ra.uv.push(uvs[j][0], uvs[j][1]); } };
  const L = (a1 - a0) / 3, sv = slope / 3; const ny = Math.cos(pitch), nh = Math.sin(pitch);
  pushQ([p1, p4, p3, p2], [[0, 0], [0, sv], [L, sv], [L, 0]], [uz * nh * 1, ny, -ux * nh * 1].map((v, i) => i === 1 ? v : v)); // zijde b0 (normaal naar -b)
  pushQ([p6, p3, p4, p5], [[0, 0], [0, sv], [L, sv], [L, 0]], [-uz * nh, ny, ux * nh]);
  // geveldriehoeken in muurmateriaal
  const gEnd = (a, sgn) => { const q1 = W2(a + sgn * ov, b0 + ov, eave), q2 = W2(a + sgn * ov, b1 - ov, eave), q3 = W2(a + sgn * ov, bm, eave + ridgeH - ov * 0.2); const n = [ux * sgn, 0, uz * sgn]; const tri = sgn > 0 ? [q1, q3, q2] : [q1, q2, q3]; for (const p of tri) { wa.p.push(p[0] - ch.bx, p[1], p[2] - ch.bz); wa.n.push(...n); wa.uv.push(0.1, 0.5); } };
  gEnd(a0, -1); gEnd(a1, 1);
  return true;
}
// OSM-stationsgebouwen (building=train_station) binnen r meter van een punt, als lijst van polygonen in wereldcoördinaten (5.0: station engine)
export function stationFootprints(W, wx, wz, r = 250) {
  const F = W.feat; if (!F) return []; const T = F.tile, u = F.unit, out = [];
  for (let i = Math.floor((wx - r) / T); i <= Math.floor((wx + r) / T); i++) for (let j = Math.floor((wz - r) / T); j <= Math.floor((wz + r) / T); j++) {
    const t = F.tiles[i + ',' + j]; if (!t) continue;
    for (const b of t.b) { if (b[3] !== 'train_station') continue; const P = []; let cx = 0, cz = 0; for (let k = 0; k < b[0].length; k += 2) { const x = b[0][k] * u, z = b[0][k + 1] * u; P.push([x, z]); cx += x; cz += z; } cx /= P.length; cz /= P.length; if (Math.hypot(cx - wx, cz - wz) < r) out.push({ P, cx, cz }); }
  }
  return out;
}

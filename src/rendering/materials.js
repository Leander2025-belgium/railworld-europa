// Gedeelde materialenbibliotheek (lazy).
import * as THREE from 'three';
import { pbr, canvasTexture } from './textures.js';
import { scannedMaterial } from './scanned.js';
const M = {};
const std = (o) => new THREE.MeshStandardMaterial(o);
const defs = {
  ballast: () => { const m = pbr('ballast'); m.color.setRGB(0.95, 0.93, 0.9); return m; },
  sleepers: () => pbr('sleepers', { roughness: 0.9 }),
  rail: () => std({ color: 0x8a8580, metalness: 0.85, roughness: 0.38 }),
  railHead: () => std({ color: 0xd0d2d6, metalness: 1.0, roughness: 0.18 }),
  concrete: () => pbr('concrete', { roughness: 1 }),
  concreteDark: () => { const m = pbr('concrete'); m.color.setRGB(0.6, 0.6, 0.58); return m; },
  paving: () => pbr('paving'),
  tactile: () => pbr('tactile'),
  asphalt: () => pbr('asphalt'),
  brick: () => pbr('brick'),
  plaster: () => pbr('plaster'),
  roofTiles: () => pbr('roofTiles', { side: THREE.DoubleSide }),
  metal: () => pbr('metal', { metalness: 0.6 }),
  wood: () => pbr('wood'),
  steel: () => std({ color: 0x5a666b, metalness: 0.7, roughness: 0.5 }),
  steelGreen: () => std({ color: 0x4d6a5e, metalness: 0.6, roughness: 0.55 }),
  galv: () => std({ color: 0xa4aaad, metalness: 0.45, roughness: 0.5 }),
  wire: () => std({ color: 0x6b4a2e, metalness: 0.9, roughness: 0.35 }),
  dark: () => std({ color: 0x222428, roughness: 0.8, metalness: 0.2 }),
  black: () => std({ color: 0x0c0c0d, roughness: 0.6 }),
  white: () => std({ color: 0xf2f2f0, roughness: 0.6 }),
  yellow: () => std({ color: 0xf0c400, roughness: 0.6 }),
  red: () => std({ color: 0xc8102e, roughness: 0.5 }),
  water: () => std({ color: 0x1f3d4d, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.93 }),
  glass: () => std({ color: 0xa9c7da, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.5 }),
  glassDark: () => std({ color: 0x33424f, roughness: 0.1, metalness: 0.3, envMapIntensity: 1.4, emissive: 0x0c1218 }), /* RC2+: was 0x1b2530 zonder eigen licht – ramen en ingangen lazen als zwarte gaten */
  noiseWall: () => { const m = pbr('concrete'); m.color.setRGB(0.55, 0.6, 0.55); return m; },
  // 10.0: geluidsscherm (eigen procedurele textuur, geen asset): betonnen plint (0,6 m) + absorberende geribde cassettes in
  // grijsgroen, deklijst bovenaan. UV uit sweep(uAlong): u = s/4 m, v loopt over voorvlak (0–0,48), kap en achtervlak (0,52–1).
  noiseWall100: () => { const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05, side: THREE.FrontSide, map: canvasTexture(256, 512, (g) => {
    const H = 512, W = 256, vy = (v) => H - v * H; // v (0 = onder) → canvas-y
    const panel = (v0, v1, flip) => { const y0 = vy(v1), y1 = vy(v0); g.fillStyle = '#7b8a80'; g.fillRect(0, y0, W, y1 - y0);
      for (let x = 0; x < W; x += W / 2) { g.fillStyle = '#5d6a62'; g.fillRect(x, y0, 3, y1 - y0); } // naad tussen cassettes (2 m)
      for (let y = y0 + 4; y < y1; y += 7) { g.fillStyle = 'rgba(40,52,46,0.55)'; g.fillRect(0, y, W, 2); g.fillStyle = 'rgba(210,222,214,0.18)'; g.fillRect(0, y + 2, W, 1); } // ribbels
      const gr = g.createLinearGradient(0, flip ? y0 : y1, 0, flip ? y1 : y0); gr.addColorStop(0, 'rgba(70,64,52,0.35)'); gr.addColorStop(0.35, 'rgba(70,64,52,0)'); g.fillStyle = gr; g.fillRect(0, y0, W, y1 - y0); }; // spatvuil onderaan
    const plinth = (v0, v1) => { const y0 = vy(v1), y1 = vy(v0); g.fillStyle = '#a6a49c'; g.fillRect(0, y0, W, y1 - y0); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y0, W, 2); for (let x = 0; x < W; x += W / 2) g.fillRect(x, y0, 2, y1 - y0); };
    plinth(0, 0.09); panel(0.09, 0.47, false); g.fillStyle = '#6d746f'; g.fillRect(0, vy(0.53), W, vy(0.47) - vy(0.53)); panel(0.53, 0.91, true); plinth(0.91, 1);
  }) }); if (m.map) m.map.wrapS = THREE.RepeatWrapping; m.name = 'noiseWall100'; return m; },
  fence: () => new THREE.MeshStandardMaterial({ map: canvasTexture(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.strokeStyle = '#4b5a4b'; g.lineWidth = 3; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }),
  lampOff: () => std({ color: 0x1a1a1a, roughness: 0.3 }),
  lampWarm: () => std({ color: 0xfff1c8, emissive: 0xffe0a0, emissiveIntensity: 0.0 }),
  grassBlade: () => null,
};
// 9.0 fase 3: bibliotheekmateriaal → gescande CC0-set (triplanair, echte tegelmaat). Ontbreekt de scan, dan het procedurele materiaal.
const SCAN = {
  // 9.8: ballast als grijze steenslag (de CC0-scan is bruin; gemiddeld sRGB 80/62/44)
  ballast: ['ballast', { rgb: [0.75, 1.08, 1.75], scale: 0.5, normalScale: 1.3 }], concrete: ['concrete', {}], concreteDark: ['concrete', { tint: 0x9a9a94 }],
  paving: ['paving', {}], asphalt: ['asphalt', { tint: 0xc8c8c8 }], brick: ['brick', {}], plaster: ['plaster', { tint: 0xf4efe6 }],
  roofTiles: ['roofTiles', { side: THREE.DoubleSide }], metal: ['metal', { tint: 0xb8bcc0 }], wood: ['wood', {}], noiseWall: ['concrete', { tint: 0x8c998c }],
  // 9.0 Real World Quality (Poly Haven, CC0): geleidetegels, staal, gegalvaniseerd staal, groen gelakt staal, roestige spoorstaven
  tactile: ['tactile', {}], steel: ['steel', { tint: 0x8a969b, metal: true }], galv: ['galv', { tint: 0xe4e8ea, metal: true }],
  steelGreen: ['steelGreen', {}], rail: ['rust', { tint: 0xc0b8b0, scale: 0.5 }],
};
export function mat(name) { if (!M[name]) { if (!defs[name]) throw new Error('mat ' + name); const sc = SCAN[name]; M[name] = (sc && scannedMaterial(sc[0], sc[1])) || defs[name](); } return M[name]; }
export function scanMat(set, opts = {}) { const k = 'scan:' + set + JSON.stringify(opts); if (!(k in M)) M[k] = scannedMaterial(set, opts); return M[k]; }
export function colorMat(hex, rough = 0.7, metal = 0.05, extra) { const k = 'c' + hex + '_' + rough + '_' + metal + (extra ? JSON.stringify(extra) : ''); if (!M[k]) M[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, ...(extra || {}) }); return M[k]; }
export function emissiveMat(hex, intensity = 2) { const k = 'e' + hex + '_' + intensity; if (!M[k]) M[k] = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: intensity, roughness: 0.4, toneMapped: true }); return M[k]; }
export function allMats() { return M; }

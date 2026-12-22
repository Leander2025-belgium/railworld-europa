// Gebouwen: archetypen met gevels waarvan de raamindeling per instance meeschaalt (geen uitgerekte ramen).
import * as THREE from 'three';
import { mulberry, hash2, clamp } from '../core/util.js';
import { gableGeo, hipGeo } from '../rendering/geo.js';
import { pbr } from '../rendering/textures.js';

// gevel-atlas: tegel = 1 traveebreedte × 1 verdieping; 4×4 tegels met variatie
function facadeTex(kind) {
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const e = document.createElement('canvas'); e.width = W; e.height = H; const ge = e.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const rnd = mulberry(kind.length * 31 + 7); const tw = W / 4, th = H / 4;
  const wallCol = { fach: '#efe8da', brick: '#ffffff', villa: '#f4f0e6', apt: '#f2f0ea', block: '#e9e9e6', office: '#9fb0bf', hall: '#d9d9d6', farm: '#ffffff', shop: '#f3efe6' }[kind] || '#eee';
  g.fillStyle = wallCol; g.fillRect(0, 0, W, H);
  if (kind === 'brick' || kind === 'farm') { for (let y = 0; y < H; y += 6) { g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, y, W, 1); for (let x = ((y / 6) % 2) * 9; x < W; x += 18) g.fillRect(x, y, 1, 6); } for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${120 + rnd() * 60},${40 + rnd() * 30},${30 + rnd() * 20},0.18)`; g.fillRect(rnd() * W, rnd() * H, 9, 5); } }
  else for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.04})`; g.fillRect(rnd() * W, rnd() * H, 3, 3); }
  for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) {
    const x0 = tx * tw, y0 = ty * th;
    if (kind === 'fach') { g.strokeStyle = '#4a2f1d'; g.lineWidth = 8; g.strokeRect(x0 + 4, y0 + 4, tw - 8, th - 8); g.beginPath(); g.moveTo(x0 + 4, y0 + th * 0.55); g.lineTo(x0 + tw - 4, y0 + th * 0.55); if ((tx + ty) % 2) { g.moveTo(x0 + 6, y0 + th - 6); g.lineTo(x0 + tw * 0.28, y0 + th * 0.55); } g.stroke(); }
    if (kind === 'office') { g.fillStyle = '#2f4a62'; g.fillRect(x0 + 3, y0 + 8, tw - 6, th - 16); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x0 + 3, y0 + 8, tw * 0.4, th - 16); g.fillStyle = '#8c99a6'; g.fillRect(x0, y0, tw, 8); const lit = rnd() < 0.5; if (lit) { ge.fillStyle = `hsl(${45 + rnd() * 15},70%,${55 + rnd() * 20}%)`; ge.fillRect(x0 + 3, y0 + 8, tw - 6, th - 16); } continue; }
    if (kind === 'hall') { g.fillStyle = '#aab0b4'; for (let i = 0; i < 8; i++) g.fillRect(x0 + i * tw / 8, y0, 2, th); if (ty === 0) { g.fillStyle = '#3b4c5a'; g.fillRect(x0 + 6, y0 + 10, tw - 12, th * 0.3); } continue; }
    const ww = tw * (kind === 'block' ? 0.55 : kind === 'apt' ? 0.48 : 0.4), wh = th * (kind === 'block' ? 0.45 : 0.52), wx = x0 + (tw - ww) / 2, wy = y0 + th * 0.24;
    const door = ty === 3 && tx === 1 && kind !== 'block' && kind !== 'apt';
    if (door) { g.fillStyle = '#5a3a24'; g.fillRect(x0 + tw * 0.32, y0 + th * 0.28, tw * 0.36, th * 0.72); continue; }
    g.fillStyle = kind === 'brick' || kind === 'farm' ? '#efe9dc' : '#fafafa'; g.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
    // 9.8: winkelpuien op de begane grond (appartementen/blokken), luiken, gordijnen en bloembakken – minder herhaling
    if ((kind === 'apt' || kind === 'block' || kind === 'shop') && ty === 3 && rnd() < 0.7) { const aw = ['#7a2e3a', '#1f4e79', '#2f6b4f', '#8a6a2a', '#4a4a4a'][(rnd() * 5) | 0];
      g.fillStyle = '#223140'; g.fillRect(x0 + 4, y0 + th * 0.3, tw - 8, th * 0.66); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(x0 + 4, y0 + th * 0.3, (tw - 8) * 0.4, th * 0.66);
      g.fillStyle = aw; g.fillRect(x0 + 2, y0 + th * 0.18, tw - 4, th * 0.12); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? aw : 'rgba(255,255,255,0.75)'; g.fillRect(x0 + 2 + i * (tw - 4) / 6, y0 + th * 0.18, (tw - 4) / 6, th * 0.05); }
      if (rnd() < 0.6) { ge.fillStyle = `hsl(${40 + rnd() * 10},80%,${60 + rnd() * 15}%)`; ge.fillRect(x0 + 4, y0 + th * 0.3, tw - 8, th * 0.66); } continue; }
    const glassC = ['#2d3e4e', '#33424f', '#2a3a48', '#3a4550'][(rnd() * 4) | 0];
    g.fillStyle = glassC; g.fillRect(wx, wy, ww, wh); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(wx, wy, ww * 0.45, wh);
    if (rnd() < 0.45) { g.fillStyle = ['rgba(235,225,205,0.55)', 'rgba(200,210,220,0.45)', 'rgba(220,190,170,0.5)'][(rnd() * 3) | 0]; const cw = ww * (0.18 + rnd() * 0.2); g.fillRect(wx, wy, cw, wh); g.fillRect(wx + ww - cw, wy, cw, wh); } // gordijnen
    if ((kind === 'villa' || kind === 'fach' || kind === 'farm') && rnd() < 0.4) { g.fillStyle = ['#2f5d3a', '#5a3a24', '#3b4f6b', '#7a7468'][(rnd() * 4) | 0]; g.fillRect(wx - 5 - ww * 0.32, wy - 3, ww * 0.3, wh + 6); g.fillRect(wx + ww + 5, wy - 3, ww * 0.3, wh + 6); } // luiken
    if (kind !== 'office' && rnd() < 0.18) { g.fillStyle = '#5a4030'; g.fillRect(wx - 2, wy + wh + 6, ww + 4, 7); for (let i = 0; i < 6; i++) { g.fillStyle = ['#c0392b', '#e67e22', '#f1c40f', '#8e44ad', '#ecf0f1'][(rnd() * 5) | 0]; g.beginPath(); g.arc(wx + 4 + i * ww / 6, wy + wh + 4, 4, 0, 7); g.fill(); } } // bloembak
    g.fillStyle = 'rgba(40,35,30,0.06)'; g.fillRect(wx + ww * 0.15, wy + wh + 9, ww * 0.7, th * 0.2); // regenstreep onder de vensterbank
    g.fillStyle = '#fafafa'; g.fillRect(wx + ww / 2 - 2, wy, 4, wh); g.fillRect(wx, wy + wh * 0.35, ww, 3);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(wx - 6, wy + wh + 5, ww + 12, 4);
    if (kind === 'apt' && ty < 3 && tx % 2 === 0) { g.fillStyle = '#c9c4ba'; g.fillRect(x0 + 6, y0 + th * 0.62, tw - 12, th * 0.3); }
    if (rnd() < 0.42) { ge.fillStyle = `hsl(${36 + rnd() * 14},85%,${50 + rnd() * 22}%)`; ge.fillRect(wx, wy, ww, wh); }
  }
  // 9.8: verwering – donkerder naar de plint, lichte vlekken
  { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); for (let i = 0; i < 4; i++) { gr.addColorStop((i + 0.8) / 4, 'rgba(40,36,30,0.07)'); gr.addColorStop(Math.min(1, (i + 1) / 4), 'rgba(0,0,0,0)'); } g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const te = new THREE.CanvasTexture(e); te.colorSpace = THREE.SRGBColorSpace; te.wrapS = te.wrapT = THREE.RepeatWrapping;
  return [t, te];
}
// UV-schaling vanuit de instance-schaal (traveebreedte bay, verdiepinghoogte floor)
function scaledUV(m, bay, floor) {
  m.userData.uvScale = [bay, floor]; // 9.0: WebGPU-omzetting (nodeMats)
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_INSTANCING
      float isx = length(instanceMatrix[0].xyz), isy = length(instanceMatrix[1].xyz), isz = length(instanceMatrix[2].xyz);
      float horiz = abs(normal.x) > 0.5 ? isz : isx;
      vec2 sc = vec2(horiz / ${bay.toFixed(2)} * 0.25, isy / ${floor.toFixed(2)} * 0.25);
      #if defined(USE_MAP)
      vMapUv = uv * sc;
      #endif
      #if defined(USE_EMISSIVEMAP)
      vEmissiveMapUv = uv * sc;
      #endif
    #endif`);
  };
  m.customProgramCacheKey = () => 'suv' + bay + '_' + floor;
  return m;
}
export const NIGHT = { windows: 0 };
let ARCH = null;
export function archetypes() {
  if (ARCH) return ARCH;
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const mk = (kind, bay, floor) => { const [t, e] = facadeTex(kind); const m = scaledUV(new THREE.MeshStandardMaterial({ map: t, emissiveMap: e, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.9 }), bay, floor); return m; };
  const flat = new THREE.MeshStandardMaterial({ color: 0x6d6d6a, roughness: 0.95 });
  const roofM = pbr('roofTiles', { side: THREE.DoubleSide }); roofM.roughness = 0.8;
  const mats = { fach: mk('fach', 3.2, 2.8), brick: mk('brick', 3.4, 3), villa: mk('villa', 3.6, 3.2), apt: mk('apt', 3.4, 2.9), block: mk('block', 3.6, 2.8), office: mk('office', 3, 3.5), hall: mk('hall', 12, 7), farm: mk('farm', 4.2, 3.4), shop: mk('shop', 4, 3.6) };
  ARCH = { box, gable: gableGeo(), hip: hipGeo(), mats, flat, roofM };
  return ARCH;
}
const WALL = { fach: [0xffffff, 0xf3ead8, 0xece2cc], brick: [0xb5583e, 0xa04a34, 0xc06a4a, 0x8f4433, 0x9e5a42], villa: [0xffffff, 0xf3e7cf, 0xe8d6b8, 0xdfe6ea, 0xf2d5c4], apt: [0xf2efe8, 0xe9dcc7, 0xd6dde3, 0xece3d3], block: [0xe6e6e2, 0xd9dcd6, 0xeae4d8], office: [0xffffff, 0xdfe8f0, 0xc8d4de], hall: [0xd5d7d8, 0xbfc5c9, 0x9aa8b2], farm: [0xa64b33, 0x8f4433, 0xb5583e], shop: [0xf3efe6, 0xe9dcc7] };
const ROOF = [0x9a3b26, 0x7a2f22, 0xa8452c, 0x4b4f55, 0x5a2a20, 0x8c4a2f, 0x3f4247];
// stedelijkheid 0..1 in de buurt van stations/dorpen
export function urbanity(W, s, lat) {
  let u = 0;
  for (const st of W.infra.stations) { if (!st.passenger) continue; const R = st.layout === 'hbf' ? 2600 : st.cat >= 2 ? 1200 : 520; const d = Math.hypot(s - st.s, lat * 1.2); u = Math.max(u, clamp(1 - d / R, 0, 1) * (st.layout === 'hbf' ? 1 : st.cat >= 2 ? 0.8 : 0.55)); }
  for (const v of W.route.villages) { const d = Math.hypot(s - v.s, lat * 1.2); u = Math.max(u, clamp(1 - d / 450, 0, 1) * 0.5); }
  return u;
}
export function buildBuildings(W, ch, group, opts) {
  const A = archetypes(), rnd = mulberry(Math.floor(ch.s0) * 13 + 1); const L = {}; const push = (k, m, c) => (L[k] = L[k] || []).push([m, c]);
  const tmp = new THREE.Object3D(), col = new THREE.Color(); const cell = 26; const placed = [];
  const isHbf = W.infra.stations.find(st => st.layout === 'hbf' && Math.abs(st.s - (ch.s0 + ch.s1) / 2) < 3000);
  for (let s = ch.s0 + cell / 2; s < ch.s1; s += cell) for (let side = -1; side <= 1; side += 2) {
    const cov = side > 0 ? ch.covR : ch.covL;
    for (let lat = 30; lat < cov - 15; lat += cell) {
      const u = urbanity(W, s, side * lat); const farm = hash2(Math.floor(s / 900), side * 7 + Math.floor(lat / 400)) < 0.06 && lat > 120 && lat < 700;
      if (u < 0.05 && !farm) continue;
      if (rnd() > Math.max(u * 1.15, farm ? 0.25 : 0) * opts.density) continue;
      const ss = s + (rnd() - 0.5) * cell * 0.4, ll = side * (lat + (rnd() - 0.5) * cell * 0.4);
      const p = ch.sample(ss, ll); if (!p || opts.blocked(p.wx, p.wz, ss, ll)) continue;
      let kind, w, d, h, roof;
      if (farm && u < 0.2) { kind = 'farm'; w = 22 + rnd() * 8; d = 14 + rnd() * 3; h = 4.5; roof = 'hip'; }
      else if (isHbf && u > 0.55) { const r = rnd(); if (r < 0.15 && u > 0.75) { kind = 'office'; w = 18 + rnd() * 14; d = 18 + rnd() * 10; h = 30 + rnd() * 50; roof = null; } else if (r < 0.65) { kind = 'apt'; w = 20 + rnd() * 16; d = 12 + rnd() * 3; h = 3 * (4 + Math.floor(rnd() * 3)); roof = rnd() < 0.6 ? 'gable' : null; } else { kind = 'block'; w = 24 + rnd() * 20; d = 12 + rnd() * 4; h = 2.8 * (5 + Math.floor(rnd() * 5)); roof = null; } }
      else if (u > 0.45 && rnd() < 0.35) { kind = rnd() < 0.5 ? 'apt' : 'shop'; w = 14 + rnd() * 10; d = 11 + rnd() * 3; h = kind === 'shop' ? 7 + rnd() * 4 : 9 + rnd() * 4; roof = 'gable'; }
      else if (u > 0.3 && rnd() < 0.08) { kind = 'hall'; w = 30 + rnd() * 25; d = 18 + rnd() * 12; h = 7 + rnd() * 3; roof = null; }
      else { const r = rnd(); kind = r < 0.38 ? 'fach' : r < 0.72 ? 'brick' : 'villa'; w = 9 + rnd() * 5; d = 8 + rnd() * 3; h = 2.8 * (1 + Math.floor(rnd() * 2)) + 0.6; roof = rnd() < 0.75 ? 'gable' : 'hip'; }
      // overlap vermijden
      const rr = Math.max(w, d) * 0.62; if (placed.some(q => Math.hypot(q[0] - p.x, q[1] - p.z) < rr + q[2])) continue; placed.push([p.x, p.z, rr]);
      const yaw = p.yaw + (rnd() < 0.7 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.08;
      tmp.position.set(p.x, p.y - 0.4, p.z); tmp.rotation.set(0, yaw, 0); tmp.scale.set(w, h + 0.4, d); tmp.updateMatrix();
      col.set(WALL[kind][Math.floor(rnd() * WALL[kind].length)]).offsetHSL((rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.08); push(kind, tmp.matrix.clone(), col.clone()); // 9.8: kleurspreiding per gebouw
      if (roof) { const rh = kind === 'farm' ? 7 : Math.min(w, d) * (0.35 + rnd() * 0.2); tmp.position.y = p.y + h; tmp.scale.set(w + 0.8, rh, d + 1.0); tmp.updateMatrix(); col.set(ROOF[Math.floor(rnd() * ROOF.length)]); if (opts.snow > 0.3) col.lerp(new THREE.Color(0.92, 0.93, 0.95), opts.snow * 0.8); push(roof === 'hip' ? 'hipR' : 'gableR', tmp.matrix.clone(), col.clone()); }
      else { tmp.position.y = p.y + h; tmp.scale.set(w, 0.4, d); tmp.updateMatrix(); col.setRGB(0.42, 0.42, 0.4); if (opts.snow > 0.3) col.setRGB(0.85, 0.86, 0.88); push('flatR', tmp.matrix.clone(), col.clone()); }
      if (roof === 'gable' && rnd() < 0.5) { tmp.position.set(p.x + Math.cos(yaw) * w * 0.25, p.y + h + 1.2, p.z - Math.sin(yaw) * w * 0.25); tmp.rotation.set(0, yaw, 0); tmp.scale.set(0.7, 2.8, 0.7); tmp.updateMatrix(); push('chimney', tmp.matrix.clone(), new THREE.Color(0.5, 0.25, 0.2)); }
    }
  }
  const geo = { gableR: A.gable, hipR: A.hip, flatR: A.box, chimney: A.box };
  const out = [];
  for (const k in L) {
    const list = L[k]; const g = geo[k] || A.box; const m = k === 'gableR' || k === 'hipR' ? A.roofM : k === 'flatR' || k === 'chimney' ? A.flat : [A.mats[k], A.mats[k], A.flat, A.flat, A.mats[k], A.mats[k]];
    const im = new THREE.InstancedMesh(g, m, list.length); list.forEach(([mm, c], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, c); }); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); out.push(im);
  }
  return out;
}
export function setNightWindows(f) { const A = archetypes(); for (const k in A.mats) A.mats[k].emissiveIntensity = f; NIGHT.windows = f; }

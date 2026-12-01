// Vegetatie: procedurele boomsoorten (instanced, windbeweging), gras en bloemen. Seizoensafhankelijke kleuren.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry, hash2, clamp } from '../core/util.js';
import { canvasTexture } from '../rendering/textures.js';

export const WIND = { time: { value: 0 }, strength: { value: 0.4 } };
function windify(m, amp = 1) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WIND.time; sh.uniforms.uWind = WIND.strength;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
      vec3 ip = vec3(0.0);
      #endif
      float hgt = max(position.y - 1.5, 0.0);
      float ph = uTime * 1.7 + ip.x * 0.07 + ip.z * 0.05;
      transformed.x += sin(ph) * hgt * 0.018 * uWind * ${amp.toFixed(2)} + sin(ph * 3.1 + position.x) * 0.03 * uWind * ${amp.toFixed(2)};
      transformed.z += cos(ph * 0.8) * hgt * 0.012 * uWind * ${amp.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => 'wind' + amp;
  return m;
}
function colorize(g, rgb) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i); const sh = rgb.shade ? clamp(0.65 + y * rgb.shade, 0.55, 1.1) : 1; c[i * 3] = rgb[0] * sh; c[i * 3 + 1] = rgb[1] * sh; c[i * 3 + 2] = rgb[2] * sh; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function blob(r, detail, rnd, sx = 1, sy = 1, sz = 1) { const g = new THREE.IcosahedronGeometry(r, detail); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.82 + rnd() * 0.32; p.setXYZ(i, p.getX(i) * k * sx, p.getY(i) * k * sy, p.getZ(i) * k * sz); } g.computeVertexNormals(); return g; }
const LIN = (r, g, b) => [Math.pow(r, 2.2), Math.pow(g, 2.2), Math.pow(b, 2.2)];
const BARK = LIN(0.33, 0.25, 0.18), BIRCH = LIN(0.85, 0.84, 0.8);
function strip(g) { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color'].includes(k)) n.deleteAttribute(k); return n; }

let TYPES = null;
export function treeTypes() {
  if (TYPES) return TYPES; const rnd = mulberry(5);
  const make = (parts) => mergeGeometries(parts.map(strip));
  const trunk = (h, r0, r1, col) => { const g = new THREE.CylinderGeometry(r1, r0, h, 7, 1); g.translate(0, h / 2, 0); return colorize(g, col); };
  const leaf = [1, 1, 1]; leaf.shade = 0.07;
  TYPES = {
    oak: make([trunk(4.5, 0.38, 0.24, BARK), ...[[0, 7.5, 0, 3.6], [1.6, 6.6, 0.8, 2.6], [-1.5, 6.8, -0.6, 2.8], [0.3, 9.2, -0.5, 2.4], [-0.6, 6.2, 1.5, 2.3]].map(([x, y, z, r]) => { const g = blob(r, 1, rnd, 1, 0.85, 1); g.translate(x, y, z); return colorize(g, leaf); })]),
    beech: make([trunk(6, 0.3, 0.2, LIN(0.45, 0.43, 0.4)), ...[[0, 9, 0, 3.2], [1.2, 7.6, 0.6, 2.4], [-1.2, 8, -0.5, 2.5], [0, 11, 0, 2.2]].map(([x, y, z, r]) => { const g = blob(r, 1, rnd, 1, 1.05, 1); g.translate(x, y, z); return colorize(g, leaf); })]),
    birch: make([trunk(8, 0.16, 0.1, BIRCH), ...[[0, 9, 0, 1.9], [0.6, 7.4, 0.3, 1.5], [-0.4, 10.6, -0.2, 1.3]].map(([x, y, z, r]) => { const g = blob(r, 1, rnd, 0.9, 1.3, 0.9); g.translate(x, y, z); return colorize(g, leaf); })]),
    spruce: make([trunk(3, 0.25, 0.18, BARK), ...[0, 1, 2, 3, 4].map(i => { const g = new THREE.ConeGeometry(2.6 - i * 0.45, 3.6, 8); g.translate(0, 3.2 + i * 2.1, 0); return colorize(g, leaf); })]),
    pine: make([trunk(10, 0.28, 0.2, LIN(0.48, 0.3, 0.2)), ...[[0, 11.5, 0, 2.6], [1.3, 10.6, 0.5, 1.8], [-1.2, 11, -0.6, 1.9]].map(([x, y, z, r]) => { const g = blob(r, 1, rnd, 1.2, 0.6, 1.2); g.translate(x, y, z); return colorize(g, leaf); })]),
    bush: make([...[[0, 0.9, 0, 1.3], [0.8, 0.7, 0.4, 1.0], [-0.7, 0.8, -0.3, 1.0]].map(([x, y, z, r]) => { const g = blob(r, 1, rnd, 1, 0.8, 1); g.translate(x, y, z); return colorize(g, leaf); })]),
    bare: make([trunk(5, 0.35, 0.22, BARK), ...[0, 1, 2, 3, 4, 5].map(i => { const a = i * 1.05; const g = new THREE.CylinderGeometry(0.06, 0.12, 4, 5); g.translate(0, 2, 0); g.rotateZ(0.7); g.rotateY(a); g.translate(0, 4.2 + (i % 3) * 0.8, 0); return colorize(g, BARK); })]),
  };
  return TYPES;
}
let MATS = null;
export function vegMats() {
  if (MATS) return MATS;
  const tree = windify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: false }), 1);
  const grassTex = canvasTexture(128, 128, (g) => { g.clearRect(0, 0, 128, 128); for (let i = 0; i < 46; i++) { const x = Math.random() * 128, h = 60 + Math.random() * 66, w = 2 + Math.random() * 3; const grd = g.createLinearGradient(0, 128, 0, 128 - h); grd.addColorStop(0, '#41552a'); grd.addColorStop(1, '#9fb65d'); g.fillStyle = grd; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + (Math.random() - 0.5) * 20, 128 - h * 0.6, x + (Math.random() - 0.5) * 18, 128 - h); g.lineTo(x + w, 128); g.fill(); } });
  const grass = windify(new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 }), 2.5);
  const flowerTex = canvasTexture(64, 64, (g) => { g.clearRect(0, 0, 64, 64); for (let i = 0; i < 9; i++) { const x = 6 + Math.random() * 52, y = 8 + Math.random() * 30; g.strokeStyle = '#4a6b2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 64); g.lineTo(x, y); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } });
  const flowers = windify(new THREE.MeshStandardMaterial({ map: flowerTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }), 2.5);
  MATS = { tree, grass, flowers }; return MATS;
}
let GG = null;
function grassGeo() { if (GG) return GG; const a = new THREE.PlaneGeometry(1.4, 0.7); a.translate(0, 0.35, 0); const b = a.clone().rotateY(Math.PI / 2); const c = a.clone().rotateY(Math.PI / 4); GG = mergeGeometries([a, b, c]); return GG; }
const SEAS = {
  spring: { leaf: [0.42, 0.62, 0.22], conifer: [0.2, 0.33, 0.16], birch: [0.55, 0.72, 0.3], bloom: 0.25, flowers: [1, 0.95, 0.95] },
  summer: { leaf: [0.28, 0.45, 0.17], conifer: [0.17, 0.29, 0.14], birch: [0.4, 0.58, 0.2], bloom: 0, flowers: [0.95, 0.85, 0.2] },
  autumn: { leaf: [0.75, 0.45, 0.12], conifer: [0.18, 0.28, 0.14], birch: [0.86, 0.7, 0.2], bloom: 0, flowers: [0.7, 0.5, 0.3] },
  winter: { leaf: null, conifer: [0.16, 0.24, 0.14], birch: null, bloom: 0, flowers: null }
};
// bomen/gras plaatsen in een chunk. sample(s,lat) → {x,y,z} (chunk-lokaal), dens(x,z,lat) bosdichtheid
export function buildVegetation(ctx, ch, group, opts) {
  const { season, snow, density, grass } = opts; const S = SEAS[season] || SEAS.summer; const T = treeTypes(), M = vegMats();
  const rnd = mulberry(Math.floor(ch.s0) * 7 + 3); const lists = {}; const push = (t, m) => (lists[t] = lists[t] || []).push(m);
  const tmp = new THREE.Object3D(); const col = new THREE.Color();
  const heathy = ch.s0 > 88000 && ch.s0 < 135000;
  const step = 9 / Math.sqrt(Math.max(0.15, density));
  for (let s = ch.s0; s < ch.s1; s += step) for (let side = -1; side <= 1; side += 2) {
    const cov = side > 0 ? ch.covR : ch.covL;
    for (let lat = 14 + rnd() * step; lat < cov - 6; lat += step * (1 + lat / 500)) {
      const ss = s + (rnd() - 0.5) * step, ll = side * (lat + (rnd() - 0.5) * step * 0.8);
      const p = ch.sample(ss, ll); if (!p) continue;
      if (opts.blocked(p.wx, p.wz, ss, ll)) continue;
      const f = ctx.terrain.forestDensity(p.wx, p.wz, Math.abs(ll));
      const hedge = Math.abs(((p.wx * 0.37 + p.wz * 0.93) % 170 + 170) % 170 - 85) < 3 && hash2(Math.floor(p.wx / 170), Math.floor(p.wz / 120)) < 0.5;
      const prob = f > 0.5 ? 0.85 : hedge ? 0.6 : 0.025;
      if (rnd() > prob) continue;
      let type; const r = rnd();
      if (heathy) type = r < 0.55 ? 'pine' : r < 0.72 ? 'birch' : r < 0.85 ? 'spruce' : 'oak';
      else type = f > 0.5 ? (r < 0.35 ? 'spruce' : r < 0.6 ? 'beech' : r < 0.8 ? 'oak' : r < 0.9 ? 'birch' : 'pine') : (r < 0.45 ? 'oak' : r < 0.7 ? 'bush' : r < 0.85 ? 'birch' : 'beech');
      let base = (type === 'spruce' || type === 'pine') ? S.conifer : type === 'birch' ? S.birch : S.leaf;
      if (!base) { if (type === 'bush') continue; type = 'bare'; base = [1, 1, 1]; }
      const sc = 0.75 + rnd() * 0.55;
      tmp.position.set(p.x, p.y - 0.15, p.z); tmp.rotation.set(0, rnd() * 6.28, 0); tmp.scale.set(sc, sc * (0.85 + rnd() * 0.3), sc); tmp.updateMatrix();
      const v = 0.85 + rnd() * 0.3; col.setRGB(base[0] * v, base[1] * v, base[2] * v);
      if (season === 'autumn' && type !== 'spruce' && type !== 'pine') col.offsetHSL((rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.1);
      if (snow > 0.3 && type !== 'bare') col.lerp(new THREE.Color(0.9, 0.92, 0.95), snow * 0.45);
      push(type, [tmp.matrix.clone(), col.clone()]);
    }
  }
  const meshes = [];
  for (const t in lists) { const L = lists[t]; const im = new THREE.InstancedMesh(T[t], M.tree, L.length); L.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); }); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); meshes.push(im); }
  // gras + bloemen langs de baan
  if (grass > 0 && season !== 'winter') {
    const n = Math.floor((ch.s1 - ch.s0) * 1.6 * grass); const gm = []; const fm = [];
    for (let i = 0; i < n; i++) {
      const ss = ch.s0 + rnd() * (ch.s1 - ch.s0), side = rnd() < 0.5 ? -1 : 1, ll = side * (8.5 + Math.pow(rnd(), 1.6) * 40); const p = ch.sample(ss, ll); if (!p || opts.blocked(p.wx, p.wz, ss, ll, true)) continue;
      tmp.position.set(p.x, p.y - 0.05, p.z); tmp.rotation.set(0, rnd() * 6.28, 0); const sc = 0.7 + rnd() * 0.8; tmp.scale.set(sc, sc * (snow > 0.3 ? 0.4 : 1), sc); tmp.updateMatrix();
      const tint = season === 'autumn' ? [0.95, 0.8, 0.5] : [0.85 + rnd() * 0.2, 0.9 + rnd() * 0.15, 0.7 + rnd() * 0.2];
      if (S.flowers && rnd() < (season === 'spring' ? 0.18 : 0.08)) fm.push([tmp.matrix.clone(), new THREE.Color(...(rnd() < 0.5 ? S.flowers : [0.9, 0.3, 0.35]))]); else gm.push([tmp.matrix.clone(), new THREE.Color(...tint)]);
    }
    for (const [L, m] of [[gm, M.grass], [fm, M.flowers]]) { if (!L.length) continue; const im = new THREE.InstancedMesh(grassGeo(), m, L.length); L.forEach(([mm, c], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, c); }); im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); meshes.push(im); }
  }
  return meshes;
}

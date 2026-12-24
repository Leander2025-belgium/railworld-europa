// Vegetatie: procedurele boomsoorten (instanced, windbeweging), gras en bloemen. Seizoensafhankelijke kleuren.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry, hash2, clamp } from '../core/util.js';
import { canvasTexture } from '../rendering/textures.js';
import { treeLibrary, buildTreeInstances } from './trees.js';
import { LC, regionOf } from './landcover.js';
import { regionAtS } from './continental.js';

export const WIND = { time: { value: 0 }, strength: { value: 0.4 } };
// windsterkte in de shader (0 = windstil … ±1,6 = storm), met vlagen; volgt het weer (weer.s.wind, zelf al traag geïnterpoleerd)
export function windFromWeather(W, s, t = W.time.value) { const w = Math.max(0, s?.wind ?? 0.25), gust = 1 + 0.25 * Math.max(0, Math.sin(t * 0.21) * Math.sin(t * 0.53 + 1.3)) * Math.min(1, w * 1.5); W.strength.value = (0.08 + w * 1.15) * gust; return W.strength.value; }
function windify(m, amp = 1) {
  m.userData.wind = amp; // 9.0: WebGPU-omzetting (nodeMats)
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
  // 9.8: fijnere grasbundels (256 px, ~150 sprieten in drie kleurgroepen, enkele aren) – minder kunstmatige "kaarten"
  const grassTex = canvasTexture(256, 256, (g) => { g.clearRect(0, 0, 256, 256); const C = [['#3a4a24', '#8ea552'], ['#45542a', '#a8b45e'], ['#4d4f2a', '#b5ad6a']];
    for (let i = 0; i < 150; i++) { const x = 8 + Math.random() * 240, h = 70 + Math.random() * 180 * (0.6 + 0.4 * Math.sin(x / 40) ** 2), w = 1 + Math.random() * 2.2, c = C[(Math.random() * (i % 7 ? 2 : 3)) | 0]; const grd = g.createLinearGradient(0, 256, 0, 256 - h); grd.addColorStop(0, c[0]); grd.addColorStop(1, c[1]); g.fillStyle = grd; const bx = (Math.random() - 0.5) * 46;
      g.beginPath(); g.moveTo(x - w, 256); g.quadraticCurveTo(x + bx * 0.3, 256 - h * 0.6, x + bx, 256 - h); g.quadraticCurveTo(x + bx * 0.3 + w * 0.4, 256 - h * 0.6, x + w, 256); g.fill();
      if (i % 19 === 0) { g.fillStyle = '#b9a873'; g.beginPath(); g.ellipse(x + bx, 256 - h - 6, 2.2, 9, bx * 0.01, 0, 7); g.fill(); } } });
  const grass = windify(new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 }), 2.5);
  const flowerTex = canvasTexture(64, 64, (g) => { g.clearRect(0, 0, 64, 64); for (let i = 0; i < 9; i++) { const x = 6 + Math.random() * 52, y = 8 + Math.random() * 30; g.strokeStyle = '#4a6b2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 64); g.lineTo(x, y); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } });
  const flowers = windify(new THREE.MeshStandardMaterial({ map: flowerTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }), 2.5);
  MATS = { tree, grass, flowers }; return MATS;
}
let GG = null;
function grassGeo() { if (GG) return GG; const a = new THREE.PlaneGeometry(1.8, 0.75); a.translate(0, 0.37, 0); /* 9.8: bredere bundels */ const b = a.clone().rotateY(Math.PI / 2); const c = a.clone().rotateY(Math.PI / 4); GG = mergeGeometries([a, b, c]); return GG; }
const SEAS = {
  spring: { leaf: [0.42, 0.62, 0.22], conifer: [0.2, 0.33, 0.16], birch: [0.55, 0.72, 0.3], bloom: 0.25, flowers: [1, 0.95, 0.95] },
  summer: { leaf: [0.28, 0.45, 0.17], conifer: [0.17, 0.29, 0.14], birch: [0.4, 0.58, 0.2], bloom: 0, flowers: [0.95, 0.85, 0.2] },
  autumn: { leaf: [0.75, 0.45, 0.12], conifer: [0.18, 0.28, 0.14], birch: [0.86, 0.7, 0.2], bloom: 0, flowers: [0.7, 0.5, 0.3] },
  winter: { leaf: null, conifer: [0.16, 0.24, 0.14], birch: null, bloom: 0, flowers: null }
};
// soortenmix per regio en landgebruik (aandelen; gebaseerd op de typische bosbeelden van die streken)
const MIX = {
  flanders: { forest: { oak: 3, beech: 2, birch: 1.5, pine: 1.5, poplar: 1, chestnut: 1 }, park: { oak: 2, beech: 1, chestnut: 2, poplar: 1, birch: 1 }, garden: { fruit: 3, birch: 2, oak: 1, spruce: 1, willow: 1 }, wet: { willow: 3, poplar: 2, birch: 1 }, line: { poplar: 3, willow: 2, oak: 1 } },
  'germany-north': { forest: { pine: 3.5, oak: 2, beech: 2, birch: 1.5, spruce: 1 }, park: { oak: 2, beech: 2, chestnut: 1, birch: 1 }, garden: { fruit: 2, birch: 2, spruce: 1, oak: 1 }, wet: { willow: 2, birch: 2, poplar: 1 }, line: { oak: 2, birch: 2, poplar: 1 } },
  denmark: { forest: { beech: 4.5, oak: 2, spruce: 2, birch: 1.5 }, park: { beech: 2, oak: 2, chestnut: 1 }, garden: { fruit: 2, birch: 2, spruce: 1 }, wet: { willow: 2, birch: 2 }, line: { beech: 1, oak: 1, poplar: 1 } },
  ardennes: { forest: { spruce: 4.5, beech: 3, oak: 1.5, birch: 1 }, park: { beech: 2, oak: 1, chestnut: 1 }, garden: { fruit: 3, spruce: 1, birch: 1 }, wet: { willow: 2, birch: 2 }, line: { oak: 1, beech: 1 } },
  alpine: { forest: { spruce: 6.5, pine: 2, birch: 1 }, park: { spruce: 1, birch: 1 }, garden: { fruit: 1, spruce: 2, birch: 1 }, wet: { willow: 1, birch: 2 }, line: { spruce: 1, birch: 1 } },
  'alpine-low': { forest: { spruce: 4, beech: 3, pine: 2, birch: 1 }, park: { beech: 2, chestnut: 1, spruce: 1 }, garden: { fruit: 2, spruce: 1, birch: 1 }, wet: { willow: 2, birch: 1 }, line: { birch: 1, beech: 1 } },
};
const pick = (mix, r) => { let t = 0; for (const k in mix) t += mix[k]; let x = r * t; for (const k in mix) { x -= mix[k]; if (x <= 0) return k; } return Object.keys(mix)[0]; };
// bomen/gras plaatsen in een chunk. Met landgebruik (OSM): bossen, parken, tuinen, boomgaarden, rijen langs sloten en wegen.
// 10.0: boom-LOD per chunk op afstand d (m, tot de dichtstbijzijnde chunkrand langs het spoor) met hysterese; true = omgeschakeld
export function treeLodSwitch(tl, d, dist = 700, hyst = 80) {
  if (!tl || !tl.far.length) return false; const far = tl.isFar ? d > dist - hyst : d > dist; if (far === tl.isFar) return false;
  tl.isFar = far; for (const m of tl.near) m.visible = !far; for (const m of tl.far) m.visible = far; return true;
}
export function buildVegetation(ctx, ch, group, opts) {
  const { season, snow, density, grass } = opts; const S = SEAS[season] || SEAS.summer, M = vegMats();
  const lib = treeLibrary(opts.renderer || null, season); const lc = ctx.lc; const R = ctx.route; const region = regionOf(...regionAtS(R, (ch.s0 + ch.s1) / 2)); const MX = MIX[region] || MIX.flanders;
  const rnd = mulberry(Math.floor(ch.s0) * 7 + 3); const trees = []; const tmp = new THREE.Object3D();
  const step = 8 / Math.sqrt(Math.max(0.15, density));
  const parcelEdge = (x, z, c) => { const v0 = lc.variant(x, z); for (const [dx, dz] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) { const c2 = lc.at(x + dx, z + dz); if (c2 && (c2 !== c || lc.variant(x + dx, z + dz) !== v0) && c2 !== LC.road && c2 !== LC.water) return true; } return false; };
  const near = (x, z, cls, v, r) => { for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const c = lc.at(x + dx, z + dz); if (c === cls && (v == null || lc.variant(x + dx, z + dz) === v)) return true; } return false; };
  for (let s = ch.s0; s < ch.s1; s += step) for (let side = -1; side <= 1; side += 2) {
    const cov = side > 0 ? ch.covR : ch.covL;
    for (let lat = 12 + rnd() * step; lat < cov - 6; lat += step * (1 + lat / 420)) {
      const ss = s + (rnd() - 0.5) * step, ll = side * (lat + (rnd() - 0.5) * step * 0.8);
      const p = ch.sample(ss, ll); if (!p) continue;
      if (opts.blocked(p.wx, p.wz, ss, ll)) continue;
      let kind = null, prob = 0; const r = rnd(), al = Math.abs(ll);
      if (lc && lc.has(p.wx, p.wz)) {
        const c = lc.at(p.wx, p.wz);
        switch (c) {
          case LC.forest: prob = 0.9; kind = pick(MX.forest, r); break;
          case LC.scrub: prob = 0.4; kind = r < 0.6 ? 'shrub' : pick(MX.forest, rnd()); break;
          case LC.wetland: prob = 0.3; kind = r < 0.5 ? 'shrub' : pick(MX.wet, rnd()); break;
          case LC.park: case LC.cemetery: prob = 0.2; kind = pick(MX.park, r); break;
          case LC.garden: case LC.residential: prob = 0.06; kind = r < 0.35 ? 'shrub' : pick(MX.garden, rnd()); break;
          case LC.orchard: prob = 0.55; kind = 'fruit'; break;
          case LC.meadow: case LC.farmland: case LC.farmyard: case LC.sport: {
            if (near(p.wx, p.wz, LC.water, 1, 6)) { prob = c === LC.farmland ? 0.12 : 0.3; kind = pick(MX.line, r); } // rij bomen langs een sloot (knotwilgen/populieren)
            else if (near(p.wx, p.wz, LC.road, null, 9)) { prob = 0.1; kind = pick(MX.line, r); }
            else if (c === LC.farmyard) { prob = 0.12; kind = pick(MX.garden, r); }
            else if (al < 650 && parcelEdge(p.wx, p.wz, c)) { prob = 0.3; kind = r < 0.72 ? 'shrub' : pick(MX.line, rnd()); } // 9.8: houtwallen/hagen op perceelgrenzen (geen kale overgang veld→veld)
            else { prob = 0.005; kind = r < 0.5 ? 'oak' : pick(MX.park, rnd()); }
            break; }
          default: prob = 0;
        }
      } else { // geen kaartdata: procedureel (zoals v3)
        const f = ctx.terrain.forestDensity(p.wx, p.wz, al); prob = f > 0.5 ? 0.85 : 0.02; kind = f > 0.5 ? pick(MX.forest, r) : pick(MX.park, r);
      }
      if (p.y > 1600 && ctx.terrain.treeLine) prob *= ctx.terrain.treeLine(p.wx, p.wz, p.y); // 8.0: boomgrens in de bergen
      if (!kind || rnd() > prob) continue;
      let sc = 0.8 + rnd() * 0.4, sy = 0.9 + rnd() * 0.2;
      if (kind === 'shrub') { kind = rnd() < 0.5 ? 'fruit' : 'willow'; sc *= 0.38; sy = 0.6; }
      trees.push({ kind, v: Math.floor(rnd() * 3), x: p.x, y: p.y - 0.2, z: p.z, rot: rnd() * 6.283, scale: sc, sy, col: [0.86 + rnd() * 0.24, 0.88 + rnd() * 0.22, 0.85 + rnd() * 0.2], al });
    }
  }
  const meshes = [];
  // detailniveau op laterale afstand tot het spoor (de camera is meestal op of bij het spoor)
  const L0 = trees.filter(t => t.al < 220), L1 = trees.filter(t => t.al >= 220 && t.al < 520), L2 = trees.filter(t => t.al >= 520);
  const nearMs = [...buildTreeInstances(lib, L0, 0, group), ...buildTreeInstances(lib, L1, 1, group)];
  // 10.0: camera-afhankelijke LOD per chunk. Dezelfde bomen ook als impostor (1 draw call per soort i.p.v. soort × variant × hout/blad,
  // geen schaduw); world.update schakelt om op afstand langs het spoor (treeLodSwitch). Kost alleen een extra instantiebuffer.
  const farMs = (lib.impostor || lib.impostorMat) && nearMs.length ? buildTreeInstances(lib, L0.concat(L1), 2, group) : [];
  for (const m of farMs) m.visible = false; ch.treeLod = { near: nearMs, far: farMs, isFar: false };
  meshes.push(...nearMs, ...farMs, ...buildTreeInstances(lib, L2, lib.impostor || lib.impostorMat ? 2 : 1, group));
  ch.treeCount = trees.length;
  // gras + bloemen (+ riet langs water) langs de baan
  if (grass > 0 && season !== 'winter') {
    const n = Math.floor((ch.s1 - ch.s0) * 3.2 * grass); /* 9.8: dubbele dichtheid (instanced, 6 driehoeken per bundel) */ const gm = []; const fm = [];
    for (let i = 0; i < n; i++) {
      const ss = ch.s0 + rnd() * (ch.s1 - ch.s0), side = rnd() < 0.5 ? -1 : 1, ll = side * (8.5 + Math.pow(rnd(), 1.6) * 40); const p = ch.sample(ss, ll); if (!p || opts.blocked(p.wx, p.wz, ss, ll, true)) continue;
      let reed = false; if (lc && lc.has(p.wx, p.wz)) { const c = lc.at(p.wx, p.wz); if (c === LC.road || c === LC.paved || c === LC.industrial || c === LC.railway) continue; if (c === LC.water || c === LC.wetland || near(p.wx, p.wz, LC.water, null, 4)) reed = true; }
      tmp.position.set(p.x, p.y - 0.05, p.z); tmp.rotation.set(0, rnd() * 6.28, 0); const sc = (0.45 + rnd() * 0.45) * (reed ? 1.05 : 1); tmp.scale.set(sc * (reed ? 0.8 : 1), sc * (snow > 0.3 ? 0.4 : reed ? 2.5 : 0.8), sc * (reed ? 0.8 : 1)); tmp.updateMatrix();
      const tint = reed ? [0.95, 0.9, 0.62] : season === 'autumn' ? [0.95, 0.8, 0.5] : [0.85 + rnd() * 0.2, 0.9 + rnd() * 0.15, 0.7 + rnd() * 0.2];
      if (!reed && S.flowers && rnd() < (season === 'spring' ? 0.18 : 0.08)) fm.push([tmp.matrix.clone(), new THREE.Color(...(rnd() < 0.5 ? S.flowers : [0.9, 0.3, 0.35]))]); else gm.push([tmp.matrix.clone(), new THREE.Color(...tint)]);
      // 9.8: bundels in polletjes (2 kleinere bundels rond elke bundel) – een doorlopende grasmat i.p.v. losse plukjes
      if (!reed && Math.abs(ll) < 30) for (let k = 0; k < 2; k++) { const a = rnd() * 6.283, r = 0.5 + rnd() * 0.9, q = ch.sample(ss + Math.cos(a) * r, ll + Math.sin(a) * r); if (!q) continue;
        tmp.position.set(q.x, q.y - 0.05, q.z); tmp.rotation.set(0, rnd() * 6.28, 0); const s2 = sc * (0.6 + rnd() * 0.3); tmp.scale.set(s2, s2 * (snow > 0.3 ? 0.4 : 0.7 + rnd() * 0.3), s2); tmp.updateMatrix();
        gm.push([tmp.matrix.clone(), new THREE.Color(tint[0] * (0.92 + rnd() * 0.12), tint[1] * (0.92 + rnd() * 0.1), tint[2])]); }
    }
    for (const [L, m] of [[gm, M.grass], [fm, M.flowers]]) { if (!L.length) continue; const im = new THREE.InstancedMesh(grassGeo(), m, L.length); im.name = m === M.grass ? 'grass' : 'flowers'; L.forEach(([mm, c], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, c); }); im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); meshes.push(im); }
  }
  return meshes;
}

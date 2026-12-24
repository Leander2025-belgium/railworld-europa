// Vegetation Engine 4.0 – procedurele bomen met echte takstructuur.
// Per soort: een vertakte stam (getaperde buizen met schorstextuur + normal map), bladclusters als alfa-kaarten met
// soortspecifieke bladvormen (eik gelobd, beuk ovaal, berk klein/hangend, populier zuilvormig, knotwilg, den, spar, kastanje,
// fruitboom), "zachte" normalen (bolvormig rond de kroon) en AO in vertexkleur. Op afstand: impostors die bij het opstarten
// uit het echte model gerenderd worden (geen aparte, verzonnen afbeeldingen).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry } from '../core/util.js';
import { WIND } from './vegetation.js';

// ---------------------------------------------------------------- texturen (canvas, eenmalig)
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c, srgb = true, rep = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; }
function normalFrom(hgt, w, h, k = 3) { const c = cv(w, h), g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const H = (xx, yy) => hgt[((yy + h) % h) * w + ((xx + w) % w)]; const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k; const l = Math.hypot(dx, dy, 1); const i = (y * w + x) * 4; im.data[i] = (-dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return texOf(c, false); }
// waardenruis (tegelbaar)
function vn(w, h, cell, seed) { const r = mulberry(seed), gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), G = new Float32Array(gw * gh).map(() => r()); const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0; const s = t => t * t * (3 - 2 * t); const a = G[(y0 % gh) * gw + x0 % gw], b = G[(y0 % gh) * gw + (x0 + 1) % gw], c2 = G[((y0 + 1) % gh) * gw + x0 % gw], d = G[((y0 + 1) % gh) * gw + (x0 + 1) % gw]; out[y * w + x] = (a + (b - a) * s(tx)) * (1 - s(ty)) + (c2 + (d - c2) * s(tx)) * s(ty); } return out; }
const BARKS = {
  oak: { base: [74, 66, 58], fiss: 0.9, ridge: 9, plates: false },
  beech: { base: [128, 126, 118], fiss: 0.15, ridge: 40, plates: false },
  birch: { base: [222, 220, 212], fiss: 0, ridge: 0, birch: true },
  pine: { base: [120, 72, 46], fiss: 0.6, ridge: 14, plates: true },
  spruce: { base: [86, 62, 48], fiss: 0.4, ridge: 18, plates: true },
  poplar: { base: [96, 92, 84], fiss: 0.8, ridge: 7, plates: false },
  willow: { base: [88, 80, 66], fiss: 1, ridge: 6, plates: false },
  chestnut: { base: [82, 70, 60], fiss: 0.85, ridge: 8, twist: true },
  fruit: { base: [84, 74, 66], fiss: 0.6, ridge: 10, plates: true },
};
function barkTex(kind) {
  const B = BARKS[kind], w = 128, h = 256, c = cv(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), n1 = vn(w, h, 4, kind.length * 13), n2 = vn(w, h, 16, kind.length * 7 + 1), H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let hv;
    if (B.birch) { const band = n2[i] > 0.62 && (y % 23 < 3 + n1[i] * 4); hv = band ? 0.2 : 0.9 - n1[i] * 0.1; }
    else { const tw = B.twist ? y * 0.15 : 0; const r = B.ridge ? Math.abs(Math.sin((x + tw + n2[i] * 30) / w * Math.PI * (w / B.ridge))) : 1; hv = (B.plates ? Math.min(1, r * 1.4) * (0.6 + 0.4 * n2[(Math.floor(y / 18) * w + x) % (w * h)]) : r) * (1 - B.fiss * 0.6) + n1[i] * 0.4 * B.fiss + (1 - B.fiss) * 0.4; }
    H[i] = hv; const k = (0.55 + hv * 0.6) * (0.9 + n1[i] * 0.2); const j = i * 4;
    let [r0, g0, b0] = B.base; if (B.birch && hv < 0.3) { r0 = 30; g0 = 28; b0 = 26; }
    im.data[j] = Math.min(255, r0 * k); im.data[j + 1] = Math.min(255, g0 * k); im.data[j + 2] = Math.min(255, b0 * k); im.data[j + 3] = 255;
  }
  g.putImageData(im, 0, 0); return { map: texOf(c), normalMap: normalFrom(H, w, h, 4) };
}
// bladkaart: een tak met bladeren van de juiste vorm, getekend op een transparante canvas
const LEAF = {
  oak: { n: 46, len: 0.16, wid: 0.09, lobes: 4, col: [[62, 92, 38], [76, 104, 44], [52, 80, 34]] },
  beech: { n: 52, len: 0.13, wid: 0.075, lobes: 0, col: [[70, 104, 40], [84, 116, 48], [60, 92, 36]] },
  birch: { n: 64, len: 0.09, wid: 0.06, lobes: 0, tri: true, droop: true, col: [[96, 128, 52], [110, 138, 60], [84, 116, 46]] },
  poplar: { n: 56, len: 0.1, wid: 0.09, lobes: 0, tri: true, col: [[66, 98, 42], [80, 110, 50], [58, 86, 38]] },
  willow: { n: 80, len: 0.2, wid: 0.03, lobes: 0, droop: true, col: [[104, 128, 72], [118, 140, 82], [92, 116, 64]] },
  chestnut: { n: 26, len: 0.24, wid: 0.07, lobes: 0, palm: true, col: [[58, 90, 36], [70, 102, 42], [52, 82, 32]] },
  fruit: { n: 50, len: 0.11, wid: 0.06, lobes: 0, col: [[74, 108, 44], [88, 120, 52], [64, 96, 40]] },
  pine: { needle: true, len: 0.16, col: [[44, 70, 40], [54, 80, 46], [38, 62, 36]] },
  spruce: { needle: true, len: 0.07, dense: true, col: [[30, 56, 36], [38, 64, 42], [26, 48, 32]] },
};
function leafCard(kind, season) {
  const L = LEAF[kind], S = 256, c = cv(S, S), g = c.getContext('2d'), r = mulberry(kind.length * 31 + 5);
  const tint = (col) => { let [a, b, d] = col; if (season === 'autumn' && !L.needle) { const k = r(); [a, b, d] = k < 0.4 ? [178, 112, 34] : k < 0.7 ? [196, 150, 52] : [140, 70, 30]; } if (season === 'spring' && !L.needle) { a += 18; b += 22; d += 2; } return `rgb(${a},${b},${d})`; };
  // takje
  g.strokeStyle = '#4a3a2a'; g.lineCap = 'round'; const twigs = [];
  for (let k = 0; k < 5; k++) { const x0 = S * (0.5 + (r() - 0.5) * 0.2), y0 = S * 0.98, a = -Math.PI / 2 + (k - 2) * 0.42 + (r() - 0.5) * 0.2, l = S * (0.55 + r() * 0.35); const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; g.lineWidth = 2.2 - k * 0.15; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * 30, (y0 + y1) / 2, x1, y1); g.stroke(); twigs.push([x0, y0, x1, y1]); }
  if (L.needle) { // naaldtak: veel fijne naalden langs de twijgen
    for (const [x0, y0, x1, y1] of twigs) for (let t = 0.1; t < 1; t += L.dense ? 0.012 : 0.03) { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; const a0 = Math.atan2(y1 - y0, x1 - x0); for (const sd of [-1, 1]) { const a = a0 + sd * (0.7 + r() * 0.5); const l = S * L.len * (0.6 + r() * 0.5) * (1 - t * 0.4); g.strokeStyle = tint(L.col[Math.floor(r() * 3)]); g.lineWidth = L.dense ? 1.6 : 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
  } else for (let i = 0; i < L.n; i++) {
    const [x0, y0, x1, y1] = twigs[i % twigs.length]; const t = 0.25 + r() * 0.75; const x = x0 + (x1 - x0) * t + (r() - 0.5) * 14, y = y0 + (y1 - y0) * t + (r() - 0.5) * 14;
    const a = Math.atan2(y1 - y0, x1 - x0) + (r() - 0.5) * 2.2 + (L.droop ? 0.9 : 0); const len = S * L.len * (0.75 + r() * 0.5), wid = S * L.wid * (0.75 + r() * 0.5);
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = tint(L.col[Math.floor(r() * 3)]);
    const leaf = () => { g.beginPath(); g.moveTo(0, 0);
      if (L.lobes) { const n = L.lobes; for (let k = 0; k <= n * 2; k++) { const u = k / (n * 2), ww = wid * 0.5 * Math.sin(u * Math.PI) * (k % 2 ? 0.65 : 1); g.lineTo(len * u, -ww); } for (let k = n * 2; k >= 0; k--) { const u = k / (n * 2), ww = wid * 0.5 * Math.sin(u * Math.PI) * (k % 2 ? 0.65 : 1); g.lineTo(len * u, ww); } }
      else if (L.tri) { g.quadraticCurveTo(len * 0.2, -wid * 0.6, len, 0); g.quadraticCurveTo(len * 0.2, wid * 0.6, 0, 0); }
      else { g.quadraticCurveTo(len * 0.5, -wid * 0.55, len, 0); g.quadraticCurveTo(len * 0.5, wid * 0.55, 0, 0); }
      g.fill(); g.strokeStyle = 'rgba(30,40,20,0.35)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke(); };
    if (L.palm) for (let k = -2; k <= 2; k++) { g.save(); g.rotate(k * 0.42); g.scale(1 - Math.abs(k) * 0.15, 1); leaf(); g.restore(); } else leaf();
    g.restore();
  }
  const t = texOf(c, true, false); t.generateMipmaps = true; return t;
}
// ---------------------------------------------------------------- geometrie
const V3 = THREE.Vector3;
function tube(pts, radii, sides, out, uvLen) { // getaperde buis langs een pad
  const n = pts.length, base = out.pos.length / 3; let acc = 0; const up = new V3(0, 0, 1), t = new V3(), nn = new V3(), bb = new V3();
  for (let i = 0; i < n; i++) {
    if (i < n - 1) t.subVectors(pts[i + 1], pts[i]).normalize(); if (i > 0) acc += pts[i].distanceTo(pts[i - 1]);
    nn.crossVectors(Math.abs(t.y) > 0.95 ? up.set(1, 0, 0) : up.set(0, 1, 0), t).normalize(); bb.crossVectors(t, nn);
    for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2; const dx = Math.cos(a), dy = Math.sin(a); const nx = nn.x * dx + bb.x * dy, ny = nn.y * dx + bb.y * dy, nz = nn.z * dx + bb.z * dy;
      out.pos.push(pts[i].x + nx * radii[i], pts[i].y + ny * radii[i], pts[i].z + nz * radii[i]); out.nor.push(nx, ny, nz); out.uv.push(k / sides * Math.max(1, Math.round(radii[0] * 12)), acc / uvLen); out.col.push(1, 1, 1); }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = base + i * (sides + 1) + k, b = a + sides + 1; out.idx.push(a, b, a + 1, a + 1, b, b + 1); }
}
function card(out, c, size, rnd, center, ao, droop = 0) { // twee gekruiste bladkaarten met bolvormige normalen
  const n = new V3().subVectors(c, center); n.y += 0.25; n.normalize();
  for (let q = 0; q < 2; q++) {
    const yaw = rnd() * Math.PI * 2 + q * Math.PI / 2, tilt = (rnd() - 0.5) * 1.1 + droop;
    const ax = new V3(Math.cos(yaw), 0, Math.sin(yaw)), ay = new V3(0, 1, 0).applyAxisAngle(ax, tilt);
    const base = out.pos.length / 3, s = size * (0.75 + rnd() * 0.5);
    const P = [[-0.5, -0.15], [0.5, -0.15], [0.5, 0.85], [-0.5, 0.85]];
    for (const [u, v] of P) { const p = new V3().copy(c).addScaledVector(ax, u * s).addScaledVector(ay, v * s); out.pos.push(p.x, p.y, p.z); out.nor.push(n.x, n.y, n.z); out.uv.push(u + 0.5, (v + 0.15)); out.col.push(ao, ao, ao); }
    out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
const G = () => ({ pos: [], nor: [], uv: [], col: [], idx: [] });
function toGeo(o) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); g.setIndex(o.idx); return g; }
// soortparameters: hoogte, stamdikte, kroonbegin, takken, hoek, kaartgrootte, vorm
export const SPECIES = {
  oak: { H: [12, 22], r: 0.45, crown: 0.28, br: 7, ang: 0.95, sub: 4, leaf: 2.0, len: 0.55, conifer: false },
  beech: { H: [16, 28], r: 0.38, crown: 0.32, br: 7, ang: 0.7, sub: 4, leaf: 1.9, len: 0.42 },
  birch: { H: [12, 20], r: 0.18, crown: 0.4, br: 8, ang: 0.55, sub: 3, leaf: 1.3, len: 0.3, droop: 0.5 },
  poplar: { H: [20, 30], r: 0.36, crown: 0.12, br: 14, ang: 0.22, sub: 2, leaf: 1.5, len: 0.22, column: true },
  willow: { H: [5, 8], r: 0.42, crown: 0.0, br: 12, ang: 0.32, sub: 2, leaf: 1.4, len: 0.6, pollard: true },
  chestnut: { H: [15, 24], r: 0.5, crown: 0.3, br: 7, ang: 0.85, sub: 4, leaf: 2.1, len: 0.5 },
  fruit: { H: [4, 7], r: 0.2, crown: 0.3, br: 6, ang: 1.05, sub: 3, leaf: 1.2, len: 0.6 },
  pine: { H: [18, 28], r: 0.34, crown: 0.65, br: 9, ang: 1.2, sub: 3, leaf: 2.0, len: 0.28, conifer: true },
  spruce: { H: [18, 32], r: 0.36, crown: 0.08, br: 22, ang: 1.65, sub: 2, leaf: 2.0, len: 0.26, conifer: true, cone: true },
};
function buildTree(kind, seed, lod) {
  const P = SPECIES[kind], rnd = mulberry(seed), wood = G(), leaves = G();
  const H = P.H[0] + rnd() * (P.H[1] - P.H[0]), R = P.r * (0.8 + rnd() * 0.4) * H / 20 + 0.08, sides = lod ? 5 : 8;
  // stam
  const trunkH = P.pollard ? H * 0.55 : H * (P.cone ? 0.96 : P.column ? 0.9 : 0.7), tp = [], tr = []; let lean = new V3((rnd() - 0.5) * 0.08, 1, (rnd() - 0.5) * 0.08).normalize(); const p = new V3();
  const segs = lod ? 4 : 7; for (let i = 0; i <= segs; i++) { const u = i / segs; tp.push(p.clone()); tr.push(R * (1 - u * 0.75) * (i === 0 ? 1.35 : 1)); p.addScaledVector(lean, trunkH / segs); lean.x += (rnd() - 0.5) * 0.06; lean.z += (rnd() - 0.5) * 0.06; lean.normalize(); }
  tube(tp, tr, sides, wood, 2.2);
  const top = tp[tp.length - 1], center = new V3(0, P.pollard ? trunkH + H * 0.25 : trunkH * (P.cone ? 0.55 : 1) - (P.column ? H * 0.35 : 0) + H * 0.12, 0);
  const crownStart = P.pollard ? trunkH * 0.98 : H * P.crown;
  const nb = lod ? Math.ceil(P.br * 0.6) : P.br;
  for (let b = 0; b < nb; b++) {
    const u = P.pollard ? 1 : P.cone ? b / nb : (b + rnd() * 0.6) / nb; const hh = crownStart + (trunkH - crownStart) * u * (P.pollard ? 0 : 1);
    const at = tp.reduce((best, q) => Math.abs(q.y - hh) < Math.abs(best.y - hh) ? q : best, tp[0]).clone(); at.y = hh;
    const yaw = b * 2.399 + rnd() * 0.5; const ang = P.ang * (P.cone ? 1 : 0.8 + rnd() * 0.4);
    let blen = H * P.len * (0.75 + rnd() * 0.5) * (P.cone ? (1 - u) * 1.1 + 0.08 : P.column ? 1 : 1 - u * 0.3);
    const dir = new V3(Math.sin(ang) * Math.cos(yaw), Math.cos(ang), Math.sin(ang) * Math.sin(yaw)).normalize();
    const bp = [at.clone()], brr = [R * (P.pollard ? 0.28 : P.conifer ? 0.2 : 0.45) * (1 - u * 0.5)]; const q = at.clone(); const st = lod ? 2 : 4;
    for (let i = 1; i <= st; i++) { dir.y += P.cone ? -0.05 : P.droop ? -0.06 : 0.04; dir.normalize(); q.addScaledVector(dir, blen / st); bp.push(q.clone()); brr.push(brr[0] * (1 - i / st * 0.85)); }
    tube(bp, brr, lod ? 3 : 5, wood, 1.4);
    // zijtakken + bladkaarten
    const ns = lod ? Math.ceil(P.sub / 2) : P.sub;
    for (let s2 = 0; s2 < ns; s2++) {
      const t = 0.35 + 0.6 * (s2 + rnd() * 0.5) / ns; const o = bp[0].clone().lerp(bp[bp.length - 1], t);
      const d2 = dir.clone().applyAxisAngle(new V3(0, 1, 0), (rnd() - 0.5) * 2.2); d2.y += (rnd() - 0.3) * 0.6 - (P.droop || 0) * 0.5; d2.normalize();
      const l2 = blen * (0.35 + rnd() * 0.3); const e = o.clone().addScaledVector(d2, l2);
      if (!lod) tube([o, o.clone().lerp(e, 0.5), e], [brr[0] * 0.35, brr[0] * 0.22, brr[0] * 0.08], 3, wood, 1);
      const nc = lod ? (P.conifer ? 4 : 3) : P.conifer ? 8 : 7;
      for (let k = 0; k < nc; k++) { const cpos = o.clone().lerp(e, 0.4 + k / nc * 0.7); cpos.x += (rnd() - 0.5) * 0.8; cpos.y += (rnd() - 0.4) * 0.8; cpos.z += (rnd() - 0.5) * 0.8;
        const depth = cpos.distanceTo(center) / (H * 0.4); card(leaves, cpos, P.leaf * (lod ? 1.5 : 1), rnd, center, Math.min(1, 0.55 + depth * 0.5), P.droop ? 0.6 : P.cone ? 0.9 : 0); }
    }
    // eindcluster
    for (let k = 0; k < (lod ? 1 : 2); k++) card(leaves, bp[bp.length - 1].clone().add(new V3((rnd() - 0.5) * 0.6, rnd() * 0.5, (rnd() - 0.5) * 0.6)), P.leaf * 1.15, rnd, center, 1, P.droop ? 0.6 : 0);
  }
  if (P.column || P.cone) for (let k = 0; k < (lod ? 6 : 14); k++) { const y = crownStart + (H - crownStart) * (k + 0.5) / (lod ? 6 : 14); const rr = (P.cone ? (H - y) / H * H * 0.22 : H * 0.08) * (0.6 + rnd() * 0.4); const a = rnd() * 6.28; card(leaves, new V3(Math.cos(a) * rr * 0.5, y, Math.sin(a) * rr * 0.5), P.leaf, rnd, center, 0.85, P.cone ? 0.8 : 0); }
  return { wood: toGeo(wood), leaves: toGeo(leaves), H };
}
// ---------------------------------------------------------------- materialen met wind
function windMat(m, amp, leafy) {
  m.userData.wind = amp; m.userData.windLeafy = !!leafy; // 9.0: WebGPU-omzetting (nodeMats)
  m.onBeforeCompile = windShader(amp, leafy);
  m.customProgramCacheKey = () => 'tree' + amp + leafy;
  // 10.0: eigen schaduwmateriaal voor bladeren. De schaduwcamera ziet de bladkaart op een grof mipniveau, waar de gemiddelde
  // alfa onder de alfatest zakt: zonder dit wierpen bomen (o.a. populieren) vrijwel geen schaduw. Zelfde wind + alfa-behoud.
  if (leafy) { const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = windShader(amp, true); d.customProgramCacheKey = () => 'treeDepth' + amp; m.userData.depthMat = d; }
  return m;
}
function windShader(amp, leafy) {
  return (sh) => {
    sh.uniforms.uTime = WIND.time; sh.uniforms.uWind = WIND.strength;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
      vec3 ip = vec3(0.0);
      #endif
      float hgt = max(position.y - 2.0, 0.0);
      float ph = uTime * 1.3 + ip.x * 0.05 + ip.z * 0.07;
      float sway = (sin(ph) + 0.4 * sin(ph * 2.3)) * hgt * hgt * 0.0009 * uWind * ${amp.toFixed(2)};
      transformed.x += sway; transformed.z += sway * 0.6;
      ${leafy ? 'transformed += normal * sin(uTime * 6.0 + position.x * 3.1 + position.y * 2.3) * 0.05 * uWind;' : ''}`);
    if (leafy) alphaMip(sh);
  };
}
// alfa-behoud over mipniveaus: voorkomt dat bladkaarten op afstand 'kaal' worden door de alfatest
const ALPHA_MIP = `#ifdef USE_MAP
  { vec2 dd = vec2(length(dFdx(vMapUv * 256.0)), length(dFdy(vMapUv * 256.0))); float lod = log2(max(max(dd.x, dd.y), 1.0)); diffuseColor.a *= 1.0 + lod * 0.38; }
#endif
#include <alphatest_fragment>`;
function alphaMip(sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', ALPHA_MIP); }
let LIB = null;
export const SPECIES_LIST = Object.keys(SPECIES);
// bibliotheek: per soort 3 varianten × 2 detailniveaus + impostor
export function treeLibrary(renderer, season = 'summer') {
  if (LIB && LIB.season === season) return LIB;
  const lib = { season, kinds: {} };
  for (const kind of SPECIES_LIST) {
    const bark = barkTex(kind); const leafTex = leafCard(kind, season);
    const wood = windMat(new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, roughness: 0.95, vertexColors: false }), 1, false);
    const bare = season === 'winter' && !SPECIES[kind].conifer;
    const leaf = windMat(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82, vertexColors: true }), 1, true);
    const variants = [0, 1, 2].map(v => ({ lod0: buildTree(kind, 101 + v * 17 + kind.length, 0), lod1: buildTree(kind, 101 + v * 17 + kind.length, 1) }));
    for (const v of variants) for (const l of [v.lod0, v.lod1]) { l.wood.userData.shared = true; l.leaves.userData.shared = true; }
    lib.kinds[kind] = { wood, leaf, variants, bare, H: variants.map(v => v.lod0.H) };
  }
  if (renderer) makeImpostors(renderer, lib);
  LIB = lib; return lib;
}
// impostors: elk soort (variant 0) van opzij gerenderd in een atlas, getoond als twee gekruiste vlakken
function makeImpostors(renderer, lib) {
  const N = SPECIES_LIST.length, TW = 128, TH = 256; const rt = new (renderer.isWebGPURenderer ? THREE.RenderTarget : THREE.WebGLRenderTarget)(TW * N, TH, { samples: 4 }); // 9.0: ook voor WebGPU
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x4a4030, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(0.4, 1, 0.8); scene.add(sun);
  const prev = { rt: renderer.getRenderTarget(), col: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), vp: renderer.getViewport(new THREE.Vector4()), sc: renderer.getScissor(new THREE.Vector4()), st: renderer.getScissorTest() };
  renderer.setRenderTarget(rt); renderer.setClearColor(0x3a4a2a, 0); renderer.clear(); renderer.setScissorTest(true); const ac = renderer.autoClear; renderer.autoClear = false; // WebGPU wist anders bij elke pass het hele doel (scissor geldt niet voor clear)
  SPECIES_LIST.forEach((kind, i) => {
    const K = lib.kinds[kind], v = K.variants[0].lod0, H = v.H * 1.05; const cam = new THREE.OrthographicCamera(-H / 4, H / 4, H, 0, -100, 100); cam.position.set(0, 0, 10); cam.lookAt(0, 0, 0);
    const grp = new THREE.Group(); grp.add(new THREE.Mesh(v.wood, K.wood)); if (!K.bare) grp.add(new THREE.Mesh(v.leaves, K.leaf)); scene.add(grp);
    renderer.setViewport(i * TW, 0, TW, TH); renderer.setScissor(i * TW, 0, TW, TH); if (renderer.isWebGPURenderer) { rt.viewport.set(i * TW, 0, TW, TH); rt.scissor.set(i * TW, 0, TW, TH); rt.scissorTest = true; } renderer.render(scene, cam); // WebGPU: viewport/scissor van het render target scene.remove(grp);
    K.impostorH = H; K.impostorW = H / 2;
  });
  renderer.autoClear = ac; renderer.setScissorTest(prev.st); renderer.setRenderTarget(prev.rt); renderer.setClearColor(prev.col, prev.a); renderer.setViewport(prev.vp); renderer.setScissor(prev.sc);
  const mat = new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9 }); mat.onBeforeCompile = alphaMip; rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; lib.impostorMat = mat; lib.impostorRT = rt;
  for (const [i, kind] of SPECIES_LIST.entries()) { // kruisvlakken met de juiste uitsnede van de atlas
    const K = lib.kinds[kind]; const a = new THREE.PlaneGeometry(K.impostorW, K.impostorH); a.translate(0, K.impostorH / 2, 0); const b = a.clone().rotateY(Math.PI / 2); const g = mergeGeometries([a, b]);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / N); const nr = g.attributes.normal; for (let k = 0; k < nr.count; k++) nr.setXYZ(k, 0, 1, 0);
    g.userData.shared = true; K.impostor = g;
  }
}
// instanties aanmaken: list = [{kind, x, y, z, rot, scale, col}] ; lod 0/1/2
export function buildTreeInstances(lib, list, lod, group, disposables) {
  const by = new Map(); for (const t of list) { const key = t.kind + ':' + (lod >= 2 ? 'i' : t.v); if (!by.has(key)) by.set(key, []); by.get(key).push(t); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color(); const out = [];
  for (const [key, L] of by) {
    const [kind, v] = key.split(':'); const K = lib.kinds[kind]; const parts = [];
    if (lod >= 2) { if (!K.impostor) continue; parts.push([K.impostor, lib.impostorMat]); }
    else { const geo = K.variants[+v][lod ? 'lod1' : 'lod0']; parts.push([geo.wood, K.wood]); if (!K.bare) parts.push([geo.leaves, K.leaf]); }
    for (const [geo, mat] of parts) {
      const im = new THREE.InstancedMesh(geo, mat, L.length); im.name = 'trees'; L.forEach((t, i) => { Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t.rot); S.set(t.scale, t.scale * t.sy, t.scale); P.set(t.x, t.y, t.z); M.compose(P, Q, S); im.setMatrixAt(i, M); if (mat !== K.wood) im.setColorAt(i, C.setRGB(t.col[0], t.col[1], t.col[2])); });
      im.castShadow = lod < 2; if (mat.userData.depthMat) im.customDepthMaterial = mat.userData.depthMat; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); out.push(im);
    }
  }
  return out;
}

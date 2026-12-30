// 9.0: TSL/node-materialen voor de WebGPU-renderer. Zelfde formules als de GLSL-aanpassingen (onBeforeCompile) van het
// WebGL2-pad, zodat beide renderers hetzelfde beeld geven:
//   skyMaterial  – renderer.js SKY_FS (8.x-lucht: kleurverloop, zon, maan, sterren, cumulus + cirrus)
//   tri          – scanned.js applyTriplanar (fotoscan triplanair, ARM, whiteout-normalen)
//   lt + td      – osmFeatures.landMaterial (landgebruik per perceel) + terrainDetail (gescande bodemlagen, rots op hellingen)
//   fx           – surfaceFx (plassen, sneeuwophoping)
//   wind         – vegetation.windify / trees.windMat
//   uvScale      – buildings.scaledUV (gevel-UV uit de instantieschaal)
//   water        – osmFeatures.waterMat (normal map in wereld-xz)
// De omzetting gebeurt lui (MatConverter.sweep) en wordt per origineel materiaal gecachet.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
import { WIND } from '../world/vegetation.js';
import { FX } from '../weather/surfaceFx.js';
import { GRIME } from './grime.js';
import { terrainDetail, TD_TILE } from './terrainDetail.js';
import { LV } from './lightVolume.js';
import { NIGHT_WGSL_LIB, NIGHT_WGSL_FN } from './nightSky.js';

const { float, vec2, vec3, vec4, int, ivec2, mix, smoothstep, clamp, fract, sin, cos, dot, floor, mod, pow, abs, max, min, normalize, length, select, step, texture, textureLoad, uniform } = T;

// ---------------------------------------------------------------- gedeelde ruis
const hash2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const vnoise = (p) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(float(3).sub(f.mul(2)));
  return mix(mix(hash2(i), hash2(i.add(vec2(1, 0))), u.x), mix(hash2(i.add(vec2(0, 1))), hash2(i.add(vec2(1, 1))), u.x), u.y); };
const fbm5 = (p0) => { let s = float(0), a = 0.5, p = p0; for (let i = 0; i < 5; i++) { s = s.add(vnoise(p).mul(a)); p = p.mul(2.03).add(vec2(1.7, 9.2)); a *= 0.5; } return s; };
const fxF = (p) => vnoise(p).mul(0.55).add(vnoise(p.mul(2.07).add(13.1)).mul(0.3)).add(vnoise(p.mul(4.3).add(7.7)).mul(0.15));
// numerieke uniform die elk frame uit een bestaand { value } leest
const live = (src, key = 'value') => uniform(typeof src[key] === 'number' ? src[key] : 0).onRenderUpdate(() => src[key]);
const live4 = (src) => { const v = new THREE.Vector4(); return uniform(v).onRenderUpdate(() => v.fromArray(src.value)); }; // 9.7
const toView = (wn) => normalize(T.cameraViewMatrix.mul(vec4(wn, 0)).xyz);
// 10.0: regenrimpels in plassen (zelfde formule als fxRipple in surfaceFx.js)
const fxRipple = (p, t) => { let g = vec2(0, 0);
  for (let k = 0; k < 2; k++) { const q = p.mul(1.6).add(k * 17.3), i = floor(q), f = fract(q), h = hash2(i.add(k * 3.1));
    const c = vec2(hash2(i.add(1.7)), hash2(i.add(5.3))).mul(0.6).add(0.2), ph = fract(t.mul(1.1).add(h)), d = f.sub(c), r = length(d), w = r.sub(ph.mul(0.55));
    g = g.add(d.div(max(r, 1e-3)).mul(ph.oneMinus().mul(ph.oneMinus()).mul(T.exp(w.mul(w).mul(-400))).mul(sin(w.mul(60))))); }
  return g; };

// ---------------------------------------------------------------- lucht
export function skyMaterial(U) {
  const sunDir = uniform(U.sunDir.value), sunColor = uniform(U.sunColor.value), zenith = uniform(U.zenith.value), horizon = uniform(U.horizon.value), groundCol = uniform(U.groundCol.value), cloudCol = uniform(U.cloudCol.value);
  const cloudCover = live(U.cloudCover), time = live(U.time), night = live(U.night), sunSize = live(U.sunSize), haze = live(U.haze);
  const d = normalize(T.positionLocal), y = d.y, t = clamp(y, 0, 1);
  let col = mix(horizon, zenith, pow(t, 0.45));
  col = mix(col, horizon.mul(1.05), haze.mul(t.oneMinus()).mul(0.6));
  col = select(y.lessThan(0), mix(horizon, groundCol, clamp(y.negate().mul(6), 0, 1)), col);
  const sd = max(dot(d, normalize(sunDir)), 0);
  col = col.add(sunColor.mul(pow(sd, 8).mul(0.18).add(pow(sd, 64).mul(0.25))).mul(cloudCover.mul(0.7).oneMinus()));
  const disk = smoothstep(sunSize.oneMinus(), float(1).sub(sunSize.mul(0.6)), sd);
  col = col.add(sunColor.mul(disk).mul(12).mul(cloudCover.mul(0.95).oneMinus()));
  // sterren en maan
  const yp = max(y, 0); // 10.0: sterren, Melkweg en maan uit nightSky.js (zelfde als SKY_FS)
  const nightFn = T.wgslFn(NIGHT_WGSL_FN, [T.wgsl(NIGHT_WGSL_LIB)]);
  col = col.add(nightFn({ d0: d, time, night, Tr: cloudCover.mul(0.92).oneMinus(), R0: uniform(U.uSkyR0.value), R1: uniform(U.uSkyR1.value), R2: uniform(U.uSkyR2.value), md0: uniform(U.moonDir.value), ms: uniform(U.moonSun.value), illum: live(U.moonIllum) }));
  // wolken
  const uv = d.xz.div(yp.add(0.06)).mul(1.1), w = vec2(time.mul(0.006), time.mul(0.0025));
  const q = vec2(fbm5(uv.mul(0.5).add(w.mul(0.5))), fbm5(uv.mul(0.5).add(vec2(5.2, 1.3))));
  const c = fbm5(uv.mul(0.75).add(q.mul(1.3)).add(w)).mul(0.7).add(fbm5(uv.mul(2.6).add(q).add(w.mul(1.6))).mul(0.3));
  const th = float(1).sub(cloudCover.mul(0.92)).sub(0.08);
  const cov = smoothstep(th, th.add(0.22).add(cloudCover.mul(0.15)), c);
  const sl = normalize(sunDir.xz.add(1e-4)).mul(0.12), uv2 = uv.add(sl);
  const c2 = fbm5(uv2.mul(0.75).add(q.mul(1.3)).add(w)).mul(0.7).add(fbm5(uv2.mul(2.6).add(q).add(w.mul(1.6))).mul(0.3));
  const shade = smoothstep(th, th.add(0.45), c2), sunUp = clamp(sunDir.y.mul(2), 0, 1);
  const base = cloudCol.mul(sunUp.mul(0.38).add(0.62));
  let cc = mix(base.mul(1.12), base.mul(mix(0.62, 0.42, cloudCover)), shade);
  cc = cc.add(sunColor.mul(pow(sd, 5)).mul(cov.oneMinus()).mul(0.9)).add(sunColor.mul(pow(sd, 12)).mul(0.4));
  cc = mix(cc, horizon, smoothstep(0, 0.25, y).oneMinus().mul(0.55));
  const ci = smoothstep(0.55, 0.85, fbm5(vec2(uv.x.mul(0.25), uv.y.mul(1.6)).add(w.mul(2)))).mul(cloudCover.oneMinus()).mul(0.35);
  col = mix(col, cloudCol.mul(sunUp.mul(0.1).add(0.9)), ci.mul(smoothstep(0.05, 0.3, y)));
  col = mix(col, cc, cov.mul(smoothstep(0, 0.1, y)));
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
  m.colorNode = col; m.name = 'sky (TSL)'; return m;
}

// ---------------------------------------------------------------- materiaal kopiëren
const KEYS = ['name', 'color', 'roughness', 'metalness', 'map', 'lightMap', 'lightMapIntensity', 'aoMap', 'aoMapIntensity', 'emissive', 'emissiveIntensity', 'emissiveMap', 'bumpMap', 'bumpScale', 'normalMap', 'normalMapType', 'normalScale',
  'displacementMap', 'displacementScale', 'displacementBias', 'roughnessMap', 'metalnessMap', 'alphaMap', 'envMap', 'envMapIntensity', 'wireframe', 'flatShading', 'fog', 'side', 'shadowSide', 'transparent', 'opacity', 'alphaTest', 'alphaToCoverage',
  'depthWrite', 'depthTest', 'colorWrite', 'vertexColors', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'blending', 'toneMapped', 'visible', 'dithering', 'premultipliedAlpha', 'transmission', 'ior', 'clearcoat', 'clearcoatRoughness'];
const CLS = { MeshStandardMaterial: 'MeshStandardNodeMaterial', MeshPhysicalMaterial: 'MeshPhysicalNodeMaterial', MeshLambertMaterial: 'MeshLambertNodeMaterial', MeshBasicMaterial: 'MeshBasicNodeMaterial', MeshPhongMaterial: 'MeshPhongNodeMaterial' };
function copyMat(m) {
  const C = THREE[CLS[m.type] || 'MeshStandardNodeMaterial']; const n = new C();
  for (const k of KEYS) { if (m[k] === undefined || !(k in n)) continue; const v = m[k]; if (v && (v.isColor || v.isVector2) && n[k]?.copy) n[k].copy(v); else n[k] = v; }
  n.userData = { ...m.userData, fromWebGL: m.uuid }; return n;
}

// ---------------------------------------------------------------- lagen
function triLayer(u) { // → { col (vec3 factor), arm (vec3), nrm (wereldnormaal) }
  const sc = float(u.triScale.value), ns = float(u.triNormalScale.value); const p = T.positionWorld.mul(sc), n = normalize(T.normalWorld);
  let w = pow(abs(n), vec3(6)); w = w.div(w.x.add(w.y).add(w.z).add(1e-5));
  // 10.2: texture-nodes per uniform bewaren, zodat scanned.js (sets op aanvraag) de textuur later kan inwisselen (node.value)
  const TN = u._tn = { triDiff: [], triArm: [], triNor: [] }; const tex = (k, uv) => { const t = texture(u[k].value, uv); TN[k].push(t); return t; };
  const samp = (k) => tex(k, p.zy).mul(w.x).add(tex(k, p.xz).mul(w.y)).add(tex(k, p.xy).mul(w.z));
  const col = samp('triDiff').rgb, arm = samp('triArm').rgb;
  const tn = (uvp) => { const t = tex('triNor', uvp).xyz.mul(2).sub(1); return vec3(t.xy.mul(ns), t.z); };
  const tx0 = tn(p.zy), ty0 = tn(p.xz), tz0 = tn(p.xy);
  const tx = vec3(tx0.xy.add(n.zy), abs(tx0.z).mul(n.x)), ty = vec3(ty0.xy.add(n.xz), abs(ty0.z).mul(n.y)), tz = vec3(tz0.xy.add(n.xy), abs(tz0.z).mul(n.z));
  const nrm = normalize(tx.zyx.mul(w.x).add(ty.xzy.mul(w.y)).add(tz.xyz.mul(w.z)));
  return { col, arm, nrm, metal: u.triMetal.value };
}
let TDU = null; // gedeelde uniforms voor de bodemdetaillagen
function tdUniforms() { if (!TDU) { const v = new THREE.Vector2(); TDU = { tile: T.uniformArray(TD_TILE.map(x => 1 / x), 'float'), o: uniform(v).onRenderUpdate(() => v.set(FX.uFxO.value[0], FX.uFxO.value[1])) }; } return TDU; }
function tdAlb(l, p) { const U = tdUniforms(), A = terrainDetail.albedo; const t = U.tile.element(int(l));
  const a = texture(A, p.mul(t)).depth(int(l)).rgb, b = texture(A, vec2(p.y, p.x.negate()).div(9)).depth(int(l)).rgb; return a.mul(mix(vec3(1), b.mul(2), 0.45)).mul(2); }
function tdNor(l, p) { const U = tdUniforms(); return texture(terrainDetail.normal, p.mul(U.tile.element(int(l)))).depth(int(l)).xyz.mul(2).sub(1); }
// bodemdetail (terrainDetail.FRAG/NORMAL): vc = huidige kleur, mt/tv = landgebruikklasse en variant (0 zonder OSM)
function tdLayer(vc, mt, tv) {
  const U = tdUniforms(); const tp = T.positionWorld.xz.add(U.o), nW = normalize(T.normalWorld), dist = length(T.positionWorld.sub(T.cameraPosition)), fade = smoothstep(60, 900, dist).oneMinus();
  const lum = dot(vc, vec3(0.3, 0.59, 0.11)), sat = max(vc.r, max(vc.g, vc.b)).sub(min(vc.r, min(vc.g, vc.b)));
  const L0none = select(lum.greaterThan(0.55).and(sat.lessThan(0.08)), float(7), select(vc.g.greaterThan(vc.r.mul(1.05)), select(lum.lessThan(0.09), float(2), select(fract(tv.mul(0.37)).greaterThan(0.5), float(1), float(0))), select(sat.lessThan(0.06), select(lum.lessThan(0.13), float(8), float(4)), float(3))));
  const L0lc = select(mt.lessThan(1.5), select(fract(tv.mul(0.5)).greaterThan(0.4), float(1), float(0)), select(mt.lessThan(2.5), float(5), select(mt.lessThan(4.5), float(3), select(mt.lessThan(5.5), float(2), select(mt.lessThan(6.5), select(lum.greaterThan(0.45), float(6), float(3)), float(4))))));
  const L0 = select(mt.lessThan(0.5), L0none, L0lc);
  const steep = smoothstep(0.62, 0.8, nW.y).oneMinus();
  const sp = select(abs(nW.x).greaterThan(abs(nW.z)), vec2(tp.y, T.positionWorld.y), vec2(tp.x, T.positionWorld.y));
  const d0 = tdAlb(L0, tp), dr = tdAlb(float(4), sp);
  // 9.8: macrovariatie + groot scanmonster (zelfde als terrainDetail.FRAG)
  const far = fade.oneMinus(), dM = tdAlb(L0, tp.div(19)); const mn = vnoise(tp.div(380)).mul(0.5).add(vnoise(tp.div(95).add(3.7)).mul(0.3)).add(vnoise(tp.div(26).add(8.1)).mul(0.2));
  const veg = L0.lessThan(3.5).and(L0.notEqual(3)); const tint = select(veg, mix(vec3(1.05, 1.02, 0.9), vec3(0.9, 1.03, 0.95), mn), vec3(1));
  const macro = tint.mul(mn.sub(0.5).mul(2).mul(mix(0.14, 0.32, far)).add(1));
  const col = vc.mul(mix(vec3(1), mix(d0, dr, steep), fade.mul(0.92))).mul(mix(vec3(1), dM, far.mul(0.4).add(0.25))).mul(macro);
  const t = mix(tdNor(L0, tp), tdNor(float(4), sp), steep); const tt = vec3(t.xy.mul(fade.mul(0.9)), t.z);
  const T1 = normalize(T.cross(nW, vec3(0, 0, 1)).add(vec3(1e-4, 0, 0))), B1 = T.cross(T1, nW);
  return { col, nrm: normalize(T1.mul(tt.x).add(B1.mul(tt.y)).add(nW.mul(tt.z))) };
}
// landgebruik (osmFeatures.landMaterial): geeft kleur (vec3), gewicht w, klasse mt en variant tv
function lcLayer(lt, vc, hasMap) {
  const box = uniform(new THREE.Vector4(lt.x0, lt.z0, lt.w, lt.h)), N = vec2(lt.n[0], lt.n[1]), base = vec2(lt.base[0], lt.base[1]);
  const pl = T.positionLocal.xz; const wq = pl.add(base).mul(N.x).div(box.z);
  const wv = vec2(vnoise(wq.mul(0.6)).mul(0.65).add(vnoise(wq.mul(2.3).add(3.1)).mul(0.35)), vnoise(wq.mul(0.6).add(17.3)).mul(0.65).add(vnoise(wq.mul(2.3).add(9.4)).mul(0.35))).sub(0.5);
  const luv = pl.sub(box.xy).div(box.zw).add(wv.mul(1.5).div(N)); // 9.7: vervormde opzoeking (zelfde als GLSL)
  const inside = step(0.0, luv.x).mul(step(0.0, luv.y)).mul(step(luv.x, 1.0)).mul(step(luv.y, 1.0));
  const lcs = texture(lt.tex, luv); const ij = ivec2(clamp(luv, 0, 0.99999).mul(N)); const a = textureLoad(lt.tex, ij).a.mul(255);
  const w = smoothstep(0, 0.12, lcs.a).mul(inside);
  const mt = floor(a.div(32).add(0.01)), ang = mod(a, 32).div(32).mul(Math.PI);
  let col = lcs.rgb; const wp = pl.add(base);
  const vn = vnoise(wp.mul(0.021)).mul(0.6).add(vnoise(wp.mul(0.11).add(7.3)).mul(0.4)); const pj = fract(sin(mod(a, 32).mul(12.9898)).mul(43758.5453));
  col = col.mul(vn.mul(0.24).add(0.86)).mul(mix(vec3(0.94, 1.0, 0.96), vec3(1.05, 0.99, 0.93), pj));
  const fw = length(T.fwidth(wp)); const amp = smoothstep(0.08, 0.35, fw).oneMinus().mul(0.2);
  const rows = float(1).sub(amp).add(amp.mul(sin(dot(wp, vec2(cos(ang), sin(ang))).mul(8.37))));
  col = select(mt.greaterThan(3.5).and(mt.lessThan(4.5)), col.mul(rows), col);
  const res = col.mul(hasMap ? 1.0 : 1.25); // zonder basistextuur: zelfde helderheidsfactor als de GLSL-versie (lum = 1 → 1,25)
  return { col: mix(vc, res, w), mt: mt.mul(step(0.5, w)), tv: mod(a, 32) };
}
function fxLayer(fx, col, rough) {
  let ripple = null; const P = T.positionWorld.xz.add(tdUniforms().o), nW = normalize(T.normalWorld), wet = live(FX.uWet), snow = live(FX.uSnow);
  if (fx.damp !== false) { const up = clamp(nW.y, 0, 1); const dm = wet.mul(mix(vnoise(P.mul(vec2(0.7, 0.05)).add(T.positionWorld.y.mul(0.3))).mul(0.45).add(0.55), 1, up));
    col = col.mul(float(1).sub(dm.mul(0.45))); rough = rough.mul(float(1).sub(dm.mul(0.62))); } // 9.7: natte materialen (zelfde als GLSL)
  if (fx.puddle) { const n = fxF(P.mul(0.23)), lim = float(1).sub(wet.mul(0.62)); const pm = smoothstep(lim, lim.add(0.06), n).mul(step(0.85, nW.y)).mul(step(0.25, wet));
    col = col.mul(mix(1, 0.45, pm)); rough = mix(rough, 0.06, pm);
    const k = live(FX.uRain).mul(0.35).mul(pm).mul(smoothstep(32, 10, length(T.positionWorld.sub(T.cameraPosition)))), g = fxRipple(P, live(FX.uFxT)).mul(k);
    ripple = { pm, n: normalize(vec3(g.x.negate(), 1, g.y.negate())) }; } // 10.0 regenrimpels
  { const cs = live4(FX.uCsh); const cp = T.positionWorld.xz.add(tdUniforms().o).add(cs.xy).mul(0.0016); const cn = fxF(cp).mul(0.7).add(fxF(cp.mul(3.1).add(5.3)).mul(0.3));
    const sh = smoothstep(float(1).sub(cs.z), float(1.12).sub(cs.z), cn).mul(cs.w); col = col.mul(float(1).sub(sh.mul(0.55))); } // 9.7: wolkenschaduw (benadering: albedo i.p.v. alleen direct licht)
  if (fx.snow !== false) { const up = smoothstep(0.55, 0.85, nW.y), n = fxF(P.mul(0.11)).mul(0.7).add(fxF(P.mul(0.9)).mul(0.3));
    const cov = smoothstep(float(1).sub(snow.mul(1.25)), float(1.12).sub(snow.mul(1.25)), n).mul(up); col = mix(col, vec3(0.93, 0.95, 0.98), cov); rough = mix(rough, 0.82, cov); }
  return { col, rough, ripple };
}

// 9.7: treinvervuiling (zelfde formule als grime.js; lokaal stelsel van het rijtuig)
function grimeLayer(kind, col, rough) {
  const P = T.positionLocal, lv = live(GRIME.level);
  if (kind === 2) { const n = vnoise(P.xz.mul(1.7)).mul(0.6).add(vnoise(P.xz.mul(7.0)).mul(0.4)); const g = lv.mul(n.mul(0.45).add(0.55));
    return { col: mix(col, vec3(0.20, 0.13, 0.08), g.mul(0.75)), rough: mix(rough, 0.95, g) }; }
  const y = P.y, n = vnoise(P.xz.mul(vec2(2.0, 0.9))).mul(0.6).add(vnoise(P.xz.mul(9.0)).mul(0.4));
  const low = float(1).sub(smoothstep(0.55, 1.9, y)).mul(n.mul(0.4).add(0.6));
  const st = pow(vnoise(vec2(P.x.mul(2.6).add(P.z.mul(0.7)), y.mul(0.35))), 3.0).mul(float(1).sub(smoothstep(2.2, 3.7, y))).mul(smoothstep(0.9, 1.6, y));
  const roof = smoothstep(3.75, 4.3, y).mul(n.mul(0.5).add(0.5));
  const g = lv.mul(clamp(low.mul(0.75).add(st.mul(0.55)).add(roof.mul(0.6)), 0, 1));
  return { col: mix(col, vec3(0.17, 0.14, 0.11), g), rough: mix(rough, 0.85, g.mul(0.8)) };
}
// ---------------------------------------------------------------- omzetting
export function needsNode(m) { const u = m?.userData; return !!(u && !m.isNodeMaterial && (u.tri || u.td || u.lt || u.fx || u.wind || u.uvScale || u.water || u.grime || u.winCut || u.lightVol)); }
export function toNodeMaterial(m) {
  const u = m.userData, n = copyMat(m);
  // kleur
  const usesVC = !!m.vertexColors && (u.td || u.lt || u.grime);
  let col = T.materialColor.rgb; if (usesVC) { n.vertexColors = false; col = col.mul(T.vertexColor().rgb); }
  let rough = T.materialRoughness, metal = T.materialMetalness, nrmW = null, ao = null;
  if (u.tri) { const L = triLayer(u.tri); col = col.mul(L.col); rough = rough.mul(L.arm.g); metal = metal.mul(mix(1, L.arm.b, float(L.metal))); nrmW = L.nrm; ao = L.arm.r; }
  let mt = float(0), tv = float(0);
  if (u.lt) { const L = lcLayer(u.lt, col, !!m.map); col = L.col; mt = L.mt; tv = L.tv; }
  if (u.td && terrainDetail.ready) { const L = tdLayer(col, mt, tv); col = L.col; nrmW = L.nrm; }
  if (u.fx) { const L = fxLayer(u.fx === true ? { puddle: false } : u.fx, col, rough); col = L.col; rough = L.rough; if (L.ripple) nrmW = normalize(mix(nrmW || normalize(T.normalWorld), L.ripple.n, L.ripple.pm)); }
  if (u.grime) { const L = grimeLayer(u.grime, col, rough); col = L.col; rough = L.rough; }
  if (u.tri || u.lt || u.td || u.fx || u.grime) { n.colorNode = vec4(col, T.materialOpacity); n.roughnessNode = rough; n.metalnessNode = metal; }
  if (u.winCut) { const P = T.positionLocal; let dmin = float(1e3); // 9.7: doorkijk – raamvlakken in de lak wegsnijden (zelfde als seePaint.js)
    for (const b of u.winCut.R) { const q = abs(P.xy.sub(vec2(b.x, b.y))).sub(vec2(b.z - 0.1, b.w - 0.1)); dmin = min(dmin, length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(0.1)); }
    n.maskNode = dmin.greaterThan(0).or(abs(P.z).lessThan(u.winCut.zs)); }
  if (nrmW) n.normalNode = toView(nrmW);
  if (ao) n.aoNode = ao;
  // 10.0: three r187 past de instancematrix toe vóór positionNode → T.positionLocal is daar al in chunkruimte (y = absolute hoogte,
  // bv. 45–60 m rond Brussel). De buiging moet uit de geometriepositie (vóór instancing) komen, anders rekte ∝ y² de gewassen
  // tientallen meters uit over het spoor (alleen WebGPU; WebGL2 gebruikt onBeforeCompile met de lokale positie).
  if (u.wind && u.windCrop) { const wind = live(WIND.strength), tm = live(WIND.time), p = T.positionLocal, g = T.positionGeometry; const ph = tm.mul(1.9).add(float(T.instanceIndex).mul(0.37)); // 9.7: gewassen buigen vanaf de grond
    const bend = max(g.y, 0).mul(max(g.y, 0)).mul(0.06).mul(wind).mul(u.wind); n.positionNode = p.add(vec3(0, 0, sin(ph).mul(bend).add(sin(ph.mul(2.7).add(g.x.mul(1.3))).mul(bend).mul(0.35)))); }
  else if (u.wind) { const amp = float(u.wind), wind = live(WIND.strength), tm = live(WIND.time); const p = T.positionLocal, g = T.positionGeometry; const hgt = max(g.y.sub(u.windLeafy ? 2.0 : 1.5), 0);
    const ph = tm.mul(1.7).add(float(T.instanceIndex).mul(0.37));
    n.positionNode = p.add(vec3(sin(ph).mul(hgt).mul(0.018).mul(wind).mul(amp).add(sin(ph.mul(3.1).add(g.x)).mul(0.03).mul(wind).mul(amp)), 0, cos(ph.mul(0.8)).mul(hgt).mul(0.012).mul(wind).mul(amp))); }
  if (u.windLeafy && m.map && m.alphaTest > 0) { const uv0 = T.uv().mul(256), dd = max(length(T.dFdx(uv0)), length(T.dFdy(uv0))); // 10.0: alfa-behoud over mipniveaus (= ALPHA_MIP in trees.js);
    n.opacityNode = texture(m.map).a.mul(T.materialOpacity).mul(T.log2(max(dd, 1)).mul(0.38).add(1)); } // geldt ook in de schaduwpass → volle boomkruinschaduwen
  if (u.uvScale && m.map) { const [bay, floorH] = u.uvScale; const is = T.attribute('iScale', 'vec3'); const nl = T.normalLocal;
    const horiz = select(abs(nl.x).greaterThan(0.5), is.z, is.x); const suv = T.uv().mul(vec2(horiz.div(bay).mul(0.25), is.y.div(floorH).mul(0.25)));
    n.colorNode = vec4(texture(m.map, suv).rgb.mul(uniform(n.color)), T.materialOpacity); // gevelkaart met geschaalde UV × kleur (instantiekleur volgt automatisch)
    if (m.emissiveMap) n.emissiveNode = texture(m.emissiveMap, suv).rgb.mul(uniform(n.emissive)).mul(uniform(0).onRenderUpdate(() => n.emissiveIntensity)); }
  if (u.water && m.normalMap) { const wt = live(WIND.time); const wuv = T.positionLocal.xz.mul(0.06).add(vec2(wt.mul(0.012), wt.mul(0.007))); /* 9.8: bewegende golven (zelfde als GLSL) */ n.normalNode = T.normalMap(texture(m.normalMap, wuv), uniform(m.normalScale)); }
  if (u.lightVol) { const e = pow(abs(dot(normalize(T.normalView), normalize(T.positionView.negate()))), LV.EDGE), vh = clamp(T.uv().y, 0, 1); // 10.0 lichtkegels (lightVolume.js)
    const h = pow(vh.mul(0.8).add(0.2), LV.H).mul(smoothstep(0, 0.06, vh.oneMinus())); n.opacityNode = live(LV.i).mul(LV.K).mul(e).mul(h); }
  n.needsUpdate = true; return n;
}

// Zet bij WebGPU de eigen materialen van nieuwe objecten om (gecachet; gedeelde materialen worden één keer omgezet).
export class MatConverter {
  constructor(r) { this.r = r; this.cache = new WeakMap(); this.pairs = []; this.dirty = true; this.count = 0; this.failed = 0; this.listen = []; }
  conv(m) {
    if (!needsNode(m)) return m; let n = this.cache.get(m);
    // 9.7.1: de lijst voor update() houdt beide materialen alleen ZWAK vast. Vroeger hield ze elk omgezet materiaal (en via de
    // node-graaf zijn texturen/uniforms) voor altijd vast: per geladen chunk bleef er geheugen hangen tot de route wisselde
    // (gemeten: ~12 MB JS-heap per gereden km met WebGPU, WebGL2 niet). Verdwijnt het origineel (dispose) → ook de kopie.
    if (!n) { try { n = toNodeMaterial(m); this.count++; const pair = [new WeakRef(m), new WeakRef(n)]; this.pairs.push(pair); const nn = n;
        n.addEventListener('dispose', () => { pair[1] = null; }); const onDisp = () => { this.cache.delete(m); pair[1] = null; nn.dispose(); }; m.addEventListener('dispose', onDisp); this.listen.push([new WeakRef(m), onDisp]); } catch (e) { this.failed++; console.warn('node-materiaal mislukt voor', m.name || m.type, e); n = m; } this.cache.set(m, n); }
    return n;
  }
  // 10.1-fix: luisteraars van dit spel van de originele materialen halen. Modules cachen materialen over spellen heen (treinen,
  // materials.js, stad); hun 'dispose'-luisteraar hield via deze converter de hele vorige renderer vast (envScene, node-graaf,
  // texturen): gemeten +200 MB heap per nieuw spel onder WebGPU (heap-snapshots na start 1, 2 en 3; ook in RC2).
  release() { for (const [ref, fn] of this.listen) ref.deref()?.removeEventListener('dispose', fn); this.listen = []; this.pairs = []; this.cache = new WeakMap(); }
  sweep(scene) {
    this.dirty = false;
    scene.traverse(o => {
      if (!o.isMesh || !o.material) return;
      if (Array.isArray(o.material)) { if (o.material.some(needsNode)) o.material = o.material.map(m => this.conv(m)); }
      else if (needsNode(o.material)) o.material = this.conv(o.material);
      if (o.isInstancedMesh && !o.geometry.attributes.iScale && (Array.isArray(o.material) ? o.material : [o.material]).some(m => m.userData?.uvScale)) addInstanceScale(o);
    });
  }
  // het spel past soms eigenschappen van het originele materiaal aan (nachtverlichting, seizoen, zichtbaarheid): meenemen
  update() {
    let k = 0; for (const p of this.pairs) { const m = p[0].deref(), n = p[1]?.deref(); if (!m || !n) continue; this.pairs[k++] = p;
      if (n.color && !n.color.equals(m.color)) n.color.copy(m.color); if (n.emissive && m.emissive && !n.emissive.equals(m.emissive)) n.emissive.copy(m.emissive);
      n.emissiveIntensity = m.emissiveIntensity ?? n.emissiveIntensity; n.opacity = m.opacity; n.visible = m.visible; n.roughness = m.roughness; n.metalness = m.metalness; n.envMapIntensity = m.envMapIntensity ?? n.envMapIntensity; }
    this.pairs.length = k;
  }
}
// per instantie de schaal (lengte van de matrixkolommen) als attribuut – voor de gevel-UV (buildings.scaledUV)
function addInstanceScale(o) {
  const g = o.geometry.clone(); g.userData = {}; const n = o.count, a = new Float32Array(n * 3), M = new THREE.Matrix4(), e = M.elements;
  for (let i = 0; i < n; i++) { o.getMatrixAt(i, M); a[i * 3] = Math.hypot(e[0], e[1], e[2]); a[i * 3 + 1] = Math.hypot(e[4], e[5], e[6]); a[i * 3 + 2] = Math.hypot(e[8], e[9], e[10]); }
  g.setAttribute('iScale', new THREE.InstancedBufferAttribute(a, 3)); o.geometry = g;
}

// ---------------------------------------------------------------- neerslag (9.0): TSL-versie van PRECIP_GLSL (weather.js), zelfde uniforms
export function precipMaterial(U) {
  const u = (k) => uniform(U[k].value).onRenderUpdate(() => U[k].value);
  const uR = u('uR'), uA = u('uA'), uYo = u('uYo'), uCol = u('uCol'), uOp = u('uOp'), uRound = u('uRound'), uRing = u('uRing'), uSoft = U.uSoft ? u('uSoft') : float(0);
  const corner = T.attribute('corner', 'vec2'), offs = T.attribute('offs', 'vec3');
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.vertexNode = T.cameraProjectionMatrix.mul(T.cameraViewMatrix).mul(vec4(offs.add(uR.mul(corner.x)).add(uA.mul(corner.y.add(uYo))), 1));
  const c = T.varying(corner, 'vC');
  const rain = float(1).sub(smoothstep(0.15, 0.5, abs(c.x))).mul(sin(clamp(c.y, 0, 1).mul(3.14159)));
  const fr = length(vec2(c.x, c.y.sub(0.5))), fs = float(1).sub(smoothstep(0, 0.5, fr)), flake = mix(float(1).sub(smoothstep(0.18, 0.5, fr)), fs.mul(fs), uSoft); // 10.0 uSoft: zachte nevelvlok
  const rl = length(vec2(c.x, c.y.sub(0.5))), ring = float(1).sub(smoothstep(0.04, 0.12, abs(rl.sub(0.36)))).mul(step(rl, 0.5));
  m.colorNode = vec4(uCol, mix(mix(rain, flake, uRound), ring, uRing).mul(uOp)); m.alphaTest = 0.01; m.fog = false; m.toneMapped = true;
  return m;
}

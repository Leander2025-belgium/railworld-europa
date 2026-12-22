// 9.0 fase 3: gescande bodemtexturen (CC0) op het terrein.
// Acht lagen in twee DataArrayTextures (albedo per kanaal genormaliseerd op het laaggemiddelde, en normal maps):
//   0 gras · 1 weide · 2 bosbodem · 3 akkergrond · 4 rots · 5 verharding · 6 zand · 7 sneeuw · 8 spoorgrind (corridor)
// De kleur blijft van het landgebruik (OSM-klasse, seizoen); de scan levert het detail (helderheid, structuur, reliëf).
// Anti-tiling: tweede monster op 9 m (90° gedraaid), detail en reliëf vervagen met de afstand. Steile hellingen → rots (biplanair).
import * as THREE from 'three';
import { scanState, CPU_LAYERS } from './scanned.js';
import { FX } from '../weather/surfaceFx.js';

const LAYERS = [...CPU_LAYERS];
// tegelmaten die 900 m (het chunkraster van de terreintextuur) exact delen, zodat er geen naden tussen chunks ontstaan
const TILE = [2, 2, 3, 2, 2.5, 2.5, 15, 2, 1.5];
export const TD_TILE = TILE;
const T = { albedo: null, normal: null, ready: false };
export const terrainDetail = T;
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

function pixels(img, S) { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, S, S); return g.getImageData(0, 0, S, S).data; }

// Bouwt de arrays uit de geladen scans (scanned.js). Ontbreekt een laag, dan wordt een neutrale laag gebruikt.
export function buildTerrainDetail() {
  if (T.ready || !scanState.ready) return T.ready;
  const S = scanState.res === '1k' ? 512 : 1024; const n = LAYERS.length;
  const A = new Uint8Array(S * S * 4 * n), N = new Uint8Array(S * S * 4 * n);
  let any = 0;
  LAYERS.forEach((name, li) => {
    const s = scanState.sets.get(name); const oa = li * S * S * 4;
    if (!s) { A.fill(128, oa, oa + S * S * 4); for (let i = 0; i < S * S; i++) { N[oa + i * 4] = 128; N[oa + i * 4 + 1] = 128; N[oa + i * 4 + 2] = 255; N[oa + i * 4 + 3] = 255; } return; }
    // KTX2-sets hebben s.src (JPG-beelden) voor deze CPU-stap; mislukt het uitlezen, dan een neutrale laag i.p.v. een vastgelopen start
    let pa, pn; try { pa = pixels(s.src ? s.src[0] : s.diff.image, S); pn = pixels(s.src ? s.src[1] : s.nor.image, S); } catch (e) { console.warn('terrainDetail', name, e.message); s.src = null; A.fill(128, oa, oa + S * S * 4); for (let i = 0; i < S * S; i++) { N[oa + i * 4] = 128; N[oa + i * 4 + 1] = 128; N[oa + i * 4 + 2] = 255; N[oa + i * 4 + 3] = 255; } return; }
    s.src = null; any++;
    // lineair gemiddelde per kanaal → laag genormaliseerd zodat het gemiddelde 0,5 wordt (shader: ×2)
    const mean = [0, 0, 0]; const lut = new Float32Array(256); for (let i = 0; i < 256; i++) lut[i] = srgbToLin(i / 255);
    for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) mean[c] += lut[pa[i * 4 + c]];
    for (let c = 0; c < 3; c++) mean[c] /= S * S;
    // per kanaal genormaliseerd: de gemiddelde tint van de scan (bv. droog geelbruin gras) verdwijnt, alleen lokale helderheids- en kleurvariatie blijft
    for (let i = 0; i < S * S; i++) { for (let c = 0; c < 3; c++) A[oa + i * 4 + c] = Math.min(255, Math.round(lut[pa[i * 4 + c]] / Math.max(1e-3, mean[c]) * 0.5 * 255)); A[oa + i * 4 + 3] = 255;
      N[oa + i * 4] = pn[i * 4]; N[oa + i * 4 + 1] = pn[i * 4 + 1]; N[oa + i * 4 + 2] = pn[i * 4 + 2]; N[oa + i * 4 + 3] = 255; }
  });
  if (!any) return false;
  const mk = (data) => { const t = new THREE.DataArrayTexture(data, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  T.albedo = mk(A); T.normal = mk(N); T.ready = true; return true;
}

const U = () => ({ tdA: { value: T.albedo }, tdN: { value: T.normal }, tdTile: { value: TILE.map(x => 1 / x) }, tdO: FX.uFxO });
// GLSL: gedeeld door het basisterrein (laag uit helling/kleur) en het OSM-landgebruik (laag uit de klasse)
const GLSL = `
uniform highp sampler2DArray tdA, tdN; uniform float tdTile[9]; uniform vec2 tdO; varying vec3 vTdW; varying vec3 vTdN;
vec3 tdAlb(float l, vec2 p) { float t = tdTile[int(l)]; vec3 a = texture(tdA, vec3(p * t, l)).rgb; vec3 b = texture(tdA, vec3(vec2(p.y, -p.x) / 9.0, l)).rgb; return a * mix(vec3(1.0), b * 2.0, 0.45) * 2.0; }
// 9.8: macrovariatie (waardenruis, 3 octaven 25–400 m) – breekt vlakke landgebruikkleuren en tegelherhaling op afstand
float tdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tdVn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(tdH(i), tdH(i + vec2(1.0, 0.0)), f.x), mix(tdH(i + vec2(0.0, 1.0)), tdH(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 tdMacro(vec2 p, float far, float L) { float n = tdVn(p / 380.0) * 0.5 + tdVn(p / 95.0 + 3.7) * 0.3 + tdVn(p / 26.0 + 8.1) * 0.2;
  float k = mix(0.14, 0.32, far); vec3 tint = L < 3.5 && L != 3.0 ? mix(vec3(1.05, 1.02, 0.9), vec3(0.9, 1.03, 0.95), n) : vec3(1.0);
  return mix(vec3(1.0), tint * (1.0 + (n - 0.5) * 2.0 * k), 1.0); }
vec3 tdNor(float l, vec2 p) { float t = tdTile[int(l)]; return texture(tdN, vec3(p * t, l)).xyz * 2.0 - 1.0; }
`;
// mt (uit osmFeatures/landMaterial): 0 geen OSM (kleur/helling) · 1 gras · 2 verhard/bebouwd · 3 water(oever) · 4 akker met rijen · 5 bos · 6 kale akker of zand · 7 rots
const FRAG = `
  { vec2 tp = vTdW.xz + tdO; vec3 nW = normalize(vTdN); float dist = length(vTdW - cameraPosition); float fade = 1.0 - smoothstep(60.0, 900.0, dist);
    vec3 vc = diffuseColor.rgb; float lum = dot(vc, vec3(0.3, 0.59, 0.11)); float sat = max(vc.r, max(vc.g, vc.b)) - min(vc.r, min(vc.g, vc.b));
    float L0 = tdMt < 0.5 ? (lum > 0.55 && sat < 0.08 ? 7.0 : vc.g > vc.r * 1.05 ? (lum < 0.09 ? 2.0 : (fract(tdVar * 0.37) > 0.5 ? 1.0 : 0.0)) : sat < 0.06 ? (lum < 0.13 ? 8.0 : 4.0) : 3.0)
      : tdMt < 1.5 ? (fract(tdVar * 0.5) > 0.4 ? 1.0 : 0.0) : tdMt < 2.5 ? 5.0 : tdMt < 4.5 ? 3.0 : tdMt < 5.5 ? 2.0 : tdMt < 6.5 ? (lum > 0.45 ? 6.0 : 3.0) : 4.0;
    float steep = 1.0 - smoothstep(0.62, 0.8, nW.y); // steile helling → rots (biplanair)
    vec2 sp = abs(nW.x) > abs(nW.z) ? vec2(tp.y, vTdW.y) : vec2(tp.x, vTdW.y);
    vec3 d0 = tdAlb(L0, tp); vec3 dr = steep > 0.01 ? tdAlb(4.0, sp) : vec3(1.0);
    vec3 dM = tdAlb(L0, tp / 19.0); float far = 1.0 - fade; // 9.8: groot monster (scan op ±40 m) houdt structuur tot de horizon
    diffuseColor.rgb = vc * mix(vec3(1.0), mix(d0, dr, steep), fade * 0.92) * mix(vec3(1.0), dM, 0.25 + 0.4 * far) * tdMacro(tp, far, L0);
    tdNw = mix(tdNor(L0, tp), tdNor(4.0, sp), steep); tdFade = fade; }
`;
const NORMAL = `
  { vec3 t = tdNw; t.xy *= tdFade * 0.9; vec3 nW = normalize(vTdN);
    vec3 T1 = normalize(cross(nW, vec3(0.0, 0.0, 1.0)) + vec3(1e-4, 0.0, 0.0)); vec3 B1 = cross(T1, nW); vec3 wN = normalize(T1 * t.x + B1 * t.y + nW * t.z);
    normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz) * faceDirection; }
`;
// Past het terreinmateriaal aan. fromLc: het materiaal heeft de OSM-landgebruikvariabelen (mt, variant) — zie osmFeatures.landMaterial
export function applyTerrainDetail(m, fromLc = false) {
  if (!T.ready || m.userData.td) return m; m.userData.td = true; m.map = null; m.normalMap = null;
  const prev = m.onBeforeCompile; const prevKey = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + 'td' + (fromLc ? 'L' : 'B');
  const u = U();
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r); Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vTdW; varying vec3 vTdN;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vTdW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTdN = normalize(mat3(modelMatrix) * objectNormal);');
    let f = sh.fragmentShader; f = '#define TD_DECL\n' + GLSL + 'vec3 tdNw = vec3(0.0, 0.0, 1.0); float tdFade = 0.0; float tdMt = 0.0, tdVar = 0.0;\n' + f;
    // bij landgebruik: na de OSM-kleur (lcEnd-marker), anders direct na color_fragment
    if (fromLc && f.includes('/*lcEnd*/')) f = f.replace('/*lcEnd*/', '/*lcEnd*/' + FRAG); else f = f.replace('#include <color_fragment>', '#include <color_fragment>' + FRAG);
    f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + NORMAL);
    sh.fragmentShader = f;
  };
  m.needsUpdate = true; return m;
}

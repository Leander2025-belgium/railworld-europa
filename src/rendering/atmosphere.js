// 9.0 fase 3: fysiek gebaseerde lucht en volumetrische wolken (eigen implementatie).
// * Atmosfeer: enkelvoudige Rayleigh- en Mie-verstrooiing over een bolvormige atmosfeer (aardstraal 6360 km, top 6420 km),
//   met optische diepte richting de zon (raymarch 12 × 4 stappen). Dezelfde formule draait in JS voor de mistkleur.
// * Wolken: raymarch door een wolkenlaag (cumulus 1.400–3.600 m) met 3D-ruis, dekking uit het weer, lichtmars naar de zon
//   (Beer–Lambert + powder), Henyey-Greenstein-fase (zilverrand) en luchtperspectief. Aantal stappen per profiel.
// * Wordt op lage resolutie (1/3) in een rendertarget berekend en door de hemelkoepel opgeschaald; zon, maan en sterren
//   tekent de koepel op volle resolutie, gedempt met de wolkentransmissie.
import * as THREE from 'three';

// 9.7: extra helderheid van een volledig bewolkte hemel (en wolken/mist) t.o.v. de heldere-hemelluminantie omhoog;
// gekalibreerd op beeld: bewolkte lucht ≈ even licht als sneeuw op de grond (CIE-bewolkt, geen fysische meting).
export const OVB = 2.0;
export const ATMO_GLSL = `
#define PI 3.14159265
const float Re = 6360e3, Ra = 6420e3; const vec3 bR = vec3(5.8e-6, 13.5e-6, 33.1e-6); const float bM = 21e-6; const float HR = 8000.0, HM = 1200.0;
vec2 rsph(vec3 ro, vec3 rd, float r) { float b = dot(ro, rd); float c = dot(ro, ro) - r * r; float d = b * b - c; if (d < 0.0) return vec2(-1.0); d = sqrt(d); return vec2(-b - d, -b + d); }
vec3 atmosphere(vec3 rd, vec3 sd, float camH, float turb) {
  vec3 ro = vec3(0.0, Re + camH, 0.0); vec2 t = rsph(ro, rd, Ra); float tmax = t.y; vec2 tg = rsph(ro, rd, Re); bool ground = tg.x > 0.0; if (ground) tmax = tg.x; tmax = min(tmax, 100000.0);
  float seg = tmax / 12.0; float odR = 0.0, odM = 0.0; vec3 sR = vec3(0.0), sM = vec3(0.0);
  float mu = dot(rd, sd); float pR = 3.0 / (16.0 * PI) * (1.0 + mu * mu); float g = 0.76; float pM = 3.0 / (8.0 * PI) * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  float bm = bM * turb;
  for (int i = 0; i < 12; i++) { vec3 p = ro + rd * (seg * (float(i) + 0.5)); float h = length(p) - Re; float hr = exp(-h / HR) * seg, hm = exp(-h / HM) * seg; odR += hr; odM += hm;
    vec2 tl = rsph(p, sd, Ra); float sl = tl.y / 4.0; float lR = 0.0, lM = 0.0; bool ok = true;
    for (int j = 0; j < 4; j++) { vec3 q = p + sd * (sl * (float(j) + 0.5)); float hl = length(q) - Re; if (hl < 0.0) { ok = false; break; } lR += exp(-hl / HR) * sl; lM += exp(-hl / HM) * sl; }
    if (ok) { vec3 tau = bR * (odR + lR) + bm * 1.1 * (odM + lM); vec3 att = exp(-tau); sR += att * hr; sM += att * hm; } }
  return sR * bR * pR + sM * bm * pM;
}
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p * 2.02 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
uniform float cBase, cTop, cCover, cDens, cSteps, cTime; uniform vec2 cWind;
float cloudD(vec3 p) { float h = (p.y - cBase) / (cTop - cBase); if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = p + vec3(cWind.x, 0.0, cWind.y) * cTime;
  float shape = fbm3(q * 0.00028); float hg = smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.55 - cCover * 0.3, h);
  float th = 1.0 - cCover; float d = smoothstep(th, th + 0.18, shape * (0.55 + 0.45 * hg) + 0.08 * hg);
  if (d > 0.0) d = max(0.0, d - (1.0 - fbm3(q * 0.0016 + 3.7)) * 0.35 * (1.0 - h * 0.5)); // erosie (randjes)
  return d * cDens; }
float hgP(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
// geeft (licht, transmissie)
vec4 clouds(vec3 ro, vec3 rd, vec3 sd, vec3 sunC, vec3 amb, float jitter) {
  if (cSteps < 0.5 || rd.y < 0.01) return vec4(0.0, 0.0, 0.0, 1.0);
  float t0 = max(0.0, (cBase - ro.y) / rd.y), t1 = (cTop - ro.y) / rd.y; t1 = min(t1, t0 + 40000.0); if (t1 <= t0) return vec4(0.0, 0.0, 0.0, 1.0);
  float n = cSteps; float st = (t1 - t0) / n; float T = 1.0; vec3 L = vec3(0.0); float mu = dot(rd, sd);
  float ph = mix(hgP(mu, 0.75), hgP(mu, -0.25), 0.3); float sig = 0.0011;
  for (int i = 0; i < 64; i++) { if (float(i) >= n) break; vec3 p = ro + rd * (t0 + st * (float(i) + jitter)); float d = cloudD(p);
    if (d > 0.003) { float ld = 0.0; for (int k = 0; k < 3; k++) ld += cloudD(p + sd * (260.0 * (float(k) + 0.5)));
      float beer = exp(-ld * 260.0 * sig); float powder = 1.0 - exp(-d * st * sig * 2.0); float h = (p.y - cBase) / (cTop - cBase);
      vec3 e = sunC * beer * mix(1.0, powder * 2.0, 0.5) * ph * 6.0 + amb * (0.35 + 0.65 * h);
      float dt = d * sig * st; float a = 1.0 - exp(-dt); L += T * a * e; T *= 1.0 - a; if (T < 0.02) break; } }
  float fadeD = 1.0 - exp(-t0 * 0.000035); return vec4(L, mix(T, 1.0, fadeD * 0.9)) * vec4(vec3(1.0 - fadeD * 0.9), 1.0);
}
`;

// Lage-resolutie pass: per pixel atmosfeer + wolken. Uitvoer: rgb = luchtkleur (lineair, al gewogen), a = wolkentransmissie
export const SKYPASS_FS = `
uniform mat4 uInvProj, uCamW; uniform vec3 sunDir, sunColor, moonDir; uniform float moonIllum; uniform float camH, skyExp, turb, night, overcast, frame, uBlend; uniform vec3 cloudTint; uniform sampler2D tPrev;
varying vec2 vUv;
${ATMO_GLSL}
void main() {
  vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec4 v = uInvProj * ndc; v /= v.w; vec3 rd = normalize((uCamW * vec4(v.xyz, 0.0)).xyz);
  vec3 sd = normalize(sunDir); vec3 sdA = sd.y < -0.05 ? normalize(vec3(moonDir.x, max(moonDir.y, 0.03), moonDir.z)) : sd; // 's nachts maanlicht (10.0: echte maanstand, nightSky.js)
  float moonK = (0.12 + 0.88 * moonIllum) * smoothstep(-0.12, 0.08, moonDir.y);
  vec3 rdA = vec3(rd.x, max(rd.y, 0.0005), rd.z);
  vec3 sky = atmosphere(normalize(rdA), sd, camH, turb) * 22.0 * skyExp;
  vec3 moonSky = atmosphere(normalize(rdA), sdA, camH, turb) * 22.0 * 0.004 * night * moonK;
  sky = sky * (1.0 - night * 0.97) + moonSky + vec3(0.002, 0.003, 0.006) * night;
  vec3 greyP = vec3(dot(sky, vec3(0.3, 0.59, 0.11))); vec3 greyC = vec3(dot(atmosphere(vec3(0.0, 1.0, 0.0), sd, camH, turb), vec3(0.3, 0.59, 0.11)) * 22.0 * skyExp * 1.25 * (1.0 + 1.4 * max(rdA.y, 0.0)) / 2.4 * (1.0 - night * 0.97)); vec3 grey = mix(greyP, greyC * (1.0 + ${OVB.toFixed(2)} * smoothstep(0.6, 0.95, overcast)), smoothstep(0.4, 0.9, overcast)) * cloudTint; sky = mix(sky, grey * 1.1, min(1.0, overcast * 0.85 + 0.3 * smoothstep(0.6, 0.9, overcast))); // 9.7: zware bewolking volgens CIE-verloop (zenit helder, horizon donkerder), zonder zonnevlek
  vec3 sunC = sunColor * (sd.y > -0.02 ? 1.0 : 0.03) * skyExp; vec3 amb = atmosphere(vec3(0.0, 1.0, 0.0), sd, camH, turb) * 22.0 * skyExp * 1.6 + vec3(0.01) * night; amb = mix(amb, vec3(dot(amb, vec3(0.3, 0.59, 0.11))), smoothstep(0.4, 0.9, overcast)) * (1.0 + ${OVB.toFixed(2)} * smoothstep(0.6, 0.95, overcast)); // 9.7: onder een wolkendek grijs (en helder) licht, geen blauwe hemel
  float j = fract(sin(dot(gl_FragCoord.xy + frame * 7.13, vec2(12.9898, 78.233))) * 43758.5453);
  vec4 c = clouds(vec3(0.0, camH, 0.0), rd, sdA, sunC * (1.0 - night) + vec3(0.03, 0.035, 0.05) * night, amb * cloudTint, j);
  vec3 col = sky * c.a + c.rgb * cloudTint;
  if (rd.y < 0.0) col = mix(col, sky * 0.5, clamp(-rd.y * 8.0, 0.0, 1.0));
  vec4 cur = vec4(col, c.a); gl_FragColor = uBlend < 0.99 ? mix(texture2D(tPrev, vUv), cur, uBlend) : cur; // temporele accumulatie (minder ruis door de jitter)
}`;

// --- JS-versie van dezelfde atmosfeer (voor de mistkleur en het hemisfeerlicht), zelfde constanten
const Re = 6360e3, Ra = 6420e3, bR = [5.8e-6, 13.5e-6, 33.1e-6], bM = 21e-6, HR = 8000, HM = 1200; const MAXP = 100000; // zichtpad begrensd: benadert meervoudige verstrooiing (bleke, blauwwitte horizon)
function rsph(o, d, r) { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2]; const c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - r * r; let q = b * b - c; if (q < 0) return [-1, -1]; q = Math.sqrt(q); return [-b - q, -b + q]; }
export function atmosphereJS(rd, sd, camH = 50, turb = 1) {
  const ro = [0, Re + camH, 0]; let tmax = rsph(ro, rd, Ra)[1]; const tg = rsph(ro, rd, Re); if (tg[0] > 0) tmax = tg[0]; tmax = Math.min(tmax, MAXP);
  const seg = tmax / 12; let odR = 0, odM = 0; const sR = [0, 0, 0], sM = [0, 0, 0];
  const mu = rd[0] * sd[0] + rd[1] * sd[1] + rd[2] * sd[2]; const pR = 3 / (16 * Math.PI) * (1 + mu * mu); const g = 0.76; const pM = 3 / (8 * Math.PI) * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5)); const bm = bM * turb;
  for (let i = 0; i < 12; i++) { const p = ro.map((v, k) => v + rd[k] * seg * (i + 0.5)); const h = Math.hypot(...p) - Re; const hr = Math.exp(-h / HR) * seg, hm = Math.exp(-h / HM) * seg; odR += hr; odM += hm;
    const sl = rsph(p, sd, Ra)[1] / 4; let lR = 0, lM = 0, ok = true;
    for (let j = 0; j < 4; j++) { const q = p.map((v, k) => v + sd[k] * sl * (j + 0.5)); const hl = Math.hypot(...q) - Re; if (hl < 0) { ok = false; break; } lR += Math.exp(-hl / HR) * sl; lM += Math.exp(-hl / HM) * sl; }
    if (ok) for (let k = 0; k < 3; k++) { const a = Math.exp(-(bR[k] * (odR + lR) + bm * 1.1 * (odM + lM))); sR[k] += a * hr; sM[k] += a * hm; } }
  return [0, 1, 2].map(k => sR[k] * bR[k] * pR + sM[k] * bm * pM);
}

// Hoogtemist voor alle ingebouwde materialen (via ShaderChunk), gedeelde uniforms (gewone objecten → niet gekloond).
export const FOGH = { h: { x: 0.00009, y: 0.0012, z: 0, w: 1 }, sun: { x: 0, y: 1, z: 0, w: 0.5 }, sunCol: { x: 1, y: 0.9, z: 0.7 },
  // 10.0 variabele mist: v = (mistbanken 0..1, schaal 1/m, drift x, drift z) in wereldcoördinaten; g = (grondmistdichtheid 1/m, grondhoogte m, 1/schaalhoogte, -)
  v: { x: 0, y: 1 / 900, z: 0, w: 0 }, g: { x: 0, y: 0, z: 1 / 25, w: 0 } };
// 10.0: mistparameters uit het weer (pure functie, getest). fog = weer-mist 0..1, el = zonshoogte (sin), wind m/s, hum = vochtigheid 0..1
// - mistbanken: bij mist en bij nevelige ochtenden; sterker bij weinig wind (wind vervaagt de banken)
// - grondmist: dunne, dichte laag vlak boven de grond rond zonsopgang (stralingsmist) en bij mistig weer
export function fogVariation(fog = 0, el = 0.5, wind = 3, hum = 0.6) {
  const dawn = Math.max(0, 1 - Math.abs(el - 0.04) / 0.22), calm = Math.max(0, 1 - wind / 9);
  const bank = Math.min(1, fog * 0.9 + dawn * hum * calm * 0.45);
  const ground = (fog * 0.012 + dawn * Math.max(0, hum - 0.45) * calm * 0.01) * (el < -0.2 ? 0.5 : 1);
  return { bank, ground };
}
export const FOG_NOISE_GLSL = `float rwFh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rwFn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rwFh(i), rwFh(i + vec2(1.0, 0.0)), f.x), mix(rwFh(i + vec2(0.0, 1.0)), rwFh(i + vec2(1.0, 1.0)), f.x), f.y); }
float rwBank(vec2 w){ return rwFn(w) * 0.65 + rwFn(w * 2.3 + 7.1) * 0.35; }`;
let fogInstalled = false;
export function installHeightFog() {
  if (fogInstalled) return; fogInstalled = true; const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW; uniform vec4 fogH; uniform vec4 fogSun; uniform vec3 fogSunCol; uniform vec4 fogV; uniform vec4 fogG;
 ${FOG_NOISE_GLSL}
 #ifdef FOG_EXP2
  uniform float fogDensity;
 #else
  uniform float fogNear; uniform float fogFar;
 #endif
#endif`;
  C.fog_fragment = `#ifdef USE_FOG
 { vec3 dv = vFogW - cameraPosition; float dist = length(dv); vec3 vd = dv / max(dist, 1e-3);
   float b = fogH.y; float hc = max(cameraPosition.y - fogH.z, 0.0); float dh = vd.y * dist;
   float integ = (b > 0.0 && abs(dh) > 0.05) ? (exp(-b * hc) - exp(-b * (hc + dh))) / (b * dh) : exp(-b * hc);
   float dens = fogH.x;
   if (fogV.x > 0.001) { vec3 mp = cameraPosition + vd * min(dist * 0.5, 700.0); dens *= mix(1.0, 0.25 + 1.5 * rwBank((mp.xz + fogV.zw) * fogV.y), fogV.x); } // 10.0 mistbanken
   float fogF = 1.0 - exp(-dens * dist * max(integ, 0.0));
   if (fogG.x > 0.0) { float b2 = fogG.z, h2 = max(cameraPosition.y - fogG.y, 0.0); float i2 = abs(dh) > 0.05 ? (exp(-b2 * h2) - exp(-b2 * max(h2 + dh, 0.0))) / (b2 * dh) : exp(-b2 * h2); // 10.0 grondmistlaag
     vec3 gp = cameraPosition + vd * min(dist, 300.0); float gb = fogV.x > 0.001 ? 0.4 + 1.2 * rwBank((gp.xz + fogV.zw) * fogV.y * 3.0) : 1.0;
     fogF = 1.0 - (1.0 - fogF) * exp(-fogG.x * gb * min(dist, 3000.0) * max(i2, 0.0)); }
 #ifdef FOG_EXP2
   fogF = max(fogF, 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth));
 #else
   fogF = max(fogF * fogH.w, smoothstep(fogNear, fogFar, vFogDepth));
 #endif
   float sunAmt = fogSun.w > 0.0 ? pow(max(dot(vd, normalize(fogSun.xyz)), 0.0), 8.0) * fogSun.w : 0.0;
   vec3 fc = fogColor + fogSunCol * sunAmt;
   gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, clamp(fogF, 0.0, 1.0)); }
#endif`;
  const add = (u) => { if (u && 'fogColor' in u) { u.fogH = { value: FOGH.h }; u.fogSun = { value: FOGH.sun }; u.fogSunCol = { value: FOGH.sunCol }; u.fogV = { value: FOGH.v }; u.fogG = { value: FOGH.g }; } };
  add(THREE.UniformsLib.fog); for (const k of Object.keys(THREE.ShaderLib)) add(THREE.ShaderLib[k].uniforms);
}

// transmissie van het zonlicht door de atmosfeer (kleur van de zon bij lage stand)
export function sunTransmitJS(sd, camH = 50, turb = 1) {
  const ro = [0, Re + camH, 0]; const tg = rsph(ro, sd, Re); if (tg[0] > 0) return [0, 0, 0]; const L = rsph(ro, sd, Ra)[1]; const n = 16, sl = L / n; let oR = 0, oM = 0;
  for (let i = 0; i < n; i++) { const q = ro.map((v, k) => v + sd[k] * sl * (i + 0.5)); const h = Math.hypot(...q) - Re; oR += Math.exp(-h / HR) * sl; oM += Math.exp(-h / HM) * sl; }
  return [0, 1, 2].map(k => Math.exp(-(bR[k] * oR + bM * turb * 1.1 * oM)));
}

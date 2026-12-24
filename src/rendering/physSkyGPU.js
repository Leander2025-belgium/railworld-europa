// 9.0: fysieke lucht + volumetrische wolken voor de WebGPU-renderer. Zelfde model en constanten als de GLSL-versie
// (atmosphere.js: ATMO_GLSL / SKYPASS_FS, renderer.js: SKY2_FS), met de hand naar WGSL vertaald:
//  - lage-resolutiepass (1/3) op een QuadMesh in een half-float render target: atmosfeer (Rayleigh + Mie) en wolkenraymarch,
//    met temporele accumulatie (ping-pong) zoals in WebGL2;
//  - hemelkoepel op volle resolutie: neemt de pass over en tekent zon, maan en sterren, gedempt met de wolkentransmissie.
// De uniforms (P.U) hebben dezelfde namen en vorm als in de WebGL2-renderer, zodat updateSky()/renderSkyPass() ongewijzigd werken.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
import { FOGH, OVB } from './atmosphere.js';
import { NIGHT_WGSL_LIB, NIGHT_WGSL_FN } from './nightSky.js';

const live = (src, key = 'value') => T.uniform(typeof src[key] === 'number' ? src[key] : 0).onRenderUpdate(() => src[key]);
const v4 = (f) => { const v = new THREE.Vector4(); return T.uniform(v).onRenderUpdate(() => { f(v); return v; }); };

export const SKY_WGSL = `
const RW_PI = 3.14159265;
const RW_RE = 6360e3; const RW_RA = 6420e3; const RW_BR = vec3f(5.8e-6, 13.5e-6, 33.1e-6); const RW_BM = 21e-6; const RW_HR = 8000.0; const RW_HM = 1200.0;
fn rw_ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
fn rw_rsph(ro: vec3f, rd: vec3f, r: f32) -> vec2f { let b = dot(ro, rd); let c = dot(ro, ro) - r * r; var d = b * b - c; if (d < 0.0) { return vec2f(-1.0); } d = sqrt(d); return vec2f(-b - d, -b + d); }
fn rw_atmo(rd: vec3f, sd: vec3f, camH: f32, turb: f32) -> vec3f {
  let ro = vec3f(0.0, RW_RE + camH, 0.0); let t = rw_rsph(ro, rd, RW_RA); var tmax = t.y; let tg = rw_rsph(ro, rd, RW_RE); if (tg.x > 0.0) { tmax = tg.x; } tmax = min(tmax, 100000.0);
  let seg = tmax / 12.0; var odR = 0.0; var odM = 0.0; var sR = vec3f(0.0); var sM = vec3f(0.0);
  let mu = dot(rd, sd); let pR = 3.0 / (16.0 * RW_PI) * (1.0 + mu * mu); let g = 0.76;
  let pM = 3.0 / (8.0 * RW_PI) * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  let bm = RW_BM * turb;
  for (var i = 0; i < 12; i++) {
    let p = ro + rd * (seg * (f32(i) + 0.5)); let h = length(p) - RW_RE; let hr = exp(-h / RW_HR) * seg; let hm = exp(-h / RW_HM) * seg; odR += hr; odM += hm;
    let tl = rw_rsph(p, sd, RW_RA); let sl = tl.y / 4.0; var lR = 0.0; var lM = 0.0; var ok = true;
    for (var j = 0; j < 4; j++) { let q = p + sd * (sl * (f32(j) + 0.5)); let hl = length(q) - RW_RE; if (hl < 0.0) { ok = false; break; } lR += exp(-hl / RW_HR) * sl; lM += exp(-hl / RW_HM) * sl; }
    if (ok) { let tau = RW_BR * (odR + lR) + vec3f(bm * 1.1 * (odM + lM)); let att = exp(-tau); sR += att * hr; sM += att * hm; }
  }
  return sR * RW_BR * pR + sM * bm * pM;
}
fn rw_hash3(p0: vec3f) -> f32 { var p = fract(p0 * 0.3183099 + 0.1); p = p * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
fn rw_noise3(x: vec3f) -> f32 { let i = floor(x); var f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rw_hash3(i), rw_hash3(i + vec3f(1.0, 0.0, 0.0)), f.x), mix(rw_hash3(i + vec3f(0.0, 1.0, 0.0)), rw_hash3(i + vec3f(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(rw_hash3(i + vec3f(0.0, 0.0, 1.0)), rw_hash3(i + vec3f(1.0, 0.0, 1.0)), f.x), mix(rw_hash3(i + vec3f(0.0, 1.0, 1.0)), rw_hash3(i + vec3f(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
fn rw_fbm3(p0: vec3f) -> f32 { var s = 0.0; var a = 0.5; var p = p0; for (var i = 0; i < 4; i++) { s += a * rw_noise3(p); p = p * 2.02 + vec3f(1.7, 9.2, 3.1); a *= 0.5; } return s; }
// cp = (basis, top, dekking, dichtheid), cw = (wind x, wind z, tijd, stappen)
fn rw_cloudD(p: vec3f, cp: vec4f, cw: vec4f) -> f32 {
  let h = (p.y - cp.x) / (cp.y - cp.x); if (h < 0.0 || h > 1.0) { return 0.0; }
  let q = p + vec3f(cw.x, 0.0, cw.y) * cw.z;
  let shape = rw_fbm3(q * 0.00028); let hg = rw_ss(0.0, 0.12, h) * rw_ss(1.0, 0.55 - cp.z * 0.3, h);
  let th = 1.0 - cp.z; var d = rw_ss(th, th + 0.18, shape * (0.55 + 0.45 * hg) + 0.08 * hg);
  if (d > 0.0) { d = max(0.0, d - (1.0 - rw_fbm3(q * 0.0016 + vec3f(3.7))) * 0.35 * (1.0 - h * 0.5)); }
  return d * cp.w;
}
fn rw_hg(c: f32, g: f32) -> f32 { let g2 = g * g; return (1.0 - g2) / (4.0 * RW_PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
fn rw_clouds(ro: vec3f, rd: vec3f, sd: vec3f, sunC: vec3f, amb: vec3f, jitter: f32, cp: vec4f, cw: vec4f) -> vec4f {
  if (cw.w < 0.5 || rd.y < 0.01) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let t0 = max(0.0, (cp.x - ro.y) / rd.y); var t1 = (cp.y - ro.y) / rd.y; t1 = min(t1, t0 + 40000.0); if (t1 <= t0) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let n = cw.w; let st = (t1 - t0) / n; var Tr = 1.0; var L = vec3f(0.0); let mu = dot(rd, sd);
  let ph = mix(rw_hg(mu, 0.75), rw_hg(mu, -0.25), 0.3); let sig = 0.0011;
  for (var i = 0; i < 64; i++) {
    if (f32(i) >= n) { break; }
    let p = ro + rd * (t0 + st * (f32(i) + jitter)); let d = rw_cloudD(p, cp, cw);
    if (d > 0.003) {
      var ld = 0.0; for (var k = 0; k < 3; k++) { ld += rw_cloudD(p + sd * (260.0 * (f32(k) + 0.5)), cp, cw); }
      let beer = exp(-ld * 260.0 * sig); let powder = 1.0 - exp(-d * st * sig * 2.0); let h = (p.y - cp.x) / (cp.y - cp.x);
      let e = sunC * beer * mix(1.0, powder * 2.0, 0.5) * ph * 6.0 + amb * (0.35 + 0.65 * h);
      let dt = d * sig * st; let a = 1.0 - exp(-dt); L += Tr * a * e; Tr *= 1.0 - a; if (Tr < 0.02) { break; }
    }
  }
  let fadeD = 1.0 - exp(-t0 * 0.000035); return vec4f(L * (1.0 - fadeD * 0.9), mix(Tr, 1.0, fadeD * 0.9));
}
`;

// pass: P1 = (camH, skyExp, turb, night), P2 = (overcast, frame, -, -)
// 10.0: kern per kijkrichting (rd, jitter j) – gedeeld door de schermpass en de omgevingskaart (zelfde als DIRECT in renderer.js SKY2_FS)
const CORE_FN = `fn rw_skyCore(rd: vec3f, j: f32, sunDir: vec3f, sunColor: vec3f, P1: vec4f, P2: vec4f, cloudTint: vec3f, cp: vec4f, cw: vec4f, mo: vec4f) -> vec4f {
  let camH = P1.x; let skyExp = P1.y; let turb = P1.z; let night = P1.w; let overcast = P2.x;
  let sd = normalize(sunDir); var sdA = sd; if (sd.y < -0.05) { sdA = normalize(vec3f(mo.x, max(mo.y, 0.03), mo.z)); } let moonK = (0.12 + 0.88 * mo.w) * smoothstep(-0.12, 0.08, mo.y);
  let rdA = normalize(vec3f(rd.x, max(rd.y, 0.0005), rd.z));
  var sky = rw_atmo(rdA, sd, camH, turb) * 22.0 * skyExp;
  let moonSky = rw_atmo(rdA, sdA, camH, turb) * 22.0 * 0.004 * night * moonK;
  sky = sky * (1.0 - night * 0.97) + moonSky + vec3f(0.002, 0.003, 0.006) * night;
  let greyP = vec3f(dot(sky, vec3f(0.3, 0.59, 0.11))); let greyC = vec3f(dot(rw_atmo(vec3f(0.0, 1.0, 0.0), sd, camH, turb), vec3f(0.3, 0.59, 0.11)) * 22.0 * skyExp * 1.25 * (1.0 + 1.4 * max(rdA.y, 0.0)) / 2.4 * (1.0 - night * 0.97)); let grey = mix(greyP, greyC * (1.0 + ${OVB.toFixed(2)} * smoothstep(0.6, 0.95, overcast)), smoothstep(0.4, 0.9, overcast)) * cloudTint; sky = mix(sky, grey * 1.1, min(1.0, overcast * 0.85 + 0.3 * smoothstep(0.6, 0.9, overcast))); // 9.7: CIE-bewolkt
  var sunVis = 0.03; if (sd.y > -0.02) { sunVis = 1.0; }
  let sunC = sunColor * sunVis * skyExp; let amb0 = rw_atmo(vec3f(0.0, 1.0, 0.0), sd, camH, turb) * 22.0 * skyExp * 1.6 + vec3f(0.01) * night; let amb = mix(amb0, vec3f(dot(amb0, vec3f(0.3, 0.59, 0.11))), smoothstep(0.4, 0.9, overcast)) * (1.0 + ${OVB.toFixed(2)} * smoothstep(0.6, 0.95, overcast));
  let c = rw_clouds(vec3f(0.0, camH, 0.0), rd, sdA, sunC * (1.0 - night) + vec3f(0.03, 0.035, 0.05) * night, amb * cloudTint, j, cp, cw);
  var col = sky * c.a + c.rgb * cloudTint;
  if (rd.y < 0.0) { col = mix(col, sky * 0.5, clamp(-rd.y * 8.0, 0.0, 1.0)); }
  return vec4f(col, c.a);
}`;
const PASS_FN = `fn rw_skyPass(uv: vec2f, invProj: mat4x4f, camW: mat4x4f, sunDir: vec3f, sunColor: vec3f, P1: vec4f, P2: vec4f, cloudTint: vec3f, cp: vec4f, cw: vec4f, mo: vec4f) -> vec4f {
  let ndc = vec4f(uv * 2.0 - 1.0, 1.0, 1.0); var v = invProj * ndc; v = v / v.w; let rd = normalize((camW * vec4f(v.xyz, 0.0)).xyz);
  let j = fract(sin(dot(uv * vec2f(1931.0, 1087.0) + P2.y * 7.13, vec2f(12.9898, 78.233))) * 43758.5453);
  return rw_skyCore(rd, j, sunDir, sunColor, P1, P2, cloudTint, cp, cw, mo);
}`;

// koepel: s = pass (rgb, transmissie), d = kijkrichting; Q = (night, time, sunSize, -)
const DOME_FN = `fn rw_skyDome(s: vec4f, d0: vec3f, sunDir: vec3f, sunColor: vec3f, Q: vec4f, R0: vec3f, R1: vec3f, R2: vec3f, mo: vec4f, ms: vec3f) -> vec3f {
  let d = normalize(d0); var col = s.rgb; let Tr = s.a; let night = Q.x; let time = Q.y; let sunSize = Q.z;
  let sd2 = max(dot(d, normalize(sunDir)), 0.0);
  let disk = smoothstep(1.0 - sunSize, 1.0 - sunSize * 0.6, sd2) * (1.0 - smoothstep(0.6, 0.9, Q.w)); col += sunColor * disk * 40.0 * Tr * smoothstep(-0.01, 0.01, d.y);
  col += rw_nightSky(d, time, night, Tr, R0, R1, R2, mo.xyz, ms, mo.w); // 10.0: sterren, Melkweg, maan (nightSky.js)
  return col;
}`;

export function createPhysGPU(r, skyU, steps) {
  const U = { sunDir: skyU.sunDir, sunColor: { value: new THREE.Color(1, 0.95, 0.85) }, night: skyU.night, time: skyU.time, overcast: { value: 0 }, camH: { value: 50 }, skyExp: { value: 1 }, turb: { value: 1 }, cloudTint: { value: new THREE.Color(1, 1, 1) },
    cBase: { value: 1400 }, cTop: { value: 3600 }, cCover: { value: 0.4 }, cDens: { value: 1 }, cSteps: { value: steps }, cTime: { value: 0 }, cWind: { value: new THREE.Vector2(7, 2.5) }, tPrev: { value: null }, uBlend: { value: 1 },
    uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, frame: { value: 0 } };
  const lib = T.wgsl(SKY_WGSL), coreFn = T.wgslFn(CORE_FN, [lib]);
  const nightFn = T.wgslFn(NIGHT_WGSL_FN, [T.wgsl(NIGHT_WGSL_LIB)]);
  const passFn = T.wgslFn(PASS_FN, [coreFn]), domeFn = T.wgslFn(DOME_FN, [nightFn]);
  // 10.0 nachthemel: rotatie lokaal→equatoriaal, maanrichting + verlichte fractie, zonrichting voor de maanfase (Renderer.setNightSky)
  const NS = { R0: T.uniform(skyU.uSkyR0.value), R1: T.uniform(skyU.uSkyR1.value), R2: T.uniform(skyU.uSkyR2.value), mo: v4(v => v.set(skyU.moonDir.value.x, skyU.moonDir.value.y, skyU.moonDir.value.z, skyU.moonIllum.value)), ms: T.uniform(skyU.moonSun.value) };
  const P1 = v4(v => v.set(U.camH.value, U.skyExp.value, U.turb.value, U.night.value)), P2 = v4(v => v.set(U.overcast.value, U.frame.value, 0, 0));
  const cp = v4(v => v.set(U.cBase.value, U.cTop.value, U.cCover.value, U.cDens.value)), cw = v4(v => v.set(U.cWind.value.x, U.cWind.value.y, U.cTime.value, U.cSteps.value));
  const sunDir = T.uniform(U.sunDir.value), sunColor = T.uniform(U.sunColor.value), tint = T.uniform(U.cloudTint.value);
  const uv = T.vec2(T.screenUV.x, T.screenUV.y.oneMinus()); // WebGPU: schermcoördinaten met y omlaag → NDC zoals in WebGL
  const cur = passFn({ uv, invProj: T.uniform(U.uInvProj.value), camW: T.uniform(U.uCamW.value), sunDir, sunColor, P1, P2, cloudTint: tint, cp, cw, mo: NS.mo });
  const mkRT = () => new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const rt = mkRT(), rt2 = mkRT();
  const prev = T.texture(rt2.texture), blend = live(U.uBlend);
  const passMat = new THREE.NodeMaterial(); passMat.fragmentNode = T.mix(prev.sample(T.screenUV), cur, blend); passMat.depthTest = false; passMat.depthWrite = false;
  const quad = new THREE.QuadMesh(passMat);
  const domeTex = T.texture(rt.texture);
  const Q = v4(v => v.set(U.night.value, U.time.value, skyU.sunSize.value, U.overcast.value));
  const dome = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  dome.colorNode = domeFn({ s: domeTex.sample(T.screenUV), d0: T.positionWorld.sub(T.cameraPosition), sunDir, sunColor, Q, ...NS });
  // 10.0: omgevingskaart (PMREM) uit dezelfde fysieke lucht, direct per richting berekend (WebGL2: SKY2_FS met DIRECT, 6 wolkenstappen).
  // Zonder dit vulde de 8.x-lucht de omgevingskaart: 's nachts ~20× te helder en blauw (gevels bijna wit in de verte).
  const cw6 = v4(v => v.set(U.cWind.value.x, U.cWind.value.y, U.cTime.value, 6));
  const env = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  const dEnv = T.positionWorld.sub(T.cameraPosition);
  env.colorNode = domeFn({ s: coreFn({ rd: T.normalize(dEnv), j: T.float(0.5), sunDir, sunColor, P1, P2, cloudTint: tint, cp, cw: cw6, mo: NS.mo }), d0: dEnv, sunDir, sunColor, Q, ...NS }); env.name = 'sky env (WGSL)';
  return { U, domeU: { tSky: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } }, passMat, quad, dome, env, rt, rt2, prevNode: prev, domeNode: domeTex, cam: null, frame: 0, prevQ: new THREE.Quaternion(), fresh: true, gpu: true };
}

// hoogtemist met zonnestrooiing (zelfde formule als installHeightFog voor WebGL2), als scene.fogNode; leest FOGH en scene.fog
export function heightFogNode(fogObj) {
  const { Fn, vec4, float, exp, max, clamp, smoothstep, select, pow, dot, normalize, mix, output, positionWorld, cameraPosition, positionView } = T;
  const fh = v4(v => v.set(FOGH.h.x, FOGH.h.y, FOGH.h.z, FOGH.h.w)), fs = v4(v => v.set(FOGH.sun.x, FOGH.sun.y, FOGH.sun.z, FOGH.sun.w));
  const sc3 = new THREE.Vector3(), fsc = T.uniform(sc3).onRenderUpdate(() => sc3.set(FOGH.sunCol.x, FOGH.sunCol.y, FOGH.sunCol.z));
  const fv = v4(v => v.set(FOGH.v.x, FOGH.v.y, FOGH.v.z, FOGH.v.w)), fg = v4(v => v.set(FOGH.g.x, FOGH.g.y, FOGH.g.z, FOGH.g.w));
  const fcol = T.reference('color', 'color', fogObj), near = T.reference('near', 'float', fogObj), far = T.reference('far', 'float', fogObj);
  return Fn(() => {
    const dv = positionWorld.sub(cameraPosition), dist = dv.length(), vd = dv.div(dist.max(1e-3));
    const b = fh.y, hc = cameraPosition.y.sub(fh.z).max(0), dh = vd.y.mul(dist), e0 = exp(b.mul(hc).negate());
    const integ = select(dh.abs().greaterThan(0.05), e0.sub(exp(b.mul(hc.add(dh)).negate())).div(b.mul(dh)), e0);
    // 10.0 mistbanken + grondmistlaag (zelfde als fog_fragment in atmosphere.js)
    const fh2 = (p) => T.fract(T.sin(dot(p, T.vec2(127.1, 311.7))).mul(43758.5453)), fn = (p) => { const i = T.floor(p), f0 = T.fract(p), u = f0.mul(f0).mul(float(3).sub(f0.mul(2))); return mix(mix(fh2(i), fh2(i.add(T.vec2(1, 0))), u.x), mix(fh2(i.add(T.vec2(0, 1))), fh2(i.add(T.vec2(1, 1))), u.x), u.y); };
    const bank = (w) => fn(w).mul(0.65).add(fn(w.mul(2.3).add(7.1)).mul(0.35));
    const mp = cameraPosition.add(vd.mul(T.min(dist.mul(0.5), 700))), dens = fh.x.mul(mix(float(1), bank(mp.xz.add(fv.zw).mul(fv.y)).mul(1.5).add(0.25), fv.x));
    let fH = float(1).sub(exp(dens.negate().mul(dist).mul(integ.max(0))));
    const b2 = fg.z, h2 = cameraPosition.y.sub(fg.y).max(0), e2 = exp(b2.mul(h2).negate()), i2 = select(dh.abs().greaterThan(0.05), e2.sub(exp(b2.mul(h2.add(dh).max(0)).negate())).div(b2.mul(dh)), e2);
    const gp = cameraPosition.add(vd.mul(T.min(dist, 300))), gb = select(fv.x.greaterThan(0.001), bank(gp.xz.add(fv.zw).mul(fv.y.mul(3))).mul(1.2).add(0.4), float(1));
    fH = select(fg.x.greaterThan(0), float(1).sub(fH.oneMinus().mul(exp(fg.x.negate().mul(gb).mul(T.min(dist, 3000)).mul(i2.max(0))))), fH);
    const f = max(fH.mul(fh.w), smoothstep(near, far, positionView.z.negate()));
    const sunAmt = select(fs.w.greaterThan(0), pow(max(dot(vd, normalize(fs.xyz)), 0), 8).mul(fs.w), float(0));
    return vec4(mix(output.rgb, fcol.add(fsc.mul(sunAmt)), clamp(f, 0, 1)), output.a);
  })();
}

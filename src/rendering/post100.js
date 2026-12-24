// 10.0 Next Generation: twee schermruimte-effecten op basis van de dieptebuffer, zelfde algoritme voor WebGL2 (GLSL) en WebGPU (TSL).
//
// 1. Natte reflecties (SSR): uit de diepte wordt per pixel de positie en de normaal in camerruimte gereconstrueerd. Alleen vrijwel
//    horizontale oppervlakken (perron, asfalt, ballast, plassen) reflecteren, en alleen als ze nat zijn (weer.wet). De gereflecteerde
//    straal wordt in SSR_STEPS stappen door het beeld gevolgd; raakt hij geometrie, dan wordt die kleur bijgemengd met Fresnel (Schlick)
//    en vervaagt hij naar de beeldrand. Wat niet in beeld staat kan niet gespiegeld worden (beperking van elke SSR-techniek).
// 2. Bewegingsonscherpte (camera): de wereldpositie van elke pixel wordt met de vorige view-projectie teruggeprojecteerd; langs die
//    schermvector wordt MB_SAMPLES keer bemonsterd. De lucht (ver vlak) vervaagt alleen bij draaien. Objecten die met de camera mee-
//    bewegen (cabine, eigen trein in cabine-/achtervolgcamera) zouden bij die reprojectie ten onrechte vervagen; daarom wordt de eigen
//    trein uitgesloten met een keten van capsules langs de trein (TP_N punten, straal TP_R). Andere bewegende objecten (AI-treinen,
//    auto's) hebben geen eigen snelheidsbuffer: zij vervagen alleen door de camerabeweging (zie LIMITATIONS).
import * as THREE from 'three';

export const SSR_STEPS = 24, MB_SAMPLES = 8;
// sterktes per instelling (settings.motionBlur): uit / subtiel / normaal
export const MB_LEVELS = { off: 0, subtle: 0.5, normal: 1 };
export const MB_MAX = 0.04;
export const TP_N = 5, TP_R = 3.2; // punten langs de eigen trein, capsulestraal (m) // maximale vervaging als fractie van de beeldbreedte (begrenst ook sprongen bij camerawissel)

// gedeelde per-frame parameters (rendereronafhankelijk, testbaar zonder GPU)
export function postParams(r, s, out = {}) {
  const cam = r.camera; out.wet = Math.max(0, Math.min(1, r.wetF ?? 0)) * (s.wetReflections === false ? 0 : 1);
  out.mb = (MB_LEVELS[s.motionBlur] ?? MB_LEVELS.subtle) * (r.g?.motionBlur ? 1 : 0);
  out.prevVP = out.prevVP || new THREE.Matrix4(); out.curVP = out.curVP || new THREE.Matrix4(); out.invVP = out.invVP || new THREE.Matrix4();
  cam.updateMatrixWorld(); out.curVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); out.invVP.copy(out.curVP).invert();
  // 10.0: vervaging = cameraverplaatsing over een vaste sluitertijd van 1/60 s, afgeleid uit de camerasnelheid: verplaatsing en
  // rotatie gedeeld door de simulatietijd sinds het vorige gerenderde frame (r.simAcc, opgeteld door de game; ook over frames die
  // de renderer oversloeg omdat de GPU-wachtrij bezet was). Zo hangt de vervaging niet af van de framerate of van overgeslagen
  // frames. Eerste frame, teleport/camerawissel (> 400 m/s) of pauze: geen vervaging.
  const acc = r.simAcc; r.simAcc = 0; const step = Math.max(1e-3, acc > 0 ? acc : (r.frameDt ?? 1 / 60));
  const wp = out._wp || (out._wp = new THREE.Vector3()), wq = out._wq || (out._wq = new THREE.Quaternion()), ws = out._ws || (out._ws = new THREE.Vector3());
  cam.matrixWorld.decompose(wp, wq, ws); const jump = out.lastPos ? out.lastPos.distanceTo(wp) : Infinity;
  out.camV = Number.isFinite(jump) ? jump / step : 0;
  if (!out.lastPos || out.camV > 400 || r.paused) { out.prevVP.copy(out.curVP); out.mbNow = 0; }
  else { const f = (1 / 60) / step, pp = (out._pp3 || (out._pp3 = new THREE.Vector3())).copy(wp).sub(out.lastPos).multiplyScalar(-f).add(wp);
    const pq = (out._pq || (out._pq = new THREE.Quaternion())).copy(wq).slerp(out.lastQ, Math.min(1, f)); const m = (out._pm || (out._pm = new THREE.Matrix4())).compose(pp, pq, ws);
    out.prevVP.multiplyMatrices(cam.projectionMatrix, m.invert()); out.mbNow = out.mb; }
  out.shutter = 1;
  // testhaak (alleen e2e): vaste camerabeweging per frame (wereldverschuiving in m) op een stilstaand beeld, zodat 'met' en 'zonder'
  // vervaging exact hetzelfde beeld tonen. Niet gebruikt in het spel.
  if (r.mbTestShift) { const m = (out._m = out._m || new THREE.Matrix4()).copy(cam.matrixWorld); m.elements[12] -= r.mbTestShift.x; m.elements[13] -= r.mbTestShift.y; m.elements[14] -= r.mbTestShift.z;
    out.prevVP.multiplyMatrices(cam.projectionMatrix, m.invert()); out.mbNow = out.mb; out.shutter = 1; }
  out.lastPos = (out.lastPos || new THREE.Vector3()).copy(wp); out.lastQ = (out.lastQ || new THREE.Quaternion()).copy(wq);
  // eigen trein (rendercoördinaten, door de game gezet): TP_N punten; zonder trein ver weg plaatsen
  out.tp = out.tp || Array.from({ length: TP_N }, () => new THREE.Vector3()); const T = r.trainPts;
  for (let i = 0; i < TP_N; i++) if (T && T.length >= 3 * TP_N) out.tp[i].set(T[3 * i], T[3 * i + 1], T[3 * i + 2]); else out.tp[i].set(1e7, -1e7, 1e7);
  return out;
}
// na het renderen: huidige matrix wordt de vorige
export function postAfter(out) { /* 10.0: prevVP wordt per frame uit de camerasnelheid berekend (postParams) */ }

const COMMON = `
  vec3 worldAt(vec2 uv, float d) { vec4 c = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec4 w = invVP * c; return w.xyz / w.w; }
  vec2 toUV(vec3 w) { vec4 c = curVP * vec4(w, 1.0); return c.xy / c.w * 0.5 + 0.5; }
  float depthOf(vec3 w) { vec4 c = curVP * vec4(w, 1.0); return (c.z / c.w) * 0.5 + 0.5; }
  float segD(vec3 p, vec3 a, vec3 b) { vec3 ab = b - a; float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0); return length(p - a - ab * t); }
  float inTrain(vec3 w) { float d = 1e9; for (int i = 0; i < ${TP_N - 1}; i++) d = min(d, segD(w, tp[i], tp[i + 1])); return 1.0 - smoothstep(${TP_R.toFixed(1)}, ${(TP_R + 1).toFixed(1)}, d); }`;

export const POST100_GLSL = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, invVP: { value: new THREE.Matrix4() }, curVP: { value: new THREE.Matrix4() }, prevVP: { value: new THREE.Matrix4() },
    camPos: { value: new THREE.Vector3() }, tp: { value: Array.from({ length: TP_N }, () => new THREE.Vector3(1e7, -1e7, 1e7)) }, wet: { value: 0 }, mb: { value: 0 }, shutter: { value: 1 }, texel: { value: new THREE.Vector2(1 / 1024, 1 / 768) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform mat4 invVP, curVP, prevVP; uniform vec3 camPos; uniform vec3 tp[${TP_N}]; uniform float wet, mb, shutter; uniform vec2 texel; varying vec2 vUv;
  ${COMMON}
  void main() {
    vec4 base = texture2D(tDiffuse, vUv); vec3 col = base.rgb; float d = texture2D(tDepth, vUv).x;
    if (wet > 0.01 && d < 0.9999) {
      // normaal uit de diepte: per as de buur met het kleinste diepteverschil (geen randartefacten op silhouetten)
      vec2 tx = vec2(texel.x, 0.0), ty = vec2(0.0, texel.y); float dxp = texture2D(tDepth, vUv + tx).x, dxm = texture2D(tDepth, vUv - tx).x, dyp = texture2D(tDepth, vUv + ty).x, dym = texture2D(tDepth, vUv - ty).x;
      vec3 p = worldAt(vUv, d);
      vec3 ex = abs(dxp - d) < abs(dxm - d) ? worldAt(vUv + tx, dxp) - p : p - worldAt(vUv - tx, dxm);
      vec3 ey = abs(dyp - d) < abs(dym - d) ? worldAt(vUv + ty, dyp) - p : p - worldAt(vUv - ty, dym);
      vec3 n = normalize(cross(ex, ey)); if (n.y < 0.0) n = -n;
      float flatF = smoothstep(0.90, 0.985, n.y), dist = length(p - camPos);
      if (flatF > 0.0 && dist < 400.0) {
        vec3 v = normalize(p - camPos), rd = reflect(v, vec3(0.0, 1.0, 0.0)); float stepLen = clamp(dist * 0.05, 0.2, 5.0), prevLen = 0.0;
        float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); vec3 q = p + rd * (0.05 + stepLen * j * 0.5); vec2 huv = vec2(0.0); float found = 0.0;
        for (int i = 0; i < ${SSR_STEPS}; i++) {
          q += rd * stepLen; prevLen = stepLen; stepLen *= 1.12; vec2 uv = toUV(q);
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
          float sd = texture2D(tDepth, uv).x; if (sd >= 0.9999) continue;
          float over = length(q - camPos) - length(worldAt(uv, sd) - camPos); // > 0: straal zit achter het oppervlak
          if (over > 0.0 && over < prevLen * 1.5 + 0.3) {
            vec3 lo = q - rd * prevLen, hi = q; // binaire verfijning: geen trapstrepen
            for (int k = 0; k < 5; k++) { vec3 m = (lo + hi) * 0.5; vec2 mu = toUV(m); float md = texture2D(tDepth, mu).x; if (length(m - camPos) > length(worldAt(mu, md) - camPos)) hi = m; else lo = m; }
            huv = toUV(hi); vec2 e = min(huv, 1.0 - huv); found = smoothstep(0.0, 0.1, min(e.x, e.y)); break; }
        }
        if (found > 0.0) {
          float bl = texel.y * (2.0 + dist * 0.08); // nat beton is geen spiegel: lichte verticale vervaging, groeiend met de afstand
          vec3 hit = (texture2D(tDiffuse, huv).rgb * 2.0 + texture2D(tDiffuse, huv + vec2(0.0, bl)).rgb + texture2D(tDiffuse, huv - vec2(0.0, bl)).rgb) * 0.25;
          float fres = 0.04 + 0.96 * pow(1.0 - max(dot(-v, vec3(0.0, 1.0, 0.0)), 0.0), 5.0);
          col = mix(col, hit, found * flatF * wet * clamp(fres * 1.6, 0.0, 0.8) * (1.0 - smoothstep(250.0, 400.0, dist)));
        }
      }
    }
    if (mb > 0.001) {
      vec3 w = worldAt(vUv, min(d, 0.99999)); vec4 pc = prevVP * vec4(w, 1.0); vec2 vel = (vUv - (pc.xy / pc.w * 0.5 + 0.5)) * mb * shutter * (1.0 - inTrain(w));
      float L = length(vel); if (L > ${MB_MAX.toFixed(3)}) vel *= ${MB_MAX.toFixed(3)} / L;
      if (L > 0.0005) { vec3 acc = col; for (int i = 1; i < ${MB_SAMPLES}; i++) { float t = float(i) / float(${MB_SAMPLES - 1}) - 0.5; acc += texture2D(tDiffuse, clamp(vUv - vel * t, 0.0, 1.0)).rgb; } col = acc / float(${MB_SAMPLES}); }
    }
    gl_FragColor = vec4(col, base.a); }`
};

// WebGPU: dezelfde berekening als TSL-node. Geeft { node, u } terug; u bevat de uniforms die render() per frame vult.
export function post100TSL(TSL, colT, depthT) {
  const { Fn, Loop, If, Break, uniform, vec2, vec3, vec4, float, mat4: _m, dot, mix, pow, length, normalize, cross, reflect, smoothstep, clamp, fract, sin, max, min, screenUV, screenCoordinate, select } = TSL;
  const u = { invVP: uniform(new THREE.Matrix4()), curVP: uniform(new THREE.Matrix4()), prevVP: uniform(new THREE.Matrix4()), camPos: uniform(new THREE.Vector3()), tp: Array.from({ length: TP_N }, () => uniform(new THREE.Vector3(1e7, -1e7, 1e7))), wet: uniform(0), mb: uniform(0), shutter: uniform(1), texel: uniform(new THREE.Vector2(1 / 1024, 1 / 768)) };
  // WebGPU: uv y omlaag, NDC-diepte 0..1 (geen *2-1 op z)
  const toNDC = (uv) => vec2(uv.x.mul(2).sub(1), uv.y.oneMinus().mul(2).sub(1));
  const worldAt = (uv, d) => { const w = u.invVP.mul(vec4(toNDC(uv), d, 1)); return w.xyz.div(w.w); };
  const toUV = (w) => { const c = u.curVP.mul(vec4(w, 1)); const n = c.xy.div(c.w); return vec2(n.x.mul(0.5).add(0.5), n.y.mul(0.5).add(0.5).oneMinus()); };
  const depthOf = (w) => { const c = u.curVP.mul(vec4(w, 1)); return c.z.div(c.w); };
  const segD = (p, a, b) => { const ab = b.sub(a), t = clamp(dot(p.sub(a), ab).div(max(dot(ab, ab), 1e-4)), 0, 1); return length(p.sub(a).sub(ab.mul(t))); };
  const inTrain = (w) => { let d = segD(w, u.tp[0], u.tp[1]); for (let i = 1; i < TP_N - 1; i++) d = min(d, segD(w, u.tp[i], u.tp[i + 1])); return smoothstep(TP_R, TP_R + 1, d).oneMinus(); };
  const node = Fn(() => {
    const base = colT.sample(screenUV), col = base.rgb.toVar(), d = depthT.sample(screenUV).level(0).r;
    If(u.wet.greaterThan(0.01).and(d.lessThan(0.9999)), () => {
      const tx = vec2(u.texel.x, 0), ty = vec2(0, u.texel.y), dS = (o) => depthT.sample(screenUV.add(o)).level(0).r;
      const dxp = dS(tx), dxm = dS(tx.negate()), dyp = dS(ty.negate()), dym = dS(ty); // WebGPU: +y in beeld = -uv.y
      const p = worldAt(screenUV, d);
      const ex = select(dxp.sub(d).abs().lessThan(dxm.sub(d).abs()), worldAt(screenUV.add(tx), dxp).sub(p), p.sub(worldAt(screenUV.sub(tx), dxm)));
      const ey = select(dyp.sub(d).abs().lessThan(dym.sub(d).abs()), worldAt(screenUV.sub(ty), dyp).sub(p), p.sub(worldAt(screenUV.add(ty), dym)));
      const n0 = normalize(cross(ex, ey)), n = select(n0.y.lessThan(0), n0.negate(), n0);
      const flat = smoothstep(0.90, 0.985, n.y), dist = length(p.sub(u.camPos));
      If(flat.greaterThan(0).and(dist.lessThan(400)), () => {
        const v = normalize(p.sub(u.camPos)), rd = reflect(v, vec3(0, 1, 0)), stepLen = clamp(dist.mul(0.05), 0.2, 5).toVar(), prevLen = float(0).toVar();
        const j = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453)), q = p.add(rd.mul(stepLen.mul(j).mul(0.5).add(0.05))).toVar();
        const huv = vec2(0).toVar(), found = float(0).toVar();
        const camD = (w) => length(w.sub(u.camPos));
        Loop(SSR_STEPS, () => {
          q.addAssign(rd.mul(stepLen)); prevLen.assign(stepLen); stepLen.mulAssign(1.12); const uv = toUV(q);
          If(uv.x.lessThan(0).or(uv.y.lessThan(0)).or(uv.x.greaterThan(1)).or(uv.y.greaterThan(1)), () => { Break(); });
          const sd = depthT.sample(uv).level(0).r, over = camD(q).sub(camD(worldAt(uv, sd)));
          If(sd.lessThan(0.9999).and(over.greaterThan(0)).and(over.lessThan(prevLen.mul(1.5).add(0.3))), () => {
            const lo = q.sub(rd.mul(prevLen)).toVar(), hi = q.toVar();
            for (let k = 0; k < 5; k++) { const m = lo.add(hi).mul(0.5), mu = toUV(m), md = depthT.sample(mu).level(0).r;
              If(camD(m).greaterThan(camD(worldAt(mu, md))), () => { hi.assign(m); }).Else(() => { lo.assign(m); }); }
            huv.assign(toUV(hi)); const e = min(huv, huv.oneMinus()); found.assign(smoothstep(0, 0.1, min(e.x, e.y))); Break(); });
        });
        If(found.greaterThan(0), () => {
          const bl = u.texel.y.mul(dist.mul(0.08).add(2)), sc = (o) => colT.sample(huv.add(vec2(0, o))).level(0).rgb;
          const hit = sc(0).mul(2).add(sc(bl)).add(sc(bl.negate())).mul(0.25);
          const fres = float(0.04).add(pow(max(dot(v.negate(), vec3(0, 1, 0)), 0).oneMinus(), 5).mul(0.96));
          col.assign(mix(col, hit, found.mul(flat).mul(u.wet).mul(clamp(fres.mul(1.6), 0, 0.8)).mul(smoothstep(250, 400, dist).oneMinus())));
        });
      });
    });
    If(u.mb.greaterThan(0.001), () => {
      const w = worldAt(screenUV, min(d, 0.99999)), pc = u.prevVP.mul(vec4(w, 1)), pn = pc.xy.div(pc.w);
      const prevUV = vec2(pn.x.mul(0.5).add(0.5), pn.y.mul(0.5).add(0.5).oneMinus()), vel = screenUV.sub(prevUV).mul(u.mb).mul(u.shutter).mul(inTrain(w).oneMinus()).toVar();
      const L = length(vel); If(L.greaterThan(MB_MAX), () => { vel.mulAssign(float(MB_MAX).div(L)); });
      If(L.greaterThan(0.0005), () => { const acc = col.toVar();
        for (let i = 1; i < MB_SAMPLES; i++) { const t = i / (MB_SAMPLES - 1) - 0.5; acc.addAssign(colT.sample(clamp(screenUV.sub(vel.mul(t)), 0, 1)).level(0).rgb); }
        col.assign(acc.div(MB_SAMPLES)); });
    });
    return vec4(col, base.a);
  })();
  return { node, u };
}
